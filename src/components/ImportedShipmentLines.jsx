/**
 * ImportedShipmentLines — строки реализации, загруженной из УПД Диадока.
 *
 * Для каждой строки видно, с какой позицией номенклатуры она связана (бренд,
 * артикул, название), что написано в УПД, НДС, ГТД, страну и коды маркировки.
 * Строки, которые не удалось сопоставить уверенно (артикул есть у другого
 * товара или не найден), стоят отдельным списком «на сопоставление».
 */
import React, { useRef, useState } from 'react';
import { Alert, Button, Card, Form, Input, Modal, Popover, Select, Space, Table, Tag, Tooltip, Typography, message } from 'antd';
import { CheckCircleOutlined, QrcodeOutlined, WarningOutlined } from '@ant-design/icons';
import api from '../api';
import { searchAutopartsByOem } from '../api/autoparts';
import { lookupBrands } from '../api/brands';
import { describeApiError } from '../utils/apiError';
import { OpenProductButton } from './AutopartPopup';
import { OrderLinks } from './OrderPopup';

const { Text } = Typography;

const money = (v) =>
    v != null ? Number(v).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';

// НДС строки: из УПД, а если его там нет — считаем из суммы с НДС и ставки.
const lineVat = (row) => {
    if (row.import_vat_amount != null) return Number(row.import_vat_amount);
    const gross = Number(row.price || 0) * row.quantity;
    const rate = Number(row.vat_rate || 0);
    if (!gross) return null;
    return gross - gross / (1 + rate / 100);
};

const CodesTag = ({ codes }) => {
    const list = codes || [];
    if (!list.length) return <Text type="secondary">—</Text>;
    return (
        <Popover
            title={`Коды маркировки (${list.length})`}
            content={<div style={{ maxHeight: 260, overflow: 'auto', fontSize: 12 }}>{list.map((c) => <div key={c}>{c}</div>)}</div>}
        >
            <Tag icon={<QrcodeOutlined />} color="blue" style={{ cursor: 'pointer', margin: 0, whiteSpace: 'nowrap' }}>{list.length}</Tag>
        </Popover>
    );
};

