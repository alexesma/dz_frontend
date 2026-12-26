import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Button, Card, DatePicker, Empty, Input, InputNumber, Segmented, Select,
    Space, Table, Tag, Typography, message,
} from 'antd';
import dayjs from 'dayjs';
import { Link, useSearchParams } from 'react-router-dom';

import {
    createShipmentCorrection, getShipment,
    getShipmentCorrectionPrintUrl, listShipmentCorrections,
    listShipments, postShipmentCorrection, updateShipmentCorrection,
} from '../api/inventory';
import {
    createDiadocOutboundDocumentFromShipmentCorrection,
    getDiadocShipmentCorrectionReadiness, listDiadocOutboundDocuments,
} from '../api/diadoc';
import OneCCorrectionState from './OneCCorrectionState';
import { usePrintDelivery } from '../utils/usePrintDelivery';
import './ShipmentCorrectionsPage.css';

const { Title, Text } = Typography;
const errorText = (error) => {
    const detail = error?.response?.data?.detail;
    if (Array.isArray(detail)) return detail.map((item) => item.msg || String(item)).join('; ');
    return detail || error?.message || 'Ошибка';
};
const today = () => dayjs().format('YYYY-MM-DD');
const money = (value) => Number(value || 0).toLocaleString('ru-RU', {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
});
const Field = ({ label, wide, children }) => (
    <label className={wide ? 'ukd-field ukd-field--wide' : 'ukd-field'}>
        <span>{label}</span>
        {children}
    </label>
);

