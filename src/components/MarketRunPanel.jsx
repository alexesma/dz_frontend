import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Modal, Popconfirm, Select, Space, Table, message } from 'antd';
import { PrinterOutlined } from '@ant-design/icons';
import { buildCustomLabelDocument, freshDefaultForm, usePrintForm } from '../utils/printFormTemplates';
import { fail } from './yandexCommon';

// Запуск «всё сразу» и повторная печать прошлых запусков.
const MarketRunPanel = ({ market, newCount, onChanged, preview }) => {
    const [runs, setRuns] = useState([]);
    const [run, setRun] = useState(null);
    const [busy, setBusy] = useState('');
    const [problems, setProblems] = useState([]);
    const itemForm = usePrintForm('ozon_item');

    const loadRuns = () => market.runs().then(({ data }) => setRuns(data)).catch(fail);
    useEffect(() => { loadRuns(); }, []);

    const openRun = async (id) => {
        try {
            const { data } = await market.run(id);
            setRun(data);
        } catch (error) {
            await fail(error);
        }
    };

    // Окно открывается сразу по клику: после ожидания браузер его блокирует.
    const openWindow = (html) => {
        const target = window.open('', '_blank');
        if (!target) {
            message.warning('Разрешите всплывающие окна для сайта', 8);
            return;
        }
        target.document.open();
        target.document.write(html);
        target.document.close();
    };

    const printOwn = () => openWindow(buildCustomLabelDocument(
        itemForm || freshDefaultForm('ozon_item'),
        run.labels.map((row) => ({
            ...row, barcode: row.oem_number, last4: market.tail(row),
        })),
        'Этикетки на товары',
    ));

    const printMarket = async () => {
        setBusy('labels');
        try {
            const failed = await market.printRun(run.sheet, preview);
            if (failed.length) message.warning(`${market.name} пока не отдал: ${failed.join(', ')}. Повторите чуть позже.`);
        } catch (error) {
            await fail(error);
        }
        setBusy('');
    };

    const start = () => Modal.confirm({
        title: `Напечатать новые заказы: ${newCount}`,
        content: market.runNote,
        okText: 'Напечатать', cancelText: 'Назад',
        onOk: async () => {
            setBusy('run');
            try {
                const { data } = await market.start();
                setProblems(data.problems);
                await loadRuns();
                onChanged();
                if (data.document_id) await openRun(data.document_id);
            } catch (error) {
                await fail(error);
            } finally {
                setBusy('');
            }
        },
    });

    const notFound = async (number) => {
        try {
            await market.notFound(number);
            message.success('Заказ отменён и убран из реализации');
            await openRun(run.document_id);
            onChanged();
        } catch (error) {
            await fail(error);
        }
    };

    return (
        <Card size="small">
            <Space direction="vertical" style={{ width: '100%' }}>
                <Space wrap>
                    <Button type="primary" icon={<PrinterOutlined />} disabled={!newCount}
                        loading={busy === 'run'} onClick={start}>Напечатать новые ({newCount})</Button>
                    <Select style={{ minWidth: 280 }} placeholder="Повторить печать запуска"
                        value={run?.document_id} onChange={openRun}
                        options={runs.map((row) => ({
                            value: row.document_id,
                            label: `${row.doc_number} · ${new Date(row.created_at).toLocaleString('ru-RU')}`,
                        }))} />
                    {run && <>
                        <Button onClick={() => openWindow(market.sheetHtml(run.sheet))}>Лист сборки</Button>
                        <Button loading={busy === 'labels'} onClick={printMarket}>{market.labelsButton}</Button>
                        <Button onClick={printOwn}>Наши этикетки</Button>
                    </>}
                </Space>
                {problems.length > 0 && <Alert showIcon type="warning" closable onClose={() => setProblems([])}
                    message={`Не всё прошло: ${problems.length}`}
                    description={problems.map((row) => <div key={row.posting_number}>
                        {row.posting_number}: {row.reason}</div>)} />}
                {run && <Table size="small" pagination={false} dataSource={run.sheet} tableLayout="fixed"
                    rowKey={(row) => `${row.posting_number}-${row.offer_id}-${row.article}-${row.place}`}
                    locale={{ emptyText: 'В этом запуске не осталось заказов' }}
                    columns={[
                        { title: 'Заказ', dataIndex: 'posting_number', width: 130 },
                        { title: 'Деталь', render: (_, row) => <>
                            <strong>{row.article}</strong><div>{row.name}</div></> },
                        { title: 'Кол-во', dataIndex: 'quantity', width: 70 },
                        { title: 'Место', dataIndex: 'place', width: 110 },
                        { title: '', width: 110, render: (_, row) => (
                            <Popconfirm okText="Отменить заказ" cancelText="Назад"
                                title="Отменить весь заказ на площадке? Это необратимо и влияет на рейтинг."
                                onConfirm={() => notFound(row.posting_number)}>
                                <Button danger size="small">Не нашли</Button>
                            </Popconfirm>
                        ) },
                    ]} />}
            </Space>
        </Card>
    );
};

export default MarketRunPanel;