const ReviewTable = ({ shipment, onChanged }) => {
    const [options, setOptions] = useState([]);
    const [picked, setPicked] = useState({});
    const [saving, setSaving] = useState(null);
    const timer = useRef(null);

    const search = (q) => {
        clearTimeout(timer.current);
        if (!q || q.length < 2) { setOptions([]); return; }
        timer.current = setTimeout(async () => {
            try {
                const res = await searchAutopartsByOem(q, 30);
                setOptions((res.data || []).map((ap) => ({
                    value: ap.id,
                    label: `${ap.oem_number} — ${ap.name}${ap.brand_name ? ` [${ap.brand_name}]` : ''}`,
                })));
            } catch { /* ignore */ }
        }, 300);
    };

    const match = async (index) => {
        const autopartId = picked[index];
        if (!autopartId) { message.warning('Выберите позицию номенклатуры'); return; }
        setSaving(index);
        try {
            await api.post(
                `/inventory/shipments/${shipment.id}/import-review/${index}/match`,
                { autopart_id: autopartId },
                { timeout: 120000 },
            );
            message.success('Строка сопоставлена');
            setPicked({});
            onChanged();
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось сопоставить'));
            // Запрос мог выполниться на сервере, но ответ не дошёл: обновим карточку.
            if (!err?.response) onChanged();
        } finally {
            setSaving(null);
        }
    };

    const [createFor, setCreateFor] = useState(null);
    const [brandOptions, setBrandOptions] = useState([]);
    const [creating, setCreating] = useState(false);
    const [form] = Form.useForm();
    const brandTimer = useRef(null);

    const searchBrands = (q) => {
        clearTimeout(brandTimer.current);
        brandTimer.current = setTimeout(async () => {
            try {
                const res = await lookupBrands(q || '', 30);
                const list = Array.isArray(res.data) ? res.data : (res.data?.items || []);
                setBrandOptions(list.map((b) => ({ value: b.id, label: b.name })));
            } catch { /* ignore */ }
        }, 250);
    };

    const openCreate = (row) => {
        setCreateFor(row);
        form.setFieldsValue({ brand_id: undefined, oem_number: row.article, name: (row.name || '').replace(/^"|"$/g, '') });
        searchBrands('DRAGONZAP');
    };

    const submitCreate = async () => {
        const values = await form.validateFields();
        setCreating(true);
        try {
            await api.post(
                `/inventory/shipments/${shipment.id}/import-review/${createFor.index}/create`,
                values,
                { timeout: 120000 },
            );
            message.success('Позиция создана и сопоставлена');
            setCreateFor(null);
            setPicked({});
            onChanged();
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось создать позицию'));
            if (!err?.response) onChanged();
        } finally {
            setCreating(false);
        }
    };

    const rows = (shipment.import_review || []).map((line, index) => ({ ...line, index }));
    return (
        <Card
            size="small"
            style={{ marginBottom: 12, borderColor: '#faad14' }}
            title={<Space><WarningOutlined style={{ color: '#faad14' }} />На сопоставление: {rows.length}</Space>}
        >
            <Table
                size="small"
                rowKey="index"
                pagination={false}
                tableLayout="fixed"
                className="compact-table"
                dataSource={rows}
                columns={[
                    { title: 'Артикул', dataIndex: 'article', width: 120, render: (v) => <Text strong>{v || '—'}</Text> },
                    { title: 'Название в УПД', dataIndex: 'name', width: '30%', ellipsis: true, render: (v) => <Tooltip title={v}><Text style={{ fontSize: 12 }}>{v}</Text></Tooltip> },
                    { title: 'Кол', dataIndex: 'quantity', width: 46, align: 'right' },
                    { title: 'Цена', dataIndex: 'price', width: 84, align: 'right', render: money },
                    { title: 'ГТД', dataIndex: 'gtd', width: 130, ellipsis: true, render: (v) => v || <Text type="secondary">—</Text> },
                    { title: 'Маркировка', dataIndex: 'marking_codes', width: 110, render: (v) => <CodesTag codes={v} /> },
                    {
                        title: 'Позиция в системе',
                        width: 400,
                        render: (_, row) => (
                            <Space.Compact style={{ width: '100%' }}>
                                <Select
                                    showSearch
                                    filterOption={false}
                                    placeholder="Найти по артикулу"
                                    style={{ width: '100%' }}
                                    options={options}
                                    value={picked[row.index]}
                                    onSearch={search}
                                    onChange={(v) => setPicked((p) => ({ ...p, [row.index]: v }))}
                                />
                                <Button type="primary" style={{ flex: "none" }} loading={saving === row.index} onClick={() => match(row.index)}>
                                    Связать
                                </Button>
                                <Tooltip title="Создать новую позицию номенклатуры из этой строки УПД">
                                    <Button style={{ flex: 'none' }} onClick={() => openCreate(row)}>Создать</Button>
                                </Tooltip>
                            </Space.Compact>
                        ),
                    },
                ]}
            />
            <Modal
                open={!!createFor}
                title="Создать позицию из строки УПД"
                okText="Создать и сопоставить"
                cancelText="Отмена"
                confirmLoading={creating}
                onOk={submitCreate}
                onCancel={() => setCreateFor(null)}
                destroyOnClose
            >
                <Text type="secondary">
                    Количество, цена, НДС, ГТД, страна и коды маркировки подтянутся из строки УПД.
                    Если пара «бренд + артикул» уже есть в номенклатуре, будет использована она.
                </Text>
                <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
                    <Form.Item name="brand_id" label="Бренд" rules={[{ required: true, message: 'Выберите бренд' }]}>
                        <Select showSearch filterOption={false} options={brandOptions} onSearch={searchBrands}
                            placeholder="Начните вводить бренд" />
                    </Form.Item>
                    <Form.Item name="oem_number" label="Артикул" rules={[{ required: true, message: 'Укажите артикул' }]}>
                        <Input />
                    </Form.Item>
                    <Form.Item name="name" label="Название">
                        <Input />
                    </Form.Item>
                </Form>
            </Modal>
        </Card>
    );
};

