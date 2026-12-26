import { useCallback, useEffect, useState } from 'react';
import {
    Alert, Button, Card, DatePicker, Input, InputNumber, Popconfirm, Select, Space, Table,
    Typography, message,
} from 'antd';
import dayjs from 'dayjs';
import { getOneCOpeningDebts, saveOneCOpeningDebts, sendOneCOpeningDebts } from '../api/oneC';

const KINDS = [
    { value: 'customer_debt', label: 'Клиент должен нам' },
    { value: 'customer_advance', label: 'Аванс от клиента' },
    { value: 'supplier_debt', label: 'Мы должны поставщику' },
    { value: 'supplier_advance', label: 'Наш аванс поставщику' },
];
const STATUSES = {
    draft: ['info', 'Сохранено, в 1С ещё не отправлено.'],
    pending: ['info', 'Передаётся в 1С…'],
    done: ['success', 'Долги в 1С, документ'],
    error: ['error', '1С не приняла долги:'],
};

// строка из Excel: ИНН, сумма и, если есть, название
const parseLine = (line) => {
    const cells = line.split(/\t|;/).map((cell) => cell.trim()).filter(Boolean);
    const inn = cells.find((cell) => /^(\d{10}|\d{12})$/.test(cell));
    const rest = cells.filter((cell) => cell !== inn);
    const isAmount = (cell) => /^-?\d[\d\s ]*([.,]\d+)?$/.test(cell);
    const amount = rest.find(isAmount);
    if (!inn || !amount) return null;
    return {
        inn,
        amount: Math.abs(Number(amount.replace(/[\s ]/g, '').replace(',', '.'))),
        name: rest.find((cell) => !isAmount(cell)) || '',
    };
};

const OneCOpeningDebts = () => {
    const [state, setState] = useState({ status: null, rows: [] });
    const [rows, setRows] = useState([]);
    const [date, setDate] = useState(dayjs().startOf('month'));
    const [kind, setKind] = useState('customer_debt');
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [changed, setChanged] = useState(false);

    const apply = useCallback((data) => {
        setState(data);
        setRows(data.rows);
        if (data.on_date) setDate(dayjs(data.on_date));
        setChanged(false);
    }, []);

    const load = useCallback(() => getOneCOpeningDebts()
        .then((response) => apply(response.data))
        .catch(() => {}), [apply]);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        if (state.status !== 'pending') return undefined;
        const timer = window.setInterval(load, 5000);
        return () => window.clearInterval(timer);
    }, [state.status, load]);

    const change = (next) => {
        setRows(next);
        setChanged(true);
    };

    const add = () => {
        const lines = text.split('\n').filter((line) => line.trim());
        const parsed = lines.map(parseLine);
        const bad = lines.filter((line, index) => !parsed[index]);
        const fresh = parsed.filter((row) => row && row.amount > 0).map((row) => ({ ...row, kind }));
        const keys = new Set(fresh.map((row) => `${row.inn}-${row.kind}`));
        change([...rows.filter((row) => !keys.has(`${row.inn}-${row.kind}`)), ...fresh]);
        setText(bad.join('\n'));
        if (bad.length) message.warning(`Не разобрано строк: ${bad.length}. Нужны ИНН и сумма.`);
    };

    const run = (request, failure) => {
        setBusy(true);
        request()
            .then((response) => apply(response.data))
            .catch((error) => {
                const detail = error.response?.data?.detail;
                message.error(typeof detail === 'string' ? detail : failure);
            })
            .finally(() => setBusy(false));
    };

    const total = (value) => rows.filter((row) => row.kind === value)
        .reduce((sum, row) => sum + Number(row.amount || 0), 0);
    const [type, note] = STATUSES[state.status] || [];
    const pending = state.status === 'pending';

    const columns = [
        { title: 'ИНН', dataIndex: 'inn', width: 130 },
        {
            title: 'Название', dataIndex: 'name',
            render: (value, row) => (
                <Input size="small" value={value} placeholder="Подставится из программы"
                    onChange={(event) => change(rows.map((item) => (item === row
                        ? { ...item, name: event.target.value } : item)))} />
            ),
        },
        {
            title: 'Что за сумма', dataIndex: 'kind', width: 210,
            render: (value) => KINDS.find((item) => item.value === value)?.label,
        },
        {
            title: 'Сумма, ₽', dataIndex: 'amount', width: 150,
            render: (value, row) => (
                <InputNumber size="small" min={0.01} value={value} style={{ width: '100%' }}
                    onChange={(amount) => change(rows.map((item) => (item === row
                        ? { ...item, amount } : item)))} />
            ),
        },
        {
            width: 80,
            render: (_, row) => (
                <Button type="link" danger size="small"
                    onClick={() => change(rows.filter((item) => item !== row))}>Убрать</Button>
            ),
        },
    ];

    return (
        <Card size="small" title="Начальные долги в 1С" style={{ marginBottom: 16 }}>
            <Typography.Paragraph type="secondary">
                Для перехода на рабочую базу: кто и сколько был должен на дату начала.
                Повторная отправка заменяет прежний документ, долги не задваиваются.
            </Typography.Paragraph>
            {type && (
                <Alert type={type} showIcon style={{ marginBottom: 12 }}
                    message={`${note} ${state.status === 'done' ? state.number : ''}${state.error || ''}`} />
            )}
            <Space wrap style={{ marginBottom: 8 }}>
                <span>Долги на дату</span>
                <DatePicker format="DD.MM.YYYY" allowClear={false} value={date}
                    onChange={(value) => { setDate(value); setChanged(true); }} />
                <Select options={KINDS} value={kind} onChange={setKind} style={{ width: 220 }} />
            </Space>
            <Input.TextArea rows={3} value={text} onChange={(event) => setText(event.target.value)}
                placeholder="Вставьте из Excel: ИНН и сумма, по строке на контрагента" />
            <Button onClick={add} disabled={!text.trim()} style={{ margin: '8px 0' }}>
                Добавить в список
            </Button>
            <Table size="small" columns={columns} dataSource={rows} pagination={{ pageSize: 20 }}
                rowKey={(row) => `${row.inn}-${row.kind}`} scroll={{ x: 800 }} />
            <Space wrap style={{ marginTop: 8 }}>
                <Button type="primary" loading={busy} disabled={!changed || pending}
                    onClick={() => run(() => saveOneCOpeningDebts(
                        date.format('YYYY-MM-DD'), rows,
                    ), 'Не удалось сохранить: проверьте ИНН и суммы')}>
                    Сохранить
                </Button>
                <Popconfirm title="Отправить долги в 1С?" okText="Отправить" cancelText="Отмена"
                    onConfirm={() => run(sendOneCOpeningDebts, 'Не удалось отправить')}>
                    <Button disabled={changed || !rows.length || pending} loading={pending}>
                        Отправить в 1С
                    </Button>
                </Popconfirm>
                <Typography.Text type="secondary">
                    {KINDS.filter((item) => total(item.value))
                        .map((item) => `${item.label}: ${total(item.value).toLocaleString('ru-RU')} ₽`)
                        .join(' · ')}
                </Typography.Text>
            </Space>
        </Card>
    );
};

export default OneCOpeningDebts;