export default function ShipmentCorrectionsPage() {
    const [searchParams] = useSearchParams();
    const initialShipmentId = Number(searchParams.get('shipmentId')) || null;
    const { printUrl } = usePrintDelivery('a4');
    const [corrections, setCorrections] = useState([]);
    const [shipmentOptions, setShipmentOptions] = useState([]);
    const [shipment, setShipment] = useState(null);
    const [sourceFunction, setSourceFunction] = useState('КСЧФДИС');
    const [selected, setSelected] = useState(null);
    const [values, setValues] = useState({});
    const [busy, setBusy] = useState(false);
    const [view, setView] = useState('all');
    const [form, setForm] = useState({
        doc_number: '', doc_date: today(), basis_number: '', basis_date: today(),
        basis_description: '', reason: '', document_function: 'КСЧФДИС',
    });

    const refresh = useCallback(async (shipmentId) => {
        const response = await listShipmentCorrections(
            shipmentId ? { shipment_id: shipmentId } : {}
        );
        setCorrections(response.data || []);
        return response.data || [];
    }, []);

    const searchShipments = useCallback(async (query = '') => {
        const { data } = await listShipments({
            limit: 50, status: 'posted', doc_number: query || undefined,
        });
        setShipmentOptions((data || [])
            .map((row) => ({
                value: row.id,
                label: `#${row.doc_number || row.id} · ${row.customer_name || '—'}`,
            })));
    }, []);

    const loadShipment = useCallback(async (id) => {
        if (!id) { setShipment(null); setSelected(null); return; }
        const [{ data }, rows, outbound] = await Promise.all([
            getShipment(id), refresh(id),
            listDiadocOutboundDocuments({ source_type: 'shipment_document', source_id: id })
                .then((response) => response.data || []).catch(() => []),
        ]);
        const source = outbound.find((row) => row.type_named_id === 'UniversalTransferDocument'
            && row.message_id && row.entity_id && !row.is_draft
            && !['error', 'rejected', 'revoked'].includes(row.status));
        const functionBySource = { ДОП: 'ДИС', СЧФ: 'КСЧФ', СЧФДОП: 'КСЧФДИС' };
        const nextFunction = functionBySource[source?.document_function] || 'КСЧФДИС';
        setSourceFunction(nextFunction);
        setShipment(data);
        setSelected(null);
        setValues({});
        setForm({
            doc_number: '', doc_date: today(), basis_number: '', basis_date: today(),
            basis_description: '', reason: '', document_function: nextFunction,
        });
        setShipmentOptions((previous) => previous.some((row) => row.value === id)
            ? previous : [{
                value: id,
                label: `#${data.doc_number || id} · ${data.customer_name || '—'}`,
            }, ...previous]);
        return rows;
    }, [refresh]);

    useEffect(() => {
        searchShipments().catch((error) => message.error(errorText(error)));
        if (initialShipmentId) loadShipment(initialShipmentId).catch((error) => message.error(errorText(error)));
        else refresh().catch((error) => message.error(errorText(error)));
    }, [initialShipmentId, loadShipment, refresh, searchShipments]);

    const waiting = corrections.some((row) => row.one_c_status === 'pending');
    useEffect(() => {
        if (!waiting) return undefined;
        const timer = setInterval(async () => {
            const rows = await refresh(shipment?.id).catch(() => null);
            if (rows) setSelected((current) => rows.find((row) => row.id === current?.id) || current);
        }, 5000);
        return () => clearInterval(timer);
    }, [waiting, refresh, shipment?.id]);

    const currentValues = useMemo(() => {
        const result = Object.fromEntries((shipment?.items || []).map((row) => [
            row.id, { quantity: Number(row.quantity), price: Number(row.price || 0) },
        ]));
        [...corrections].reverse().filter((row) => row.status === 'posted').forEach((doc) => {
            doc.items.forEach((row) => {
                result[row.shipment_item_id] = {
                    quantity: Number(row.quantity_after),
                    price: Number(row.price_after),
                };
            });
        });
        return result;
    }, [shipment, corrections]);

    const openCorrection = async (doc) => {
        if (!shipment || Number(shipment.id) !== Number(doc.shipment_id)) {
            await loadShipment(doc.shipment_id);
        }
        setSelected(doc);
        setForm({
            // «б/н» — черновик без номера: порядковый присвоится при проведении
            doc_number: doc.doc_number === 'б/н' ? '' : doc.doc_number, doc_date: doc.doc_date,
            basis_number: doc.basis_number, basis_date: doc.basis_date,
            basis_description: doc.basis_description, reason: doc.reason,
            document_function: doc.document_function,
        });
        setValues(Object.fromEntries(doc.items.map((row) => [
            row.shipment_item_id,
            { quantity: Number(row.quantity_after), price: Number(row.price_after) },
        ])));
    };

    const startNew = () => {
        setSelected(null);
        setValues({});
        setForm({
            doc_number: '', doc_date: today(), basis_number: '', basis_date: today(),
            basis_description: '', reason: '', document_function: sourceFunction,
        });
    };

    const changedItems = (shipment?.items || []).filter((row) => {
        const current = currentValues[row.id];
        const desired = values[row.id] || current;
        return current && desired && (
            Number(desired.quantity) !== Number(current.quantity)
            || Number(desired.price) !== Number(current.price)
        );
    }).map((row) => ({
        shipment_item_id: row.id,
        quantity_after: Number((values[row.id] || currentValues[row.id]).quantity),
        price_after: Number((values[row.id] || currentValues[row.id]).price),
    }));

    const save = async (postNow = false) => {
        if (!shipment) { message.warning('Выберите реализацию'); return; }
        if (Object.values(values).some((item) => item.quantity == null || item.price == null)) {
            message.warning('Заполните количество и цену для изменённых строк');
            return;
        }
        if (!changedItems.length) { message.warning('Измените количество или цену'); return; }
        setBusy(true);
        try {
            const payload = { ...form, shipment_id: shipment.id, items: changedItems };
            const { data } = selected
                ? await updateShipmentCorrection(selected.id, payload)
                : await createShipmentCorrection(payload);
            const result = postNow ? (await postShipmentCorrection(data.id)).data : data;
            await refresh(shipment.id);
            setSelected(result);
            message.success(postNow ? 'Корректировка проведена' : 'Черновик сохранён');
        } catch (error) {
            message.error(errorText(error));
        } finally { setBusy(false); }
    };

    const createDiadoc = async () => {
        if (!selected) return;
        setBusy(true);
        try {
            const { data: readiness } = await getDiadocShipmentCorrectionReadiness(selected.id);
            if (!readiness.ready_formalized) {
                message.error(readiness.missing_required_fields.join('; '));
                return;
            }
            const { data } = await createDiadocOutboundDocumentFromShipmentCorrection(
                selected.id, { send_mode: 'draft' }
            );
            await refresh(shipment.id);
            setSelected((current) => ({ ...current, diadoc_outgoing_document_id: data.id }));
            message.success('Черновик УКД создан в Диадоке. Подпишите его в разделе «Диадок».');
        } catch (error) { message.error(errorText(error)); }
        finally { setBusy(false); }
    };

    const print = async (formalized = false) => {
        if (!selected) return;
        try {
            await printUrl(
                getShipmentCorrectionPrintUrl(selected.id, formalized),
                `УКД ${selected.doc_number}`
            );
        } catch (error) { message.error(errorText(error)); }
    };

    const editable = Boolean(shipment && selected?.status !== 'posted');
    const drafts = corrections.filter((row) => row.status !== 'posted');
    const oneCErrors = corrections.filter((row) => row.one_c_status === 'error');
    const shownCorrections = view === 'draft' ? drafts
        : view === 'error' ? oneCErrors : corrections;
    const lineValues = (row) => {
        const saved = selected?.status === 'posted'
            ? selected.items.find((item) => item.shipment_item_id === row.id) : null;
        const current = currentValues[row.id] || {};
        const desired = values[row.id] || current;
        return {
            quantityBefore: Number(saved?.quantity_before ?? current.quantity ?? 0),
            priceBefore: Number(saved?.price_before ?? current.price ?? 0),
            quantityAfter: Number(desired.quantity ?? 0),
            priceAfter: Number(desired.price ?? 0),
        };
    };
    const totals = (shipment?.items || []).reduce((sum, row) => {
        const line = lineValues(row);
        return {
            before: sum.before + line.quantityBefore * line.priceBefore,
            after: sum.after + line.quantityAfter * line.priceAfter,
        };
    }, { before: 0, after: 0 });
    const difference = totals.after - totals.before;
    const setField = (name) => (event) => setForm((old) => ({
        ...old, [name]: event.target.value,
    }));
    const setDate = (name) => (value) => setForm((old) => ({
        ...old, [name]: value?.format('YYYY-MM-DD') || '',
    }));
    const setLine = (id, patch) => setValues((old) => ({
        ...old, [id]: { ...(old[id] || currentValues[id]), ...patch },
    }));

    return <div className="ukd">
        <div className="ukd-hero">
            <div className="ukd-hero__text">
                <Title level={3}>Корректировки реализаций — УКД</Title>
                <Text type="secondary">Изменение количества или цены по проведённой реализации с НДС 22%</Text>
                <details className="ukd-help">
                    <summary>Как это работает</summary>
                    <p>Исходный документ не меняется. Уменьшенное количество вернётся на склад,
                        увеличенное спишется — и у нас, и в 1С. Отдельный возврат от клиента на этот же
                        товар оформлять не нужно.</p>
                    <p>Основание изменения обязательно. После проведения корректировка уходит в 1С и
                        получает оттуда номер (обычно меньше минуты). Формализованный УКД создаётся
                        в Диадоке отдельно.</p>
                </details>
            </div>
            <div className="ukd-hero__stats">
                <div className="ukd-stat"><strong>{corrections.length}</strong><span>всего</span></div>
                <div className="ukd-stat"><strong>{drafts.length}</strong><span>черновиков</span></div>
                <div className="ukd-stat"><strong>{oneCErrors.length}</strong><span>ошибок 1С</span></div>
            </div>
        </div>

        <Card title={shipment ? `Документы по реализации #${shipment.doc_number || shipment.id}` : 'Документы'}
            extra={<Space wrap>
                <Segmented size="small" value={view} onChange={setView} options={[
                    { value: 'all', label: 'Все' },
                    { value: 'draft', label: 'Черновики' },
                    { value: 'error', label: 'Ошибки 1С' },
                ]} />
                <Button type="primary" ghost onClick={startNew}>Новая корректировка</Button>
            </Space>}>
            <Table rowKey="id" size="small" dataSource={shownCorrections} scroll={{ x: 'max-content' }}
                pagination={{ pageSize: 10, hideOnSinglePage: true }}
                locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Корректировок пока нет. Выберите реализацию ниже." /> }}
                columns={[
                    { title: 'УКД', dataIndex: 'doc_number', render: (value, row) => value || `#${row.id}` },
                    { title: 'Реализация', dataIndex: 'shipment_number', render: (value, row) => <Link to={`/warehouse/shipments/${row.shipment_id}`}>#{value || row.shipment_id}</Link> },
                    { title: 'Дата', dataIndex: 'doc_date', render: (value) => dayjs(value).format('DD.MM.YYYY') },
                    { title: 'Причина', dataIndex: 'reason', ellipsis: true },
                    { title: 'Статус', dataIndex: 'status', render: (value) => <Tag color={value === 'posted' ? 'green' : 'orange'}>{value === 'posted' ? 'Проведена' : 'Черновик'}</Tag> },
                    { title: '1С', render: (_, row) => <OneCCorrectionState row={row} /> },
                    { title: 'Диадок', dataIndex: 'diadoc_outgoing_document_id', render: (value) => value ? <Link to="/documents/diadoc">УКД #{value}</Link> : '—' },
                    { title: '', render: (_, row) => <Button size="small" onClick={() => openCorrection(row).catch((error) => message.error(errorText(error)))}>Открыть</Button> },
                ]} />
        </Card>

        <Card title={selected ? `Корректировка #${selected.id}` : 'Новая корректировка'}
            extra={shipment && <Link to={`/warehouse/shipments/${shipment.id}`}>Открыть реализацию</Link>}>
            <div className="ukd-fields">
                <Field label="Проведённая реализация" wide>
                    <Select showSearch filterOption={false} onSearch={(value) => searchShipments(value).catch(() => {})}
                        options={shipmentOptions} value={shipment?.id}
                        disabled={Boolean(selected)} placeholder="Введите номер реализации"
                        onChange={(id) => loadShipment(id).catch((error) => message.error(errorText(error)))} />
                </Field>
                {shipment && <>
                    <Field label="Номер УКД">
                        <Input placeholder="присвоит 1С" title="Оставьте пустым — номер присвоит 1С после проведения" value={form.doc_number} disabled={!editable} onChange={setField('doc_number')} />
                    </Field>
                    <Field label="Дата УКД">
                        <DatePicker format="DD.MM.YYYY" value={dayjs(form.doc_date)} disabled={!editable} onChange={setDate('doc_date')} />
                    </Field>
                    <Field label="Вид документа">
                        <Select value={form.document_function} disabled={!editable}
                            options={[{ value: 'ДИС', label: 'ДИС — изменение' }, { value: 'КСЧФ', label: 'КСЧФ — корректировочный счёт-фактура' }, { value: 'КСЧФДИС', label: 'КСЧФДИС — с КСФ' }]}
                            onChange={(value) => setForm((old) => ({ ...old, document_function: value }))} />
                    </Field>
                    <Field label="Документ-основание">
                        <Input placeholder="например, соглашение" value={form.basis_description} disabled={!editable} onChange={setField('basis_description')} />
                    </Field>
                    <Field label="№ основания">
                        <Input value={form.basis_number} disabled={!editable} onChange={setField('basis_number')} />
                    </Field>
                    <Field label="Дата основания">
                        <DatePicker format="DD.MM.YYYY" value={form.basis_date ? dayjs(form.basis_date) : null} disabled={!editable} onChange={setDate('basis_date')} />
                    </Field>
                    <Field label="Причина изменения" wide>
                        <Input value={form.reason} disabled={!editable} onChange={setField('reason')} />
                    </Field>
                </>}
            </div>
            {!shipment && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Выберите реализацию, чтобы изменить количество или цену" />}
            {shipment && <>
                <Table rowKey="id" size="small" pagination={false} dataSource={shipment.items || []}
                    scroll={{ x: 'max-content' }}
                    rowClassName={(row) => {
                        const line = lineValues(row);
                        return line.quantityBefore !== line.quantityAfter || line.priceBefore !== line.priceAfter
                            ? 'ukd-changed' : '';
                    }}
                    columns={[
                        { title: 'Артикул', render: (_, row) => row.customer_oem || row.oem_number || '—' },
                        { title: 'Бренд / товар', render: (_, row) => `${row.customer_brand || row.brand_name || ''} ${row.customer_name || row.name || ''}` },
                        { title: 'Кол-во до', align: 'right', render: (_, row) => lineValues(row).quantityBefore },
                        { title: 'Кол-во после', render: (_, row) => <InputNumber min={0} disabled={!editable}
                            value={(values[row.id] || currentValues[row.id])?.quantity}
                            onChange={(quantity) => setLine(row.id, { quantity })} /> },
                        { title: 'Цена до, с НДС', align: 'right', render: (_, row) => money(lineValues(row).priceBefore) },
                        { title: 'Цена после, с НДС', render: (_, row) => <InputNumber min={0} precision={2} disabled={!editable}
                            value={(values[row.id] || currentValues[row.id])?.price}
                            onChange={(price) => setLine(row.id, { price })} /> },
                        { title: 'Разница', align: 'right', render: (_, row) => {
                            const line = lineValues(row);
                            const delta = line.quantityAfter * line.priceAfter - line.quantityBefore * line.priceBefore;
                            return delta ? `${delta > 0 ? '+' : ''}${money(delta)}` : '—';
                        } },
                    ]} />
                <div className="ukd-footer">
                    <div className="ukd-total">
                        Было {money(totals.before)} → станет {money(totals.after)} ₽
                        {difference !== 0 && <strong className={difference < 0 ? 'is-down' : 'is-up'}>
                            {' '}({difference > 0 ? '+' : ''}{money(difference)} ₽)
                        </strong>}
                    </div>
                    <Space wrap>
                        {selected && <Button onClick={() => print(false)}>Предпросмотр УКД</Button>}
                        {selected?.status === 'posted' && !selected.diadoc_outgoing_document_id &&
                            <Button loading={busy} onClick={createDiadoc}>Создать УКД в Диадоке</Button>}
                        {selected?.diadoc_outgoing_document_id &&
                            <Button onClick={() => print(true)}>Печатная форма Диадока (PDF)</Button>}
                        {editable && <>
                            <Button loading={busy} onClick={() => save(false)}>Сохранить черновик</Button>
                            <Button type="primary" loading={busy} onClick={() => save(true)}>Провести</Button>
                        </>}
                    </Space>
                </div>
            </>}
        </Card>
    </div>;
}
