import { useState } from 'react';
import { Alert, Button, DatePicker, Form, Input, InputNumber, Modal, Select, Space, Table, Tag, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { getOzonFbo, getOzonRaw, getOzonSupplies, postOzonFbo } from '../api/ozon';

const issue = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail : error.response ? 'Не удалось выполнить запрос к Ozon.' : error.message;
const errorList = (value) => [...(value?.errors || []), ...(value?.error_reasons || []),
    ...(value?.error_reason && value.error_reason !== 'UNSPECIFIED' ? [value.error_reason] : [])]
    .map((item) => typeof item === 'string' ? item : item.message || item.error_message).filter(Boolean).join(', ');

function SupplyDraft({ onClose, refresh }) {
    const [clusters, setClusters] = useState([]);
    const [dropoffs, setDropoffs] = useState([]);
    const [kind, setKind] = useState('DIRECT');
    const [draftId, setDraftId] = useState('');
    const [draft, setDraft] = useState(null);
    const [placement, setPlacement] = useState(null);
    const [selectedWarehouse, setSelectedWarehouse] = useState(undefined);
    const [bundles, setBundles] = useState(null);
    const [slots, setSlots] = useState([]);
    const [slot, setSlot] = useState(null);
    const [period, setPeriod] = useState([dayjs(), dayjs().add(7, 'day')]);
    const [timezone, setTimezone] = useState(null);
    const [booking, setBooking] = useState(null);
    const [bookingStarted, setBookingStarted] = useState(false);
    const [busy, setBusy] = useState(false);

    async function run(task) {
        setBusy(true);
        try {
            await task();
        } catch (error) {
            message.error(issue(error));
        } finally {
            setBusy(false);
        }
    }

    async function create(values) {
        const { data } = await postOzonFbo('drafts', {
            cluster_id: values.cluster_id,
            items: values.items,
            dropoff: kind === 'CROSSDOCK' ? dropoffs.find((item) => String(item.warehouse_id) === values.dropoff) : undefined,
        });
        if (!data.draft_id) throw new Error(errorList(data) || 'Ozon не вернул номер черновика.');
        setDraftId(String(data.draft_id));
        setDraft(null);
        setPlacement(null);
        setBundles(null);
        setSlots([]);
        setSlot(null);
        setBooking(null);
        setBookingStarted(false);
        message.success(`Черновик ${data.draft_id} создан. Проверьте расчёт складов.`);
    }

    async function lookup() {
        const { data } = await getOzonFbo(`drafts/${draftId}`);
        setDraft(data);
    }

    async function loadSlots() {
        const { data } = await postOzonFbo(`drafts/${draftId}/slots`, {
            ...placement, date_from: period[0].format('YYYY-MM-DD'), date_to: period[1].format('YYYY-MM-DD'),
        });
        const calendar = data.result?.drop_off_warehouse_timeslots;
        setSlots((calendar?.days || []).flatMap((day) => day.timeslots || []));
        setTimezone(calendar?.warehouse_timezone);
        setSlot(null);
        if (!calendar) message.warning(errorList(data) || 'Ozon не вернул доступных таймслотов.');
    }

    async function status() {
        const { data } = await getOzonFbo(`drafts/${draftId}/booking`);
        setBooking(data);
        if (data.status === 'SUCCESS') refresh();
    }

    async function book() {
        setBookingStarted(true);
        const { data } = await postOzonFbo(`drafts/${draftId}/book`, { ...placement, ...slot });
        if (errorList(data)) {
            setBooking(data);
            const retryable = (data.error_reasons || []).includes('TIMESLOT_NOT_AVAILABLE');
            if (retryable) {
                setBookingStarted(false);
                setSlot(null);
                setSlots([]);
            }
            return;
        }
        await status();
    }

    async function loadBundle(bundleId, lastId) {
        const { data } = await getOzonFbo('bundle', { bundle_id: bundleId, last_id: lastId });
        setBundles((previous) => ({
            rows: lastId ? [...previous.rows, ...(data.items || [])] : data.items || [],
            next: data.has_next && data.last_id !== lastId ? data.last_id : null,
            id: bundleId,
        }));
    }

    const warehouses = (draft?.clusters || []).flatMap((cluster) =>
        (cluster.warehouses || []).filter((row) =>
            row.availability_status?.state === 'FULL_AVAILABLE'
                && (cluster.supply_type === 'CROSSDOCK' || row.storage_warehouse?.warehouse_id)
        ).map((row, index) => ({
            value: `${cluster.macrolocal_cluster_id}-${row.storage_warehouse?.warehouse_id || index}`,
            label: [row.storage_warehouse?.name, cluster.cluster_name].filter(Boolean).join(' · '),
            bundleId: row.bundle_id,
            rejectedBundleId: row.restricted_bundle_id,
            tags: row.supply_tags || [],
            placement: {
                cluster_id: cluster.macrolocal_cluster_id,
                warehouse_id: row.storage_warehouse?.warehouse_id || 0,
                supply_type: cluster.supply_type,
            },
        })));
    const selected = placement && warehouses.find((item) => item.value === selectedWarehouse);
    return <Modal open width={780} title="Поставка FBO" footer={null} onCancel={() => { if (!busy) onClose(); }}>
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
            <Form layout="vertical" initialValues={{ items: [{ quantity: 1 }] }}
                onFinish={(values) => run(() => create(values))}>
                <Space wrap>
                    <Select value={kind} onChange={setKind} style={{ width: 180 }}
                        options={[{ value: 'DIRECT', label: 'Прямая' }, { value: 'CROSSDOCK', label: 'Кросс-докинг' }]} />
                    <Button disabled={busy} onClick={() => run(async () => {
                        const { data } = await getOzonFbo('clusters');
                        setClusters(data.clusters || []);
                    })}>Загрузить кластеры</Button>
                </Space>
                <Form.Item name="cluster_id" label="Кластер размещения" rules={[{ required: true }]}>
                    <Select showSearch optionFilterProp="label" placeholder="Выберите кластер"
                        options={clusters.map((row) => ({
                            value: String(row.macrolocal_cluster_id ?? row.id), label: row.name,
                        }))} />
                </Form.Item>
                {kind === 'CROSSDOCK' && <>
                    <Input.Search placeholder="Название пункта передачи Ozon" enterButton="Найти" loading={busy}
                        onSearch={(search) => run(async () => {
                            const { data } = await getOzonRaw('fbo-warehouses', { search });
                            setDropoffs(data.data?.search || []);
                        })} />
                    <Form.Item name="dropoff" label="Пункт передачи" rules={[{ required: true }]}>
                        <Select options={dropoffs.map((item) => ({
                            value: String(item.warehouse_id), label: `${item.name} · ${item.address || ''}`,
                        }))} />
                    </Form.Item>
                </>}
                <Form.List name="items">
                    {(fields, { add, remove }) => <>
                        {fields.map((field) => <Space key={field.key} align="start">
                            <Form.Item name={[field.name, 'sku']} rules={[{ required: true, pattern: /^[1-9]\d*$/ }]}>
                                <Input placeholder="SKU Ozon" />
                            </Form.Item>
                            <Form.Item name={[field.name, 'quantity']} rules={[{ required: true }]}>
                                <InputNumber min={1} precision={0} placeholder="Количество" />
                            </Form.Item>
                            <Button disabled={fields.length === 1} onClick={() => remove(field.name)}>Убрать</Button>
                        </Space>)}
                        <div><Button onClick={() => add({ quantity: 1 })}>Добавить товар</Button></div>
                    </>}
                </Form.List>
                <Button htmlType="submit" type="primary" loading={busy} style={{ marginTop: 12 }}>
                    Создать черновик Ozon
                </Button>
            </Form>
            <Space wrap>
                <Input value={draftId} placeholder="Номер существующего черновика" style={{ width: 270 }}
                    onChange={(event) => {
                        setDraftId(event.target.value.trim());
                        setDraft(null);
                        setPlacement(null);
                        setBundles(null);
                        setSlot(null);
                        setSlots([]);
                        setBooking(null);
                        setBookingStarted(false);
                    }} />
                <Button disabled={busy || !/^[1-9]\d*$/.test(draftId)}
                    onClick={() => run(lookup)}>Проверить расчёт</Button>
                <Button disabled={busy || !/^[1-9]\d*$/.test(draftId)}
                    onClick={() => run(status)}>Проверить заявку</Button>
            </Space>
            {draft && <Tag>{draft.status === 'IN_PROGRESS' ? 'Ozon рассчитывает склады' : draft.status}</Tag>}
            {errorList(draft) && <Alert type="warning" message={errorList(draft)} />}
            {draft?.status === 'SUCCESS' && <Space wrap>
                <Select style={{ width: 270 }} placeholder="Склад размещения" options={warehouses}
                    value={placement ? selectedWarehouse : undefined}
                    onChange={(value, option) => {
                        setSelectedWarehouse(value);
                        setPlacement(option.placement);
                        setBundles(null);
                        setSlot(null);
                        setSlots([]);
                    }} />
                <DatePicker.RangePicker allowClear={false} value={period} onChange={setPeriod} />
                <Button disabled={busy || !placement} onClick={() => run(loadSlots)}>Найти таймслоты</Button>
            </Space>}
            {selected && <Space wrap>
                {selected.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}
                {selected.bundleId && <Button disabled={busy} onClick={() => run(() => loadBundle(selected.bundleId))}>
                    Товары, принятые в расчёт
                </Button>}
                {selected.rejectedBundleId && <Button disabled={busy}
                    onClick={() => run(() => loadBundle(selected.rejectedBundleId))}>Исключённые товары</Button>}
            </Space>}
            {bundles && <>
                <Table size="small" rowKey="sku" dataSource={bundles.rows} pagination={{ hideOnSinglePage: true }}
                    columns={[
                        { title: 'Артикул', dataIndex: 'offer_id' },
                        { title: 'Товар', dataIndex: 'name' },
                        { title: 'Количество', dataIndex: 'quantity' },
                    ]} />
                {bundles.next && <Button disabled={busy} onClick={() => run(() => loadBundle(bundles.id, bundles.next))}>
                    Загрузить ещё товары
                </Button>}
            </>}
            {slots.length > 0 && <Space wrap>
                <Select style={{ width: 340 }} placeholder={timezone ? `Таймслот · ${timezone}` : 'Таймслот'}
                    value={slot?.from_in_timezone}
                    options={slots.map((item) => ({
                        value: item.from_in_timezone,
                        label: `${item.from_in_timezone} – ${item.to_in_timezone}`, item,
                    }))}
                    onChange={(_, option) => setSlot(option.item)} />
                <Button type="primary" disabled={!slot || busy || (bookingStarted && booking?.status !== 'FAILED')
                    || ['SUCCESS', 'IN_PROGRESS'].includes(booking?.status)}
                    onClick={() => Modal.confirm({
                        title: 'Создать поставку и забронировать выбранный таймслот?',
                        okText: 'Создать поставку', cancelText: 'Отмена', onOk: () => run(book),
                    })}>Создать поставку</Button>
            </Space>}
            {booking && <Alert type={booking.status === 'SUCCESS' ? 'success' : 'info'}
                message={booking.order_id ? `Заявка Ozon № ${booking.order_id}`
                    : errorList(booking) || booking.status || 'Проверьте статус заявки'} />}
        </Space>
    </Modal>;
}

function SupplyActs({ order, writesEnabled, onClose }) {
    const [summary, setSummary] = useState([]);
    const [products, setProducts] = useState([]);
    const [approval, setApproval] = useState(null);
    const [busy, setBusy] = useState(false);

    async function run(task) {
        setBusy(true);
        try { await task(); } catch (error) { message.error(issue(error)); } finally { setBusy(false); }
    }

    async function load() {
        const { data } = await getOzonFbo(`orders/${order.id}/acts`);
        setSummary(data.supplies_acts || []);
        if (!data.supplies_acts?.length) message.info('Ozon ещё не опубликовал акты по заявке.');
    }

    async function approve(act) {
        const { data } = await postOzonFbo(`orders/${order.id}/acts/${act.act_id}/approve`);
        if (!data.operation_id) throw new Error(errorList(data) || 'Ozon не вернул номер операции.');
        setApproval({ id: data.operation_id, status: 'IN_PROGRESS' });
    }

    return <Modal open width={900} title={`Акты приёмки · ${order.number || order.id}`}
        footer={null} onCancel={() => { if (!busy) onClose(); }}>
        <Space direction="vertical" style={{ width: '100%' }}>
            <Button loading={busy} onClick={() => run(load)}>Загрузить акты</Button>
            {summary.map((supply) => <div key={supply.supply_id}>
                <Typography.Text strong>Поставка {supply.supply_id}</Typography.Text>
                <Button type="link" disabled={busy} onClick={() => run(async () => {
                    const { data } = await getOzonFbo(`supplies/${supply.supply_id}/acts`);
                    setProducts((data.supply_acts || []).flatMap((act) =>
                        (act.items || []).map((item) => ({ ...item, type: act.type, actId: act.act_id }))));
                })}>Товары и расхождения</Button>
                <Table size="small" rowKey="act_id" pagination={false} dataSource={supply.supply_acts}
                    columns={[
                        { title: 'Акт', dataIndex: 'act_number' }, { title: 'Тип', dataIndex: 'type' },
                        { title: 'Статус', dataIndex: 'act_state' }, { title: 'Заявлено', dataIndex: ['summary', 'declared_quantity'] },
                        { title: 'Принято', dataIndex: ['summary', 'fact_quantity'] },
                        { title: 'Действие', render: (_, act) => writesEnabled && act.act_state === 'AWAITING_APPROVAL_BY_SELLER'
                            && <Button disabled={busy || approval?.status === 'IN_PROGRESS'} onClick={() => Modal.confirm({
                                title: `Согласовать акт ${act.act_number || act.act_id} в Ozon?`,
                                content: 'Проверьте количества и расхождения в акте перед согласованием.',
                                okText: 'Согласовать', cancelText: 'Назад', onOk: () => run(() => approve(act)),
                            })}>Согласовать</Button> },
                    ]} />
            </div>)}
            {approval && <Space>
                <Tag>{approval.error_message || approval.status}</Tag>
                <Button disabled={busy} onClick={() => run(async () => {
                    const { data } = await getOzonFbo('acts/approval', { operation_id: approval.id });
                    setApproval({ id: approval.id, ...data });
                    if (data.status === 'SUCCESS') await load();
                })}>Проверить согласование</Button>
            </Space>}
            {products.length > 0 && <Table size="small" dataSource={products}
                rowKey={(row, index) => `${row.actId}-${row.sku_info?.sku}-${index}`}
                columns={[
                    { title: 'Товар', dataIndex: ['sku_info', 'name'] },
                    { title: 'Артикул', dataIndex: ['sku_info', 'offer_id'] },
                    { title: 'Тип', dataIndex: 'type' },
                    { title: 'Заявлено', dataIndex: 'declared_quantity' },
                    { title: 'Принято', dataIndex: 'fact_quantity' },
                ]} />}
        </Space>
    </Modal>;
}

export default function OzonFbo({ writesEnabled }) {
    const [items, setItems] = useState(null);
    const [loading, setLoading] = useState(false);
    const [draft, setDraft] = useState(false);
    const [order, setOrder] = useState(null);
    async function load() {
        setLoading(true);
        try {
            const { data } = await getOzonSupplies();
            setItems(data.items);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }
    return <Space direction="vertical" style={{ width: '100%' }}>
        <Space wrap>
            <Button type="primary" loading={loading} onClick={load}>Загрузить заявки на поставку FBO</Button>
            {writesEnabled && <Button onClick={() => setDraft(true)}>Создать поставку или открыть черновик</Button>}
        </Space>
        {items && <Table size="small" rowKey="id" className="ozon-table" dataSource={items}
            pagination={{ pageSize: 25, hideOnSinglePage: true }}
            columns={[
                { title: 'Заявка', dataIndex: 'number' }, { title: 'Статус', dataIndex: 'state' },
                { title: 'Создана', dataIndex: 'created' }, { title: 'Поставок', dataIndex: 'supplies' },
                { title: 'Склад отгрузки', dataIndex: 'warehouse' },
                { title: 'Приёмка', render: (_, row) => <Button onClick={() => setOrder(row)}>Акты</Button> },
            ]} />}
        {draft && <SupplyDraft onClose={() => setDraft(false)} refresh={load} />}
        {order && <SupplyActs order={order} writesEnabled={writesEnabled} onClose={() => setOrder(null)} />}
    </Space>;
}
