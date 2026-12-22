import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Checkbox, Input, Space, Table, Tag, Typography } from 'antd';
import { PrinterOutlined, ReloadOutlined } from '@ant-design/icons';
import { getOzonBatch, getOzonBatchLabel, scanOzonBatch } from '../api/ozon';
import OzonLabelPreview from './OzonLabelPreview';
import { openLabelPrintWindow } from '../utils/labelPrint';
import { loadOzonLabels, pickSheetHtml } from '../utils/ozonAssembly';
import { buildCustomLabelDocument, freshDefaultForm, usePrintForm } from '../utils/printFormTemplates';

const errorText = (error) => error.response?.data?.detail || 'Не удалось выполнить операцию';

// Свод по деталям: взять всё одним заходом, затем сканировать по штуке.
const OzonBatchPage = () => {
    const [batch, setBatch] = useState({ items: [], without_order: [] });
    const [loading, setLoading] = useState(true);
    const [code, setCode] = useState('');
    const [history, setHistory] = useState([]);
    const [error, setError] = useState('');
    const [autoLabel, setAutoLabel] = useState(true);
    const [label, setLabel] = useState(null);
    const [printing, setPrinting] = useState('');
    const itemForm = usePrintForm('ozon_item');
    const input = useRef(null);
    const queue = useRef(Promise.resolve());

    const load = useCallback(() => getOzonBatch()
        .then(({ data }) => setBatch(data))
        .catch((failure) => setError(errorText(failure)))
        .finally(() => setLoading(false)), []);

    useEffect(() => { load(); }, [load]);

    const openLabel = (number) => setLabel({
        title: `Этикетка · ${number}`,
        filename: `ozon-${number}.pdf`,
        load: () => getOzonBatchLabel(number),
    });

    const sheet = batch.sheet || [];
    const assembled = [...new Set(sheet.filter((row) => row.assembled).map((row) => row.posting_number))];
    const waiting = new Set(sheet.filter((row) => !row.assembled).map((row) => row.posting_number)).size;

    const reportMissing = (failed) => setError(failed.length
        ? `Ozon не отдал этикетку: ${failed.join(', ')}` : '');

    // Окно открываем сразу по клику, иначе браузер его заблокирует.
    const printSheet = async () => {
        const popup = window.open('', '_blank');
        if (!popup) { setError('Разрешите всплывающие окна для печати'); return; }
        popup.document.write('<p>Готовим лист сборки…</p>');
        setPrinting('sheet');
        const { found, failed } = await loadOzonLabels(assembled);
        popup.document.open();
        popup.document.write(pickSheetHtml(sheet, found));
        popup.document.close();
        reportMissing(failed);
        setPrinting('');
    };

    const printOzonLabels = () => setLabel({
        title: `Этикетки Ozon · ${assembled.length}`,
        filename: 'ozon-labels.pdf',
        load: async () => {
            const { found, failed } = await loadOzonLabels(assembled);
            reportMissing(failed);
            // в порядке листа сборки
            const files = assembled.map((number) => found.get(number)?.blob).filter(Boolean);
            if (!files.length) throw new Error('Ozon не отдал ни одной этикетки');
            return { data: files };
        },
    });

    const printOwnLabels = async () => {
        setPrinting('own');
        const { found, failed } = await loadOzonLabels(assembled);
        const items = batch.labels.map((row) => ({
            ...row, barcode: row.offer_id, last4: found.get(row.posting_number)?.tail || '',
        }));
        const html = buildCustomLabelDocument(
            itemForm || freshDefaultForm('ozon_item'), items, 'Этикетки на товары Ozon',
        );
        reportMissing(failed);
        setPrinting(openLabelPrintWindow(html) ? '' : 'blocked');
    };

    // Сканер шлёт коды быстрее, чем отвечает сервер: обрабатываем по очереди.
    const mark = (payload, value) => {
        queue.current = queue.current.then(async () => {
            try {
                const { data } = await scanOzonBatch(payload);
                setError('');
                setHistory((rows) => [{ ...data, code: value, key: `${Date.now()}` }, ...rows].slice(0, 30));
                if (data.packed && autoLabel) openLabel(data.posting_number);
            } catch (failure) {
                setError(`${value}: ${errorText(failure)}`);
            }
            await load();
            input.current?.focus();
        });
    };

    const scan = () => {
        const value = code.trim();
        if (!value) return;
        setCode('');
        mark({ code: value }, value);
    };

    const total = batch.items.reduce((sum, row) => sum + row.total, 0);
    const picked = batch.items.reduce((sum, row) => sum + row.picked, 0);
    const last = history[0];

    return (
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Space wrap>
                <Typography.Title level={4} style={{ margin: 0 }}>Сборка Ozon</Typography.Title>
                <Button icon={<ReloadOutlined />} onClick={load}>Обновить</Button>
                <Button icon={<PrinterOutlined />} disabled={!sheet.length}
                    loading={printing === 'sheet'} onClick={printSheet}>Лист сборки</Button>
                <Button icon={<PrinterOutlined />} disabled={!assembled.length}
                    onClick={printOzonLabels}>Этикетки Ozon</Button>
                <Button icon={<PrinterOutlined />} disabled={!batch.labels?.length}
                    loading={printing === 'own'} onClick={printOwnLabels}>Наши этикетки</Button>
                <Typography.Text type="secondary">Осталось собрать: {total - picked} шт.</Typography.Text>
            </Space>
            <Card size="small">
                <Input ref={input} autoFocus size="large" value={code} onPressEnter={scan}
                    onChange={(event) => setCode(event.target.value)}
                    placeholder="Отсканируйте деталь или введите артикул и нажмите Enter" />
                <Checkbox style={{ marginTop: 8 }} checked={autoLabel}
                    onChange={(event) => setAutoLabel(event.target.checked)}>
                    Сразу открывать этикетку отправления
                </Checkbox>
            </Card>
            {waiting > 0 && <Alert showIcon type="info"
                message={`Ещё не собраны в Ozon: ${waiting}. Этикетки и 4 цифры появятся после сборки.`} />}
            {printing === 'blocked' && <Alert showIcon type="warning"
                message="Разрешите всплывающие окна и нажмите «Наши этикетки» ещё раз" />}
            {error && <Alert showIcon type="error" message={error} />}
            {last && <Alert showIcon type={last.warning ? 'warning' : 'success'}
                message={`Отправление ${last.posting_number}: ${last.packed ? 'собрано и упаковано'
                    : last.complete ? 'собрано' : 'деталь учтена, нужны ещё'}`}
                description={last.warning}
                action={last.packed && <Button onClick={() => openLabel(last.posting_number)}>Этикетка</Button>} />}
            {batch.without_order.length > 0 && <Alert showIcon type="warning"
                message={`Без складского заказа: ${batch.without_order.length}`}
                description={`${batch.without_order.slice(0, 10).join(', ')}. Откройте их в Ozon Seller: там видна причина.`} />}
            <Table size="small" rowKey="autopart_id" loading={loading} pagination={false}
                dataSource={batch.items} locale={{ emptyText: 'Собирать нечего' }}
                expandable={{ expandedRowRender: (row) => row.postings.map((posting) => (
                    <div key={posting.number}>{posting.number}: {posting.picked} из {posting.quantity}</div>
                )) }}
                columns={[
                    { title: 'Ячейка', dataIndex: 'places', width: 130, render: (value) => value || '—' },
                    { title: 'Деталь', render: (_, row) => <>
                        <strong>{row.brand} {row.oem_number}</strong><div>{row.name}</div>
                    </> },
                    { title: 'Взять', width: 80, align: 'right',
                        render: (_, row) => <Typography.Title level={4} style={{ margin: 0 }}>
                            {row.total - row.picked}</Typography.Title> },
                    { title: 'Отсканировано', width: 130, align: 'right',
                        render: (_, row) => <Tag color={row.picked ? 'gold' : 'default'}>
                            {row.picked} из {row.total}</Tag> },
                    { title: '', width: 110, align: 'right',
                        render: (_, row) => <Button size="small" disabled={row.picked >= row.total}
                            onClick={() => mark({ autopart_id: row.autopart_id }, `${row.brand} ${row.oem_number}`)}>
                            Собрано 1</Button> },
                ]} />
            {history.length > 0 && <Card size="small" title="Последние сканы">
                {history.map((row) => <div key={row.key}>
                    {row.code} → {row.posting_number}{' '}
                    {row.packed && <Button type="link" size="small"
                        onClick={() => openLabel(row.posting_number)}>этикетка</Button>}
                </div>)}
            </Card>}
            {label && <OzonLabelPreview selection={label} onClose={() => {
                setLabel(null);
                setTimeout(() => input.current?.focus(), 0);
            }} />}
        </Space>
    );
};

export default OzonBatchPage;
