import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Checkbox, DatePicker, Form, Input, InputNumber, Modal,
    Select, Space, Statistic, Table, Tag, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import api from '../api';
import OpenInOneC from './OpenInOneC';
import { describeApiError } from '../utils/apiError';

const labels = {
    supplier_receipt: 'Поступление', shipment: 'Реализация', customer_return: 'Возврат клиента',
    supplier_return: 'Возврат поставщику', supplier_correction: 'Корректировка прихода',
    shipment_correction: 'Корректировка реализации', customer_payment: 'Оплата покупателя',
    supplier_payment: 'Оплата поставщику',
};
const money = (value) => Number(value || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const documentTypes = ['supplier_receipt', 'shipment', 'customer_return', 'supplier_return'];

export default function BarterPage() {
    const [accounts, setAccounts] = useState([]);
    const [candidates, setCandidates] = useState([]);
    const [accountId, setAccountId] = useState(null);
    const [month, setMonth] = useState(dayjs().startOf('month'));
    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [editing, setEditing] = useState(null);
    const [closing, setClosing] = useState(false);
    const [note, setNote] = useState('');
    const [history, setHistory] = useState(null);
    const [form] = Form.useForm();
    const [cashForm] = Form.useForm();
    const [cashEntry, setCashEntry] = useState(null);
    const [cashSaving, setCashSaving] = useState(false);
    const cashLock = useRef(false);
    const paymentMethods = { cash: 'Наличные', bank_transfer: 'Безналичные', card: 'Карта' };
    const loadAccounts = useCallback(async () => {
        try {
            const { data } = await api.get('/barter/accounts');
            setAccounts(data.accounts);
            setCandidates(data.candidates);
            setAccountId((id) => id || data.accounts[0]?.id || null);
        } catch (err) { setError(describeApiError(err, 'Не удалось получить счета')); }
    }, []);
    useEffect(() => { void loadAccounts(); }, [loadAccounts]);
    const loadReport = useCallback(async () => {
        const selected = accounts.find((row) => row.id === accountId);
        if (!selected || !month || month.isBefore(dayjs(selected.start_date), 'month')) {
            setReport(null);
            setLoading(false);
            setError('');
            return;
        }
        setLoading(true);
        setError('');
        setReport(null);
        try {
            const { data } = await api.get(`/barter/accounts/${accountId}/reconciliation`, { params: { month: month.format('YYYY-MM-01') } });
            setReport(data);
        } catch (err) { setError(describeApiError(err, 'Не удалось получить сверку')); }
        finally { setLoading(false); }
    }, [accountId, month, accounts]);
    useEffect(() => { void loadReport(); }, [loadReport]);
    const edit = (account) => {
        setEditing(account);
        form.setFieldsValue({ ...account, start_date: account.start_date ? dayjs(account.start_date) : dayjs().startOf('month'),
            opening_balance: account.opening_balance == null ? null : Number(account.opening_balance), unf_operational: account.unf_operational ?? true });
    };
    const save = async () => {
        try {
            const values = await form.validateFields();
            const { data } = await api.put('/barter/accounts', { ...editing, ...values, start_date: values.start_date.format('YYYY-MM-DD') });
            setEditing(null);
            await loadAccounts();
            setAccountId(data.id);
            if (accountId === data.id) await loadReport();
            message.success('Настройки сохранены');
        } catch (err) { if (!err.errorFields) message.error(describeApiError(err, 'Не удалось сохранить настройки')); }
    };
    const close = async () => {
        try {
            await api.post(`/barter/accounts/${accountId}/close`, { month: month.format('YYYY-MM-01'), fingerprint: report.fingerprint, review_note: note });
            setClosing(false);
            await loadReport();
            message.success('Результат сверки зафиксирован');
        } catch (err) { message.error(describeApiError(err, 'Не удалось закрыть сверку')); }
    };
    const showHistory = async () => {
        try {
            const { data } = await api.get(`/barter/accounts/${accountId}/history`, { params: { month: month.format('YYYY-MM-01') } });
            setHistory(data);
        } catch (err) { message.error(describeApiError(err, 'Не удалось получить историю сверок')); }
    };
    const downloadReview = (review) => {
        const blob = new Blob([JSON.stringify(review, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `barter-review-${review.id}.json`;
        link.click();
        URL.revokeObjectURL(url);
    };
    const account = accounts.find((row) => row.id === accountId);
    const openCashPayment = () => {
        cashForm.resetFields();
        cashForm.setFieldsValue({ payment_date: dayjs().isBefore(dayjs(account.start_date), 'day') ? null : dayjs() });
        setCashEntry({ account, requestId: crypto.randomUUID() });
    };
    const saveCashPayment = async () => {
        if (cashLock.current || !cashEntry) return;
        cashLock.current = true;
        setCashSaving(true);
        try {
            const values = await cashForm.validateFields();
            await api.post(`/barter/accounts/${cashEntry.account.id}/cash-payments`, {
                ...values, request_id: cashEntry.requestId,
                payment_date: values.payment_date.format('YYYY-MM-DD'),
            });
            setCashEntry(null);
            cashForm.resetFields();
            message.success('Оплата зарегистрирована в финансах');
            const paymentMonth = values.payment_date.startOf('month');
            if (!paymentMonth.isSame(month, 'month')) setMonth(paymentMonth);
            else await loadReport();
        } catch (err) {
            if (!err.errorFields) message.error(describeApiError(err, 'Не удалось сохранить оплату'));
        } finally {
            cashLock.current = false;
            setCashSaving(false);
        }
    };
    const columns = [
        { title: 'Документ', key: 'name', width: '26%', render: (_, row) => <><Typography.Text strong>{labels[row.kind]}</Typography.Text><br /><Typography.Text type="secondary">{row.number}{row.payment_method ? ` · ${paymentMethods[row.payment_method] || row.payment_method}` : ''}</Typography.Text></> },
        { title: 'Дата', dataIndex: 'date', width: 100 },
        { title: 'Сумма, ₽', key: 'amount', align: 'right', width: 130, render: (_, row) => <Typography.Text type={row.sign > 0 ? 'danger' : 'success'}>{row.sign > 0 ? '+' : '−'}{money(row.amount)}</Typography.Text> },
        { title: 'УНФ', key: 'unf', width: 150, render: (_, row) => documentTypes.includes(row.kind) ? <Space direction="vertical" size={0}><Tag color={row.unf_posted === true ? 'green' : 'orange'}>{row.unf_posted === true ? 'Проведён' : 'Проверить'}</Tag>{row.unf_number && <Typography.Text type="secondary">{row.unf_number}</Typography.Text>}{row.operational && <Tag color="blue">Бартер</Tag>}</Space> : '—' },
        { title: 'Документы', key: 'evidence', render: (_, row) => row.evidence?.length ? <Tag color="blue">Связано: {row.evidence.length}</Tag> : documentTypes.includes(row.kind) ? <Tag color="orange">Проверить первичку</Tag> : row.notes ? <Typography.Text ellipsis={{ tooltip: row.notes }}>{row.notes}</Typography.Text> : '—' },
        { title: '', key: 'action', width: 144, render: (_, row) => row.unf_number && documentTypes.includes(row.kind) ? <OpenInOneC type={row.kind} id={row.id} size="small" /> : null },
    ];
    return <Space direction="vertical" size={12} style={{ width: '100%', padding: 16 }}>
        <Typography.Title level={3} style={{ margin: 0 }}>Взаиморасчёты Автек</Typography.Title>
        <Alert type="info" showIcon message="Оперативный учёт и сверка первичных документов" description="Баланс рассчитывается по фактическим проведённым операциям. Отметка бартера передаётся в УНФ. Правила бухгалтерской синхронизации необходимо согласовать и настроить в УНФ отдельно." />
        {error && <Alert type="error" showIcon message={error} />}
        <Space wrap>
            <Select style={{ minWidth: 250 }} placeholder="Выберите счёт" value={accountId} onChange={setAccountId} options={accounts.map((row) => ({ value: row.id, label: row.name }))} />
            <DatePicker picker="month" value={month} allowClear={false} onChange={setMonth} disabledDate={(value) => value.isAfter(dayjs(), 'month') || (account && value.isBefore(dayjs(account.start_date), 'month'))} />
            <Button onClick={loadReport} loading={loading}>Обновить сверку</Button>
            {account && <><Link to={`/finance/barter/review?account=${accountId}&month=${month.format('YYYY-MM-01')}`}><Button>Сверка товарных партий</Button></Link><Button type="primary" onClick={openCashPayment}>Внести оплату наличными</Button><Button onClick={() => edit(account)}>Настройки</Button></>}
        </Space>
        {account && month.isBefore(dayjs(account.start_date), 'month') && <Alert showIcon type="info" message={`Учёт начнётся ${dayjs(account.start_date).format('DD.MM.YYYY')}`} description={account.opening_balance == null ? 'Начальный баланс ещё не согласован. Его можно внести в настройках.' : `Начальный баланс: ${money(account.opening_balance)} ₽`} />}
        {candidates.length > 0 && <Card size="small" title="Новые пары Автек"><Space wrap>{candidates.map((row) => <Button key={row.provider_id} onClick={() => edit(row)}>{row.name}</Button>)}</Space></Card>}
        {report && <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                {[['Начальный баланс', report.opening_balance], ['Получено', report.totals.supplier_receipt], ['Отгружено', report.totals.shipment], ['Получили денег', report.totals.customer_payment], ['Выплатили денег', report.totals.supplier_payment], ['Взаимозачёт (расчёт)', report.automatic_offset], ['Конечный баланс', report.closing_balance]].map(([title, value]) => <Card key={title} size="small"><Statistic title={title} value={value} precision={2} suffix="₽" /></Card>)}
            </div>
            <Typography.Text type="secondary">Положительный баланс — мы должны Автек. Отрицательный — Автек должен нам.</Typography.Text>
            <Card size="small" title="Корректировки и оплаты"><Space wrap>{Object.entries(report.totals).filter(([kind]) => !['supplier_receipt', 'shipment'].includes(kind)).map(([kind, value]) => <Tag key={kind}>{labels[kind]}: {money(value)} ₽</Tag>)}</Space></Card>
            {!report.opening_balance_known && <Alert type="warning" message="Начальный баланс не согласован. Показаны предварительные суммы движений, закройте сверку после подтверждения начального баланса." />}
            {report.missing_prices > 0 && <Alert type="warning" message={`Строк без цены: ${report.missing_prices}. Баланс предварительный.`} />}
            {report.changed_after_review && <Alert type="warning" message="После закрытия данные изменились. Требуется повторная сверка." />}
            {report.reviewed && <Alert type="success" message="Сверка зафиксирована" description={report.last_review_note} />}
            <Table size="small" rowKey={(row) => `${row.kind}:${row.id}`} columns={columns} dataSource={report.documents} pagination={{ pageSize: 25, showSizeChanger: true }} loading={loading} tableLayout="fixed"
                expandable={{ rowExpandable: (row) => !!row.allocations?.length || !!row.evidence?.length,
                    expandedRowRender: (row) => <Space direction="vertical" style={{ width: '100%' }}>
                        {!!row.evidence?.length && <Typography.Text>Связанные документы ЭДО: {row.evidence.map((doc) => `${doc.id} (${doc.status || (doc.signed ? 'подписан' : 'проверить подпись')})`).join(', ')}</Typography.Text>}
                        {!!row.allocations?.length && <Table size="small" pagination={false} rowKey={(part) => `${part.item_id}:${part.lot_id || 0}`} dataSource={row.allocations} columns={[
                            { title: 'Артикул', dataIndex: 'article' },
                            { title: 'Списано', dataIndex: 'allocated', render: (value) => value ?? 'Не связано' },
                            { title: 'Партия', dataIndex: 'lot_id', render: (value) => value || '—' },
                            { title: 'Приход', render: (_, part) => part.receipt_number || (part.receipt_id ? `ID ${part.receipt_id}` : 'Нет связи') },
                            { title: 'Источник', render: (_, part) => part.technical_receipt === true ? <Tag color="orange">Технический</Tag> : part.linked_signed_document ? <Tag color="green">Подписанный ЭДО</Tag> : part.receipt_id ? <Tag color="orange">Проверить документ</Tag> : 'Проверить' },
                        ]} />}
                    </Space> }} />
            <Space wrap><Button onClick={showHistory}>История сверок</Button><Button type="primary" disabled={report.reviewed || !report.opening_balance_known || report.missing_prices > 0 || !month.isBefore(dayjs(), 'month')} onClick={() => { setNote(''); setClosing(true); }}>Зафиксировать сверку месяца</Button></Space>
        </>}
        <Modal open={!!cashEntry} title={`Наличная оплата${cashEntry ? ` — ${cashEntry.account.name}` : ''}`}
            okText="Зарегистрировать" confirmLoading={cashSaving} closable={!cashSaving}
            maskClosable={!cashSaving} onOk={saveCashPayment}
            onCancel={() => { if (!cashSaving) setCashEntry(null); }} forceRender>
            <Alert type="info" showIcon message="Укажите уже состоявшуюся оплату. Банковские платежи, внесённые через Финансы, учитываются автоматически." style={{ marginBottom: 12 }} />
            <Form form={cashForm} layout="vertical">
                <Form.Item name="direction" label="Направление" rules={[{ required: true, message: 'Выберите направление оплаты' }]}>
                    <Select placeholder="Кто кому заплатил" options={[{ value: 'incoming', label: 'Автек заплатил нам' }, { value: 'outgoing', label: 'Мы заплатили Автек' }]} />
                </Form.Item>
                <Form.Item name="amount" label="Сумма, ₽" rules={[{ required: true, message: 'Укажите сумму' }, { type: 'number', min: 0.01, max: 9999999999.99, message: 'Введите положительную сумму' }]}>
                    <InputNumber min={0.01} max={9999999999.99} precision={2} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="payment_date" label="Дата оплаты" rules={[{ required: true, message: 'Укажите дату фактической оплаты' }]}
                    extra={cashEntry && dayjs().isBefore(dayjs(cashEntry.account.start_date), 'day') ? `Учёт начнётся ${dayjs(cashEntry.account.start_date).format('DD.MM.YYYY')}. Более ранние платежи учитываются в начальном сальдо.` : undefined}>
                    <DatePicker format="DD.MM.YYYY" style={{ width: '100%' }} disabledDate={(value) => value.isAfter(dayjs(), 'day') || (cashEntry && value.isBefore(dayjs(cashEntry.account.start_date), 'day'))} />
                </Form.Item>
                <Form.Item name="reference" label="Номер документа / расписки"><Input maxLength={255} /></Form.Item>
                <Form.Item name="notes" label="Комментарий"><Input.TextArea rows={3} maxLength={2000} /></Form.Item>
            </Form>
        </Modal>
        <Modal open={!!editing} title="Настройки взаиморасчётов" okText="Сохранить" onOk={save} onCancel={() => setEditing(null)} forceRender>
            <Form form={form} layout="vertical">
                <Form.Item name="name" label="Название" rules={[{ required: true }]}><Input /></Form.Item>
                <Form.Item name="start_date" label="Дата начала учёта" rules={[{ required: true }]}><DatePicker style={{ width: '100%' }} /></Form.Item>
                <Form.Item name="opening_balance" label="Начальный баланс (плюс — должны Автек)" extra="Оставьте пустым, если баланс ещё уточняется."><InputNumber style={{ width: '100%' }} precision={2} /></Form.Item>
                <Form.Item name="unf_operational" valuePropName="checked"><Checkbox>Оперативный бартер в УНФ, УПД после проверки</Checkbox></Form.Item>
            </Form>
        </Modal>
        <Modal open={history !== null} title="История сверок месяца" footer={<Button onClick={() => setHistory(null)}>Закрыть</Button>} onCancel={() => setHistory(null)} width={700}>
            <Table size="small" rowKey="id" dataSource={history || []} pagination={false} columns={[
                { title: 'Проверено', dataIndex: 'reviewed_at', render: (value) => dayjs(value).format('DD.MM.YYYY HH:mm') },
                { title: 'Баланс', render: (_, row) => `${money(row.snapshot.closing_balance)} ₽` },
                { title: 'Комментарий', dataIndex: 'review_note' },
                { title: '', render: (_, row) => <Button size="small" onClick={() => downloadReview(row)}>Снимок</Button> },
            ]} />
        </Modal>
        <Modal open={closing} title="Подтверждение сверки месяца" okText="Зафиксировать" okButtonProps={{ disabled: !note.trim() }} onOk={close} onCancel={() => setClosing(false)}>
            <Alert type="info" message="Проверьте первичные документы и укажите результат. Сохраняется снимок взаиморасчётов и документов." />
            <Input.TextArea value={note} onChange={(event) => setNote(event.target.value)} rows={4} maxLength={2000} placeholder="Результат сверки и замечания бухгалтера" style={{ marginTop: 12 }} />
        </Modal>
    </Space>;
}
