import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, DatePicker, Form, Input, InputNumber, Modal, Select, Space, Table, Tabs, Tag, Typography, message } from 'antd';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import api from '../api';
import { processManualCustomerOrder } from '../api/customerOrders';

const { Text, Title } = Typography;
const today = () => dayjs(new Date().toISOString().slice(0, 10));
const statusLabels = {
    new: 'Новый', confirmed: 'Подтверждён', declined: 'Отказ', invoiced: 'В инвойсе',
    canceled: 'Отменён', delivered: 'Доставлен', sending: 'Отправляется',
    unknown: 'Проверить в Emex', rejected: 'Отклонён', applied: 'Принят',
};
const dateRange = { dateFrom: today().subtract(7, 'day').format('YYYY-MM-DD'), dateTo: today().format('YYYY-MM-DD') };
const pagination = { page: 0, pageSize: 50 };

const operations = [
    { label: 'Прайсы и справочники', options: [
        { value: 'prices', label: 'Список прайсов' },
        { value: 'price', label: 'Карточка прайса', code: true },
        { value: 'brands', label: 'Справочник марок', params: { ...pagination, searchString: '' } },
        { value: 'price_create', label: 'Создать прайс', body: {
            name: '', priceListType: 'emex', currencyCode: 'RUR', isProductsInStock: true, margin: 0,
        } },
        { value: 'price_edit', label: 'Настроить название, наценку и доступность', code: true, body: { margin: 0 } },
        { value: 'price_schedule', label: 'Заменить график поставки', code: true, body: {
            priceListScheduleType: 'slow',
            slowSchedule: { schedule: Array.from({ length: 7 }, (_, index) => ({ ordersDayNumber: index + 1, wayTimeInDays: 1 })) },
        } },
        { value: 'price_replace', label: 'Открыть сессию полной замены', code: true, write: true },
        { value: 'price_update', label: 'Открыть сессию частичного обновления', code: true, write: true },
        { value: 'price_part', label: 'Загрузить блок сессии', code: true, upload: true, body: {
            partNumber: 1, rows: [{ makeName: '', detailNumber: '', price: null, quantity: null, pack: 1 }],
        } },
        { value: 'price_start', label: 'Отправить прайс в обработку', code: true, upload: true, write: true },
        { value: 'price_status', label: 'Статус сессии прайса', code: true, upload: true },
        { value: 'price_errors', label: 'Ошибки строк прайса', code: true, upload: true, params: pagination },
    ] },
    { label: 'Заказы и инвойсы', options: [
        { value: 'orders', label: 'Заказы в Emex с фильтрами', params: { ...dateRange, ...pagination, status: ['new'] } },
        { value: 'invoices', label: 'Список инвойсов', params: { ...dateRange, ...pagination } },
        { value: 'invoice', label: 'Карточка инвойса', record: true },
        { value: 'invoice_details', label: 'Строки инвойса', record: true },
        { value: 'invoice_create', label: 'Создать инвойс', body: {
            invoiceNumber: '', invoiceDate: today().format('YYYY-MM-DD'), documentNumber: '', stickerType: 'notStickered',
            details: [{
                orderDetailSubId: null, detailNumber: '', quantity: null, unitPrice: null,
                amount: null, amountWithoutTax: null, taxRate: null, taxAmount: null, fullPrice: null,
                countryCode: null, weight: null, makeName: '',
            }],
        } },
        { value: 'invoice_delete', label: 'Удалить инвойс', record: true, write: true },
    ] },
    { label: 'Поставки и стикеры', options: [
        { value: 'deliveries', label: 'Активные поставки', params: pagination },
        { value: 'delivery_history', label: 'История поставок', params: { ...dateRange, ...pagination } },
        { value: 'delivery_invoices', label: 'Инвойсы поставки', record: true },
        { value: 'delivery_create', label: 'Создать предварительную поставку', body: { invoiceIds: [], expectedSupplyDate: null } },
        { value: 'delivery_delete', label: 'Расформировать поставку', record: true, write: true },
        { value: 'delivery_qr', label: 'Скачать QR поставки', record: true, pdf: true },
        { value: 'stickers', label: 'Получить упаковки для стикеров', record: true },
        { value: 'stickers_edit', label: 'Изменить разбиение на упаковки', record: true, body: {
            items: [{ invoiceDetailId: null, stickers: [{ portion: 1, quantity: null }] }],
        } },
        { value: 'stickers_print', label: 'Скачать стикеры', record: true, pdf: true, body: { format: 'classic' } },
        { value: 'stickers_complete', label: 'Завершить стикерование', record: true, write: true },
    ] },
];

