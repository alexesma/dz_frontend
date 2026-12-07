import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Alert,
    Button,
    DatePicker,
    Descriptions,
    Drawer,
    Form,
    Input,
    InputNumber,
    Modal,
    Progress,
    Radio,
    Select,
    Space,
    Table,
    Tag,
    Typography,
    message,
} from 'antd';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';

import {
    confirmDiadocCloudSignTask,
    listEtrnDirectory,
    startEtrnT1Sign,
} from '../api/diadoc';
import { listShipments } from '../api/inventory';
import {
    changeTripTransport,
    closeTripLoading,
    createTrip,
    createTripEtrn,
    departTrip,
    getTrip,
    getTripEtrnPrefill,
    handOverTripPackages,
    listTrips,
    reissueTripEtrn,
    scanTripPackage,
} from '../api/trips';

const { Text } = Typography;

const errText = (e, fallback) => e?.response?.data?.detail || fallback;
const fmt = (v) => (v ? dayjs(v).format('DD.MM.YY HH:mm') : '—');

const STATUS = {
    planned: ['default', 'Запланирован'],
    loading: ['processing', 'Погрузка'],
    loaded: ['blue', 'Загружен'],
    in_transit: ['gold', 'В пути'],
    completed: ['success', 'Завершён'],
    cancelled: ['error', 'Отменён'],
};
const KIND = { own: 'Свой транспорт', customer: 'Машина клиента', carrier: 'Перевозчик' };
const RESULT = { delivered: 'Доставлена', refused: 'Отказ', lost: 'Потеряна' };
const WAYBILL = {
    draft: ['default', 'Черновик'],
    sign_pending: ['warning', 'Ждёт подписи'],
    sent: ['processing', 'Отправлена'],
    in_transit: ['blue', 'В пути'],
    delivered: ['success', 'Завершена'],
    refused: ['error', 'Отказ'],
    error: ['error', 'Ошибка'],
};

const statusTag = (map, value) => {
    const [color, text] = map[value] || ['default', value || '—'];
    return <Tag color={color} style={{ marginInlineEnd: 0 }}>{text}</Tag>;
};

const vehicleLabel = (v) => [v.plate_number, v.brand].filter(Boolean).join(' · ');
const driverLabel = (d) => [d.last_name, d.first_name].filter(Boolean).join(' ');

function useDirectories() {
    const [dirs, setDirs] = useState({ carriers: [], vehicles: [], drivers: [] });
    useEffect(() => {
        Promise.all(['carriers', 'vehicles', 'drivers'].map((n) => listEtrnDirectory(n)))
            .then(([c, v, d]) => setDirs({ carriers: c.data, vehicles: v.data, drivers: d.data }))
            .catch(() => {});
    }, []);
    return dirs;
}

const options = (rows, label) => rows.map((r) => ({ value: r.id, label: label(r) }));

function TransportFields({ dirs }) {
    return (
        <>
            <Form.Item name="carrier_id" label="Перевозчик">
                <Select allowClear showSearch optionFilterProp="label"
                    options={options(dirs.carriers, (c) => c.name)} />
            </Form.Item>
            <Form.Item name="vehicle_id" label="Машина">
                <Select allowClear showSearch optionFilterProp="label"
                    options={options(dirs.vehicles, vehicleLabel)} />
            </Form.Item>
            <Form.Item name="driver_id" label="Водитель">
                <Select allowClear showSearch optionFilterProp="label"
                    options={options(dirs.drivers, driverLabel)} />
            </Form.Item>
        </>
    );
}

