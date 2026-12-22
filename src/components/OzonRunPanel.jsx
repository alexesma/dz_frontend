import { useEffect, useState } from 'react';
import { Alert, Button, Card, Input, Modal, Select, Space, Table, Typography, message } from 'antd';
import { PrinterOutlined } from '@ant-design/icons';
import {
    getOzonCancelReasons, getOzonRun, getOzonRuns, reportOzonNotFound, runOzonBatch,
} from '../api/ozon';
import { loadOzonLabels, pickSheetHtml } from '../utils/ozonAssembly';
import { buildCustomLabelDocument, freshDefaultForm, usePrintForm } from '../utils/printFormTemplates';

const errorText = (error) => error.response?.data?.detail || error.message || 'Ошибка';

function NotFoundDialog({ number, onClose, onDone }) {
    const [reasons, setReasons] = useState([]);
    const [reason, setReason] = useState(null);
    const [text, setText] = useState('');
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        getOzonCancelReasons().then(({ data }) => setReasons(data.items))
            .catch((error) => message.error(errorText(error)));
    }, []);
    const cancel = async () => {
        setSaving(true);
        try {
            await reportOzonNotFound(number, { reason_id: reason, message: text });
            message.success('Отправление отменено в Ozon и убрано из реализации');
            onDone();
            onClose();
        } catch (error) {
            message.error(errorText(error));
        } finally {
            setSaving(false);
        }
    };
    return <Modal open title={`Не нашли: ${number}`} okText="Отменить в Ozon" cancelText="Назад"
        okButtonProps={{ danger: true, disabled: !reason }} confirmLoading={saving}
        onOk={cancel} onCancel={onClose}>
        <Alert showIcon type="warning" style={{ marginBottom: 12 }}
            message="Отменится всё отправление (набор целиком). Отмена необратима, Ozon может учесть её в рейтинге." />
        <Select style={{ width: '100%', marginBottom: 12 }} placeholder="Причина отмены" value={reason}
            onChange={setReason} options={reasons.map((item) => ({ value: item.id, label: item.title }))} />
        <Input.TextArea placeholder="Комментарий" maxLength={255} value={text}
            onChange={(event) => setText(event.target.value)} />
    </Modal>;
}