const ImportedShipmentLines = ({ shipment, onChanged }) => {
    const items = shipment.items || [];
    const total = items.reduce((sum, it) => sum + Number(it.price || 0) * it.quantity, 0);
    const vatTotal = items.reduce((sum, it) => sum + (lineVat(it) || 0), 0);

    const one = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 };
    const columns = [
        { title: '№', width: 34, render: (_, __, i) => <Text type="secondary" style={{ fontSize: 12 }}>{i + 1}</Text> },
        {
            title: 'Позиция в нашей системе',
            width: '25%',
            render: (_, row) => (
                <div style={{ minWidth: 0 }}>
                    <div style={one}>
                        <Tooltip title={row.import_match === 'manual' ? 'Сопоставлено вручную' : 'Артикул и название совпали'}>
                            <CheckCircleOutlined style={{ color: row.import_match === 'manual' ? '#1677ff' : '#52c41a', marginRight: 6 }} />
                        </Tooltip>
                        <Text strong>{row.stock_autopart_oem}</Text>
                        {row.stock_autopart_brand && <Tag style={{ margin: '0 0 0 6px', fontSize: 11 }}>{row.stock_autopart_brand}</Tag>}
                        <OpenProductButton autopartId={row.autopart_id} onSaved={onChanged} />
                    </div>
                    <Tooltip title={row.stock_autopart_name}>
                        <div style={{ ...one, fontSize: 12, color: '#8c8c8c' }}>{row.stock_autopart_name}</div>
                    </Tooltip>
                </div>
            ),
        },
        {
            title: 'Как в УПД',
            width: '17%',
            render: (_, row) => (
                <div style={{ minWidth: 0 }}>
                    <div style={{ ...one, fontSize: 12 }}>{row.import_article || row.customer_oem}</div>
                    <Tooltip title={row.customer_name}>
                        <div style={{ ...one, fontSize: 12, color: '#8c8c8c' }}>{row.customer_name}</div>
                    </Tooltip>
                </div>
            ),
        },
        {
            title: <Tooltip title="Заказы клиента по этой позиции; курсивом — подобраны по свежим заказам (2 дня, после выходных 4)"><span>Заказ</span></Tooltip>,
            width: 112,
            render: (_, row) => <OrderLinks orders={row.orders} fallbackOrderId={row.source_customer_order_id} />,
        },
        {
            title: 'Кол',
            dataIndex: 'quantity',
            width: 62,
            align: 'right',
            render: (v, row) => (
                <div style={{ whiteSpace: 'nowrap' }}>
                    {v}
                    {row.shortage_quantity > 0 && (
                        <Tooltip title={`Недостача при списании: ${row.shortage_quantity} шт.`}>
                            <Tag color="red" style={{ margin: '0 0 0 4px', fontSize: 11 }}>−{row.shortage_quantity}</Tag>
                        </Tooltip>
                    )}
                </div>
            ),
        },
        { title: 'Цена', dataIndex: 'price', width: 80, align: 'right', render: (v) => <span style={{ whiteSpace: 'nowrap' }}>{money(v)}</span> },
        {
            title: <Tooltip title="Сумма НДС в строке, под ней ставка"><span>НДС</span></Tooltip>,
            width: 82,
            align: 'right',
            render: (_, row) => (
                <div style={{ whiteSpace: 'nowrap' }}>
                    <div style={{ fontSize: 12 }}>{money(lineVat(row))} ₽</div>
                    <div style={{ fontSize: 11, color: '#8c8c8c' }}>ставка {Number(row.vat_rate)} %</div>
                </div>
            ),
        },
        { title: 'Сумма', width: 92, align: 'right', render: (_, row) => <span style={{ whiteSpace: 'nowrap' }}>{money(Number(row.price || 0) * row.quantity)}</span> },
        {
            title: 'ГТД / страна',
            width: 160,
            render: (_, row) =>
                row.import_gtd_number || row.import_country_name ? (
                    <div style={{ minWidth: 0 }}>
                        <Tooltip title={row.import_gtd_number}>
                            <div style={{ ...one, fontSize: 12 }}>{row.import_gtd_number || '—'}</div>
                        </Tooltip>
                        <div style={{ ...one, fontSize: 11, color: '#8c8c8c' }}>{row.import_country_name || row.import_country_code || ''}</div>
                    </div>
                ) : <Text type="secondary">—</Text>,
        },
        { title: 'Маркир.', dataIndex: 'import_marking_codes', width: 70, render: (v) => <CodesTag codes={v} /> },
    ];

    return (
        <>
            {(shipment.import_review || []).length > 0 && <ReviewTable shipment={shipment} onChanged={onChanged} />}
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 12 }}
                message={shipment.stock_applied_at
                    ? 'Реализация из УПД Диадока: остатки списаны'
                    : 'Реализация загружена из УПД Диадока'}
                description={shipment.stock_applied_at
                    ? 'Остатки списаны по FIFO, резерв заказа снят. Чего не хватало на складе, оприходовано техническим приходом дня; он заменится настоящим поступлением от поставщика. В ЭДО документ повторно не отправляется (УПД ушёл клиенту из прежней 1С), в УНФ уходит обычным обменом. Красная «−N» значит, что технический приход создать не удалось, и позиция попала в «Недостачу».'
                    : 'Остатки не затронуты, в 1С и ЭДО она повторно не отправляется. Связь со строкой номенклатуры проверяется по артикулу и названию: если название не совпало, строка попадает в «На сопоставление».'}
            />
            <Table
                size="small"
                rowKey="id"
                pagination={false}
                dataSource={items}
                columns={columns}
                tableLayout="fixed"
                className="compact-table"
                summary={() => (
                    <Table.Summary.Row>
                        <Table.Summary.Cell index={0} colSpan={4}><Text strong>Итого</Text></Table.Summary.Cell>
                        <Table.Summary.Cell index={1} align="right"><Text strong>{items.reduce((s, i) => s + i.quantity, 0)}</Text></Table.Summary.Cell>
                        <Table.Summary.Cell index={2} />
                        <Table.Summary.Cell index={3} align="right"><Text strong>{money(vatTotal)}</Text></Table.Summary.Cell>
                        <Table.Summary.Cell index={4} align="right"><Text strong>{money(total)}</Text></Table.Summary.Cell>
                        <Table.Summary.Cell index={5} colSpan={2} />
                    </Table.Summary.Row>
                )}
            />
        </>
    );
};

export default ImportedShipmentLines;