function CreateTripModal({ open, onClose, onCreated, dirs }) {
    const [form] = Form.useForm();
    const [shipments, setShipments] = useState([]);
    const [saving, setSaving] = useState(false);

    const searchShipments = useCallback(async (query = '') => {
        const { data } = await listShipments({
            limit: 50, status: 'posted', doc_number: query || undefined,
        });
        setShipments((data || []).map((row) => ({
            value: row.id,
            label: `#${row.doc_number || row.id} · ${row.customer_name || '—'}`,
        })));
    }, []);

    useEffect(() => {
        if (open) searchShipments().catch(() => {});
    }, [open, searchShipments]);

    const submit = async () => {
        const values = await form.validateFields();
        setSaving(true);
        try {
            const { data } = await createTrip({
                ...values,
                planned_at: values.planned_at.toISOString(),
                shipment_ids: values.shipment_ids || [],
            });
            message.success(`Рейс №${data.id} создан`);
            form.resetFields();
            onCreated(data);
        } catch (e) {
            message.error(errText(e, 'Не удалось создать рейс'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal title="Новый рейс" open={open} onCancel={onClose} onOk={submit}
            okText="Создать" cancelText="Отмена" confirmLoading={saving} destroyOnClose>
            <Form form={form} layout="vertical"
                initialValues={{ kind: 'own', planned_at: dayjs().hour(9).minute(0) }}>
                <Form.Item name="planned_at" label="Дата и время" rules={[{ required: true }]}>
                    <DatePicker showTime format="DD.MM.YYYY HH:mm" style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="kind" label="Транспорт">
                    <Radio.Group options={Object.entries(KIND).map(([value, label]) => ({ value, label }))} />
                </Form.Item>
                <TransportFields dirs={dirs} />
                <Form.Item name="shipment_ids" label="Реализации">
                    <Select mode="multiple" showSearch filterOption={false}
                        onSearch={(q) => searchShipments(q).catch(() => {})}
                        options={shipments} placeholder="Номер реализации" />
                </Form.Item>
                <Form.Item name="notes" label="Комментарий">
                    <Input.TextArea rows={2} />
                </Form.Item>
            </Form>
        </Modal>
    );
}

function TransportModal({ trip, open, onClose, onChanged, dirs }) {
    const [form] = Form.useForm();
    const submit = async () => {
        const values = await form.validateFields();
        try {
            const { data } = await changeTripTransport(trip.id, values);
            if (data.needs_reissue?.length) {
                message.warning('ЭТрН уже отправлены — их нужно переоформить');
            } else {
                message.success('Данные обновлены');
            }
            onChanged();
        } catch (e) {
            message.error(errText(e, 'Не удалось сменить транспорт'));
        }
    };
    return (
        <Modal title="Сменить машину или водителя" open={open} onCancel={onClose}
            onOk={submit} okText="Сохранить" cancelText="Отмена" destroyOnClose>
            <Form form={form} layout="vertical">
                <TransportFields dirs={dirs} />
                <Form.Item name="reason" label="Причина">
                    <Input />
                </Form.Item>
            </Form>
        </Modal>
    );
}

function TripCard({ tripId, onChanged, dirs }) {
    const [trip, setTrip] = useState(null);
    const [barcode, setBarcode] = useState('');
    const [selected, setSelected] = useState([]);
    const [receiver, setReceiver] = useState('');
    const [result, setResult] = useState('delivered');
    const [transportOpen, setTransportOpen] = useState(false);
    const [note, setNote] = useState('');
    const [closeOpen, setCloseOpen] = useState(false);
    const [prefills, setPrefills] = useState([]);
    const [weights, setWeights] = useState({});
    const [signTask, setSignTask] = useState(null);
    const [code, setCode] = useState('');
    const scanRef = useRef(null);

    const load = useCallback(async () => {
        if (!tripId) return;
        try {
            const { data } = await getTrip(tripId);
            setTrip(data);
        } catch (e) {
            message.error(errText(e, 'Не удалось загрузить рейс'));
        }
    }, [tripId]);

    useEffect(() => { setTrip(null); load(); }, [load]);

    useEffect(() => {
        if (!trip) return;
        const customers = [...new Set(trip.stops.map((s) => s.customer_id).filter(Boolean))];
        Promise.all(customers.map((c) => getTripEtrnPrefill(trip.id, c)
            .then((r) => ({ customer: c, ...r.data }))
            .catch(() => null)))
            .then((rows) => setPrefills(rows.filter(Boolean)));
    }, [trip]);

    const run = async (action, okText) => {
        try {
            await action();
            if (okText) message.success(okText);
            await load();
            onChanged();
        } catch (e) {
            message.error(errText(e, 'Операция не выполнена'));
        }
    };

    const scan = async () => {
        const code = barcode.trim();
        if (!code) return;
        setBarcode('');
        await run(() => scanTripPackage(trip.id, code));
        scanRef.current?.focus();
    };

    const closeLoading = () => run(async () => {
        await closeTripLoading(trip.id, note);
        setCloseOpen(false);
        setNote('');
    }, 'Погрузка закрыта');

    const startSign = async (waybillId) => {
        try {
            const { data } = await startEtrnT1Sign(waybillId);
            setCode('');
            setSignTask(data);
        } catch (e) {
            message.error(errText(e, 'Не удалось запустить подпись'));
        }
        await load();
    };

    const confirmSign = async () => {
        try {
            await confirmDiadocCloudSignTask(signTask.id, code.trim());
            message.success('Т1 подписан и отправлен');
            setSignTask(null);
        } catch (e) {
            message.error(errText(e, 'Не удалось подтвердить подпись'));
        }
        await load();
        onChanged();
    };

    const weightCustomers = prefills.filter((p) => (p.missing || []).some((m) => m.startsWith('масса')));
    const blockers = [...new Set(prefills.flatMap((p) => (p.missing || []).filter((m) => {
        if (!m.startsWith('масса')) return true;
        return !weights[p.customer];
    })))];

    if (!trip) return null;
    const { loading } = trip;
    const canLoad = ['planned', 'loading'].includes(trip.status);
    const canHandOver = ['loaded', 'in_transit'].includes(trip.status);
    const percent = loading.expected ? Math.round((loading.loaded / loading.expected) * 100) : 0;

    return (
        <>
            <Descriptions size="small" column={2} style={{ marginBottom: 12 }}>
                <Descriptions.Item label="Дата">{fmt(trip.planned_at)}</Descriptions.Item>
                <Descriptions.Item label="Статус">{statusTag(STATUS, trip.status)}</Descriptions.Item>
                <Descriptions.Item label="Транспорт">{KIND[trip.kind]}</Descriptions.Item>
                <Descriptions.Item label="Перевозчик">{trip.carrier || '—'}</Descriptions.Item>
                <Descriptions.Item label="Машина">{trip.vehicle || '—'}</Descriptions.Item>
                <Descriptions.Item label="Водитель">{trip.driver || '—'}</Descriptions.Item>
            </Descriptions>
            <Space style={{ marginBottom: 12 }} wrap>
                {trip.status !== 'completed' && (
                    <Button size="small" onClick={() => setTransportOpen(true)}>Сменить машину / водителя</Button>
                )}
                {trip.status === 'loaded' && (
                    <Button size="small" type="primary"
                        onClick={() => run(() => departTrip(trip.id), 'Рейс выехал')}>Выезд</Button>
                )}
            </Space>

            <Text strong>Погрузка</Text>
            <Progress percent={percent} size="small" format={() => `${loading.loaded} из ${loading.expected}`}
                status={loading.missing.length && !canLoad ? 'exception' : undefined} />
            {canLoad && (
                <Space.Compact style={{ width: '100%', margin: '8px 0' }}>
                    <Input ref={scanRef} autoFocus value={barcode} placeholder="Отсканируйте коробку"
                        onChange={(e) => setBarcode(e.target.value)} onPressEnter={scan} />
                    <Button type="primary" onClick={scan}>Принять</Button>
                    <Button onClick={() => (loading.missing.length ? setCloseOpen(true) : closeLoading())}>
                        Закрыть погрузку
                    </Button>
                </Space.Compact>
            )}
            {loading.missing.length > 0 && (
                <Alert type={canLoad ? 'warning' : 'error'} showIcon style={{ marginBottom: 8 }}
                    message={`Не погружено коробок: ${loading.missing.length}`}
                    description={loading.missing.map((m) => m.barcode).join(', ')} />
            )}
            {trip.loading_close_note && (
                <Alert type="info" style={{ marginBottom: 8 }} message={`Погрузка закрыта с причиной: ${trip.loading_close_note}`} />
            )}

            <Table size="small" rowKey="barcode" pagination={false} dataSource={trip.packages}
                rowSelection={canHandOver ? {
                    selectedRowKeys: selected,
                    onChange: setSelected,
                    getCheckboxProps: (r) => ({ disabled: !r.loaded_at || !!r.delivery_result }),
                } : undefined}
                columns={[
                    { title: 'Коробка', dataIndex: 'barcode' },
                    { title: 'Погружена', dataIndex: 'loaded_at', render: fmt },
                    { title: 'Передана', dataIndex: 'handed_over_at', render: fmt },
                    { title: 'Принял', dataIndex: 'received_by', render: (v) => v || '—' },
                    { title: 'Результат', dataIndex: 'delivery_result', render: (v) => RESULT[v] || '—' },
                ]} />

            {canHandOver && (
                <Space wrap style={{ margin: '8px 0 16px' }}>
                    <Input style={{ width: 200 }} placeholder="Кто принял" value={receiver}
                        onChange={(e) => setReceiver(e.target.value)} />
                    <Select style={{ width: 140 }} value={result} onChange={setResult}
                        options={Object.entries(RESULT).map(([value, label]) => ({ value, label }))} />
                    <Button type="primary" disabled={!selected.length}
                        onClick={() => run(async () => {
                            await handOverTripPackages(trip.id, {
                                barcodes: selected, received_by: receiver, result,
                            });
                            setSelected([]);
                        }, 'Передача записана')}>
                        Передать выбранные ({selected.length})
                    </Button>
                </Space>
            )}

            <Text strong>Электронная транспортная накладная</Text>
            {!trip.waybills.length && blockers.length > 0 && (
                <Alert type="warning" showIcon style={{ margin: '8px 0' }}
                    message={`Для ЭТрН не хватает: ${blockers.join(', ')}`} />
            )}
            {!trip.waybills.length && weightCustomers.length > 0 && (
                <Space wrap style={{ margin: '4px 0 8px' }}>
                    {weightCustomers.map((p) => (
                        <InputNumber key={p.customer} min={0} step={0.1} addonBefore={`Клиент ${p.customer}`}
                            addonAfter="кг" placeholder="Масса брутто"
                            value={weights[p.customer]}
                            onChange={(v) => setWeights((w) => ({ ...w, [p.customer]: v }))} />
                    ))}
                </Space>
            )}
            <Table size="small" rowKey="id" pagination={false} dataSource={trip.waybills}
                locale={{ emptyText: 'ЭТрН ещё не создана' }}
                style={{ margin: '8px 0' }}
                columns={[
                    { title: 'Номер', dataIndex: 'number', render: (v) => v || '—' },
                    { title: 'Статус', dataIndex: 'status', render: (v) => statusTag(WAYBILL, v) },
                    { title: 'Этап', dataIndex: 'stage', render: (v) => v || '—' },
                    {
                        title: 'Приёмка', dataIndex: 't3_state',
                        render: (v, r) => (r.t3_result ? `Т3: ${r.t3_result}` : (v === 'none' ? '—' : v)),
                    },
                    {
                        title: 'Ошибка / внимание', dataIndex: 'error',
                        render: (v, r) => (
                            <>
                                {r.needs_reissue && <Tag color="error">Нужно переоформить</Tag>}
                                {r.superseded_by && <Tag>Заменена №{r.superseded_by}</Tag>}
                                {r.reissue_of && <Tag color="blue">Взамен №{r.reissue_of}</Tag>}
                                {v ? <Text type="danger">{v}</Text> : null}
                            </>
                        ),
                    },
                    {
                        title: '', key: 'actions',
                        render: (_, r) => {
                            if (r.needs_reissue) {
                                return (
                                    <Button size="small" danger
                                        onClick={() => run(() => reissueTripEtrn(r.id), 'Создан новый черновик ЭТрН')}>
                                        Переоформить
                                    </Button>
                                );
                            }
                            if (['draft', 'error', 'sign_pending'].includes(r.status) && !r.superseded_by) {
                                return (
                                    <Button size="small" type="primary" onClick={() => startSign(r.id)}>
                                        Подписать Т1
                                    </Button>
                                );
                            }
                            return null;
                        },
                    },
                ]} />
            {trip.waybills.some((w) => w.needs_reissue) && (
                <Alert type="info" showIcon style={{ marginBottom: 8 }}
                    message="После переоформления аннулируйте старую ЭТрН в Диадоке (раздел «Перевозки»)." />
            )}
            {!trip.waybills.length && (
                <Button size="small" disabled={blockers.length > 0 || !trip.shipment_ids.length}
                    onClick={() => run(() => createTripEtrn(trip.id, weights), 'Черновики ЭТрН созданы')}>
                    Создать ЭТрН из рейса
                </Button>
            )}

            <Modal title="Подпись Т1" open={Boolean(signTask)} onCancel={() => setSignTask(null)}
                onOk={confirmSign} okText="Подписать" cancelText="Отмена" destroyOnClose>
                <Text type="secondary">Введите код из SMS для облачной подписи.</Text>
                <Input style={{ marginTop: 8 }} autoFocus placeholder="Код из SMS" value={code}
                    onChange={(e) => setCode(e.target.value)} onPressEnter={confirmSign} />
            </Modal>

            <Modal title="Закрыть погрузку с недогрузом" open={closeOpen} onCancel={() => setCloseOpen(false)}
                onOk={closeLoading} okText="Закрыть" cancelText="Назад"
                okButtonProps={{ disabled: !note.trim() }}>
                <Alert type="warning" showIcon style={{ marginBottom: 8 }}
                    message={`Не погружено коробок: ${loading.missing.length}`}
                    description={loading.missing.map((m) => m.barcode).join(', ')} />
                <Input.TextArea rows={2} placeholder="Причина (обязательно)" value={note}
                    onChange={(e) => setNote(e.target.value)} />
            </Modal>
            <TransportModal trip={trip} open={transportOpen} dirs={dirs}
                onClose={() => setTransportOpen(false)}
                onChanged={() => { setTransportOpen(false); load(); onChanged(); }} />
        </>
    );
}

export default function TripsPage() {
    const [rows, setRows] = useState([]);
    const [status, setStatus] = useState();
    const [loading, setLoading] = useState(false);
    const [createOpen, setCreateOpen] = useState(false);
    const [openId, setOpenId] = useState(null);
    const dirs = useDirectories();

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await listTrips({ status });
            setRows(data);
        } catch (e) {
            message.error(errText(e, 'Не удалось загрузить рейсы'));
        } finally {
            setLoading(false);
        }
    }, [status]);

    useEffect(() => { load(); }, [load]);

    const columns = useMemo(() => [
        { title: '№', dataIndex: 'id', width: 60 },
        { title: 'Дата', dataIndex: 'planned_at', width: 120, render: fmt },
        {
            title: 'Транспорт', key: 'transport',
            render: (_, r) => (
                <div style={{ lineHeight: 1.25 }}>
                    <div>{KIND[r.kind]}{r.carrier ? ` · ${r.carrier}` : ''}</div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                        {[r.vehicle, r.driver].filter(Boolean).join(' · ') || '—'}
                    </Text>
                </div>
            ),
        },
        { title: 'Статус', dataIndex: 'status', width: 130, render: (v) => statusTag(STATUS, v) },
        {
            title: 'Коробки', key: 'boxes', width: 190,
            render: (_, r) => (
                <span>
                    погружено {r.loading.loaded}/{r.loading.expected}
                    {r.loading.missing.length > 0 && r.status !== 'planned' && r.status !== 'loading'
                        ? <Tag color="error" style={{ marginLeft: 4 }}>не хватает {r.loading.missing.length}</Tag> : null}
                    <br /><Text type="secondary" style={{ fontSize: 12 }}>передано {r.handed_over}</Text>
                </span>
            ),
        },
        {
            title: 'ЭТрН', key: 'waybills', width: 170,
            render: (_, r) => (r.waybills.length
                ? r.waybills.map((w) => (
                    <div key={w.id}>
                        {statusTag(WAYBILL, w.status)}
                        {w.needs_reissue && <Tag color="error" style={{ marginLeft: 4 }}>переоформить</Tag>}
                    </div>
                ))
                : <Text type="secondary">—</Text>),
        },
    ], []);

    return (
        <div style={{ padding: 16 }}>
            <Space style={{ marginBottom: 12 }} wrap>
                <Typography.Title level={4} style={{ margin: 0 }}>Рейсы</Typography.Title>
                <Select allowClear placeholder="Статус" style={{ width: 160 }} value={status} onChange={setStatus}
                    options={Object.entries(STATUS).map(([value, [, label]]) => ({ value, label }))} />
                <Button icon={<ReloadOutlined />} onClick={load} />
                <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>Новый рейс</Button>
            </Space>
            <Table size="small" rowKey="id" loading={loading} dataSource={rows} columns={columns}
                pagination={{ pageSize: 30, hideOnSinglePage: true }}
                onRow={(r) => ({ onClick: () => setOpenId(r.id), style: { cursor: 'pointer' } })} />
            <Drawer title={openId ? `Рейс №${openId}` : ''} open={!!openId} width={720}
                onClose={() => setOpenId(null)} destroyOnClose>
                {openId && <TripCard tripId={openId} dirs={dirs} onChanged={load} />}
            </Drawer>
            <CreateTripModal open={createOpen} dirs={dirs} onClose={() => setCreateOpen(false)}
                onCreated={(trip) => { setCreateOpen(false); load(); setOpenId(trip.id); }} />
        </div>
    );
}