// Запуск «всё сразу» и повторная печать прошлых запусков.
// sheet и labels печатаются по кнопкам; onOzonLabels открывает этикетки Ozon.
export default function OzonRunPanel({ newCount, onChanged, onOzonLabels }) {
    const [runs, setRuns] = useState([]);
    const [run, setRun] = useState(null);
    const [busy, setBusy] = useState('');
    const [problems, setProblems] = useState([]);
    const [missing, setMissing] = useState('');
    const [ready, setReady] = useState(0);
    const itemForm = usePrintForm('ozon_item');

    const loadRuns = () => getOzonRuns().then(({ data }) => setRuns(data))
        .catch((error) => message.error(errorText(error)));
    useEffect(() => { loadRuns(); }, []);

    const openRun = async (id) => {
        const { data } = await getOzonRun(id);
        setRun(data);
        return data;
    };

    const assembledOf = (data) => [...new Set(data.sheet.filter((row) => row.assembled)
        .map((row) => row.posting_number))];

    // Всё печатается из одного набора этикеток: лист, наши и этикетки Ozon.
    // Окна открываются сразу по клику: после ожидания браузер их блокирует.
    const print = async (data, what) => {
        const sheetWindow = what === 'sheet' ? window.open('', '_blank') : null;
        sheetWindow?.document.write('<p>Готовим лист сборки…</p>');
        const ownWindow = what === 'own' ? window.open('', '_blank', 'width=480,height=640') : null;
        ownWindow?.document.write('<p>Готовим этикетки…</p>');
        if ((what === 'sheet' && !sheetWindow) || (what === 'own' && !ownWindow)) {
            message.warning('Браузер заблокировал окно печати: разрешите всплывающие окна для сайта', 8);
            return;
        }
        setBusy('print');
        try {
            const numbers = assembledOf(data);
            const { found, failed } = await loadOzonLabels(numbers);
            if (sheetWindow) {
                sheetWindow.document.open();
                sheetWindow.document.write(pickSheetHtml(data.sheet, found));
                sheetWindow.document.close();
            }
            if (ownWindow) {
                const items = data.labels.map((row) => ({
                    ...row, barcode: row.oem_number, last4: found.get(row.posting_number)?.tail || '',
                }));
                const html = buildCustomLabelDocument(
                    itemForm || freshDefaultForm('ozon_item'), items, 'Этикетки на товары Ozon',
                );
                ownWindow.document.open();
                ownWindow.document.write(html);
                ownWindow.document.close();
            }
            const files = numbers.map((number) => found.get(number)?.blob).filter(Boolean);
            if (what === 'ozon' && files.length) onOzonLabels(files);
            if (failed.length) message.warning(`Ozon пока не отдал этикетку: ${failed.join(', ')}. Повторите печать чуть позже.`);
        } catch (error) {
            sheetWindow?.close();
            ownWindow?.close();
            message.error(errorText(error));
        } finally {
            setBusy('');
        }
    };

    const start = () => Modal.confirm({
        title: `Напечатать новые отправления: ${newCount}`,
        content: 'Отбор отметится, создастся одна непроведённая реализация, и отправления подтвердятся в Ozon как собранные. Отменить подтверждение сборки нельзя.',
        okText: 'Напечатать', cancelText: 'Назад',
        onOk: async () => {
            setBusy('run');
            try {
                const { data } = await runOzonBatch();
                setProblems(data.problems);
                await loadRuns();
                onChanged();
                if (data.document_id) {
                    await openRun(data.document_id);
                    setReady(data.count);
                }
            } catch (error) {
                message.error(errorText(error));
            } finally {
                setBusy('');
            }
        },
    });

    const numbers = run ? [...new Set(run.sheet.map((row) => row.posting_number))] : [];

    return <Card size="small">
        <Space direction="vertical" style={{ width: '100%' }}>
            <Space wrap>
                <Button type="primary" icon={<PrinterOutlined />} disabled={!newCount}
                    loading={busy === 'run'} onClick={start}>Напечатать новые ({newCount})</Button>
                <Select style={{ minWidth: 280 }} placeholder="Повторить печать запуска" value={run?.document_id}
                    onChange={(id) => openRun(id).catch((error) => message.error(errorText(error)))}
                    options={runs.map((row) => ({
                        value: row.document_id,
                        label: `${row.doc_number} · ${new Date(row.created_at).toLocaleString('ru-RU')}`,
                    }))} />
                {run && <>
                    <Button loading={busy === 'print'} onClick={() => print(run, 'sheet')}>Лист сборки</Button>
                    <Button onClick={() => print(run, 'ozon')}>Этикетки Ozon</Button>
                    <Button onClick={() => print(run, 'own')}>Наши этикетки</Button>
                </>}
            </Space>
            {ready > 0 && <Alert showIcon type="success" closable onClose={() => setReady(0)}
                message={`Реализация готова, отправлений: ${ready}`}
                description="Нажмите по очереди «Лист сборки», «Этикетки Ozon» и «Наши этикетки»." />}
            {problems.length > 0 && <Alert showIcon type="warning" closable onClose={() => setProblems([])}
                message={`Не всё прошло: ${problems.length}`}
                description={problems.map((row) => <div key={row.posting_number}>
                    {row.posting_number}: {row.reason}</div>)} />}
            {run && <Table size="small" pagination={false} dataSource={run.sheet}
                rowKey={(row) => `${row.posting_number}-${row.offer_id}-${row.article}-${row.place}`}
                locale={{ emptyText: 'В этом запуске не осталось отправлений' }}
                columns={[
                    { title: 'Отправление', dataIndex: 'posting_number' },
                    { title: 'Деталь', render: (_, row) => <>
                        <strong>{row.article}</strong><div>{row.name}</div></> },
                    { title: 'Кол-во', dataIndex: 'quantity', width: 80 },
                    { title: 'Место', dataIndex: 'place', width: 130 },
                    { title: '', width: 110, render: (_, row) => <Button danger size="small"
                        onClick={() => setMissing(row.posting_number)}>Не нашли</Button> },
                ]} />}
            {run && <Typography.Text type="secondary">Отправлений: {numbers.length}</Typography.Text>}
        </Space>
        {missing && <NotFoundDialog number={missing} onClose={() => setMissing('')}
            onDone={() => { openRun(run.document_id); onChanged(); }} />}
    </Card>;
}