function errorText(error) {
    const detail = error.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (detail?.message) return detail.message;
    return 'Не удалось выполнить операцию Emex';
}

function showPdf(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function EmexPage() {
    const [configs, setConfigs] = useState([]);
    const [configId, setConfigId] = useState(null);
    const [orders, setOrders] = useState([]);
    const [page, setPage] = useState(0);
    const [period, setPeriod] = useState([today().subtract(7, 'day'), today()]);
    const [busy, setBusy] = useState(false);
    const [responding, setResponding] = useState(null);
    const [quantity, setQuantity] = useState(null);
    const [result, setResult] = useState(null);
    const [publications, setPublications] = useState([]);
    const [shipmentId, setShipmentId] = useState(null);
    const [invoiceWarnings, setInvoiceWarnings] = useState([]);
    const [operation, setOperation] = useState(null);
    const [form] = Form.useForm();
    const config = configs.find(row => row.id === configId);

    useEffect(() => {
        api.get('/emex/configs').then(({ data }) => {
            setConfigs(data);
            setConfigId(data[0]?.id ?? null);
        }).catch(error => message.error(errorText(error)));
    }, []);

    const load = useCallback(async () => {
        if (!configId) return;
        const { data } = await api.get(`/emex/${configId}/orders`, { params: { limit: 100, offset: page * 100 } });
        setOrders(data);
    }, [configId, page]);

    useEffect(() => { load().catch(error => message.error(errorText(error))); }, [load]);

    async function perform(task) {
        setBusy(true);
        try {
            await task();
        } catch (error) {
            setResult(error.response?.data?.detail || null);
            message.error(errorText(error));
        } finally {
            setBusy(false);
        }
    }

    function sync() {
        return perform(async () => {
            const { data } = await api.post(`/emex/${configId}/orders/import`, {
                date_from: period[0].format('YYYY-MM-DD'), date_to: period[1].format('YYYY-MM-DD'),
            });
            message.success(`Новых заказов ${data.created}, обновлено ${data.updated}`);
            await load();
        });
    }

    function respond() {
        return perform(async () => {
            const { data } = await api.post(`/emex/${configId}/orders/respond`, {
                items: [{ order_id: responding.id, quantity }],
            });
            setResponding(null);
            setResult(data);
            if (data.applied) message.success('Emex принял ответ');
            else message.warning('Ответ не подтверждён. Проверьте результат перед повтором.');
            await load();
        });
    }

    function loadPublications() {
        return perform(async () => {
            const { data } = await api.get(`/emex/${configId}/publications`);
            setPublications(data);
        });
    }

    function prepareInvoice() {
        return perform(async () => {
            const { data } = await api.get(`/emex/${configId}/invoices/from-shipment/${shipmentId}`);
            form.setFieldValue('body', JSON.stringify(data.body, null, 2));
            setInvoiceWarnings(data.warnings);
        });
    }

    function selectOperation(value) {
        const selected = operations.flatMap(group => group.options).find(row => row.value === value);
        setOperation(selected);
        setInvoiceWarnings([]);
        setShipmentId(null);
        setResult(null);
        form.setFieldsValue({
            price_list_code: config?.code, record_id: null, session_id: null,
            body: selected.body ? JSON.stringify(selected.body, null, 2) : null,
            params: selected.params ? JSON.stringify(selected.params, null, 2) : null,
        });
    }

    function execute(values) {
        const send = () => perform(async () => {
            let body, params;
            try {
                body = values.body ? JSON.parse(values.body) : undefined;
                params = values.params ? JSON.parse(values.params) : undefined;
            } catch {
                message.error('Проверьте синтаксис JSON');
                return;
            }
            const { data } = await api.post(`/emex/${configId}/operations/${operation.value}`, {
                price_list_code: values.price_list_code || null, record_id: values.record_id || null,
                session_id: values.session_id || null, body, params,
            }, operation.pdf ? { responseType: 'blob' } : undefined);
            if (operation.pdf) showPdf(data, `emex-${operation.value}-${values.record_id}.pdf`);
            else setResult(data);
        });
        if ((operation.body || operation.write) && !operation.pdf) {
            Modal.confirm({ title: `Выполнить в Emex · ${operation.label}?`, onOk: send });
        } else void send();
    }

    return <Space direction="vertical" size="middle" style={{ width: '100%', padding: 16 }}>
        <Title level={4} style={{ margin: 0 }}>Emex Supplier</Title>
        <Select value={configId} placeholder="Конфигурация Emex" disabled={busy}
            style={{ width: 'min(420px, 100%)' }}
            options={configs.map(row => ({ value: row.id, label: `${row.customer} · ${row.name} · ${row.code || 'Без кода'}` }))}
            onChange={value => {
                setOrders([]); setConfigId(value); setPage(0); setOperation(null); setResult(null);
                setPublications([]); setInvoiceWarnings([]); setShipmentId(null);
            }} />
        {!configId && <Alert showIcon type="info" message="Укажите код Emex в конфигурации прайса клиента и добавьте токен на сервере." />}
        {configId && <Tabs onChange={key => { setResult(null); if (key === 'publications') void loadPublications(); }} items={[
            { key: 'orders', label: 'Заказы и ответы', children: <>
                <Space wrap style={{ marginBottom: 12 }}>
                    <DatePicker.RangePicker allowClear={false} value={period} onChange={setPeriod} format="DD.MM.YYYY" />
                    <Button type="primary" loading={busy} onClick={sync}>Загрузить и сверить заказы</Button>
                    <Button disabled={!page || busy} onClick={() => setPage(p => p - 1)}>Назад</Button>
                    <Button disabled={orders.length < 100 || busy} onClick={() => setPage(p => p + 1)}>Дальше</Button>
                </Space>
                <Table rowKey="id" size="small" pagination={false} dataSource={orders} columns={[
                    { title: 'Заказ', render: (_, r) => <Link to={`/customer-orders/${r.id}`}>№{r.id}</Link> },
                    { title: 'Товар', render: (_, { remote: r }) => <>{r.makeName} {r.detailNumber}<br />{r.detailName}</> },
                    { title: 'SubId / GlobalId', render: (_, { remote: r }) => [r.orderDetailSubId, r.globalId].filter(Boolean).join(' / ') },
                    { title: 'К поставке', render: (_, { remote: r }) => r.deliveryPlanDate?.slice(0, 10) },
                    { title: 'Кол-во · цена', render: (_, { remote: r }) => `${r.orderedQuantity} · ${r.unitPriceRur} ₽` },
                    { title: 'Emex', render: (_, { remote: r, response }) => <>
                        <Tag>{statusLabels[r.status] || r.status}</Tag>
                        {r.confirmedQuantity != null && <Text>{r.confirmedQuantity} шт.</Text>}
                        {response.state && <div>{statusLabels[response.state] || response.state}</div>}
                    </> },
                    { title: 'Действия', render: (_, row) => <Space wrap>
                        {row.status === 'NEW' && row.remote.status === 'new' && <Button size="small" disabled={busy}
                            onClick={() => perform(async () => { await processManualCustomerOrder(row.id); await load(); })}>
                            Обработать в DragonZap
                        </Button>}
                        <Button size="small" disabled={busy || !['new', 'confirmed'].includes(row.remote.status)
                            || ['sending', 'unknown'].includes(row.response.state)}
                            onClick={() => { setResponding(row); setQuantity(null); }}>Ответить</Button>
                    </Space> },
                ]} />
            </> },
            { key: 'publications', label: 'История публикаций', children: <>
                <Button loading={busy} onClick={loadPublications} style={{ marginBottom: 8 }}>Обновить</Button>
                <Table rowKey="id" size="small" dataSource={publications} pagination={{ pageSize: 10 }} columns={[
                    { title: 'Прайс', dataIndex: 'id' },
                    { title: 'Код', dataIndex: 'code' },
                    { title: 'Сессия', dataIndex: 'session_id' },
                    { title: 'Статус', dataIndex: 'status' },
                    { title: 'Строк / ошибок', render: (_, r) => `${r.rows} / ${r.rejectedRows ?? '—'}` },
                    { title: 'Результат', render: (_, r) => r.error ? <Text type="danger">{r.error}</Text>
                        : r.warning ? <Text type="warning">{r.warning}</Text> : '—' },
                    { title: '', render: (_, r) => <Button size="small" onClick={() => setResult(r)}>Подробнее</Button> },
                ]} />
            </> },
            { key: 'operations', label: 'Прайсы, инвойсы, поставки и стикеры', children: <Card size="small">
                <Select placeholder="Выберите операцию" value={operation?.value} style={{ width: 'min(430px, 100%)', marginBottom: 12 }}
                    options={operations} onChange={selectOperation} disabled={busy} />
                {operation && <Form form={form} layout="vertical" onFinish={execute}>
                    {operation.code && <Form.Item name="price_list_code" label="Код прайса"><Input maxLength={4} /></Form.Item>}
                    {operation.record && <Form.Item name="record_id" label="Идентификатор документа или поставки" rules={[{ required: true }]}>
                        <InputNumber min={1} precision={0} style={{ width: 240 }} />
                    </Form.Item>}
                    {operation.upload && <Form.Item name="session_id" label="Идентификатор сессии" rules={[{ required: true }]}><Input /></Form.Item>}
                    {operation.params && <Form.Item name="params" label="Параметры запроса JSON"><Input.TextArea autoSize={{ minRows: 3, maxRows: 9 }} /></Form.Item>}
                    {operation.value === 'invoice_create' && <Space wrap style={{ marginBottom: 12 }}>
                        <InputNumber min={1} placeholder="ID реализации" value={shipmentId} onChange={setShipmentId} />
                        <Button disabled={!shipmentId} loading={busy} onClick={prepareInvoice}>Заполнить из реализации</Button>
                    </Space>}
                    {operation.value === 'invoice_create' && invoiceWarnings.length > 0 && <Alert showIcon type="warning"
                        message="Проверьте реквизиты инвойса" description={<ul>{invoiceWarnings.map(text => <li key={text}>{text}</li>)}</ul>}
                        style={{ marginBottom: 12 }} />}
                    {operation.body && <Form.Item name="body" label="Данные запроса JSON" rules={[{ required: true }]}><Input.TextArea autoSize={{ minRows: 4, maxRows: 18 }} /></Form.Item>}
                    <Button htmlType="submit" type="primary" loading={busy}>{operation.pdf ? 'Скачать PDF' : 'Выполнить'}</Button>
                </Form>}
            </Card> },
        ]} />}
        {result && <Card size="small" title="Ответ Emex"><pre style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {JSON.stringify(result, null, 2)}
        </pre></Card>}
        <Modal open={!!responding} title="Отправить ответ в Emex" okText="Отправить ответ"
            cancelText="Отмена" confirmLoading={busy} onCancel={() => setResponding(null)} onOk={respond}
            okButtonProps={{ disabled: quantity == null }}>
            {responding && <Space direction="vertical">
                <Text>Заказ №{responding.id} · {responding.remote.makeName} {responding.remote.detailNumber}</Text>
                <Text>Подтверждаемое количество. Ноль означает отказ.</Text>
                <InputNumber min={0} max={responding.remote.confirmedQuantity ?? responding.remote.orderedQuantity}
                    precision={0} value={quantity} onChange={setQuantity} />
            </Space>}
        </Modal>
    </Space>;
}
