/**
 * Создание карточки номенклатуры из предложения сайта dragonzap.
 *
 * Из ответа сайта берём всё, что там есть: бренд, артикул, название, вес,
 * сертификат ЕАС. Менеджер правит данные, отмечает кроссы из списка (можно
 * принять все, снять все или выбрать вручную) и сохраняет.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
    Alert, Button, Checkbox, Form, Input, InputNumber, Modal, Select, Space, Table, Tag, Typography, message,
} from 'antd';
import { addAutopartCross, createAutopartCatalog } from '../api/autoparts';
import { lookupBrands } from '../api/brands';
import { describeApiError } from '../utils/apiError';

const { Text } = Typography;

const cleanOem = (value) => String(value || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

const offerBrand = (offer) => String(offer?.make_name || offer?.brand_name || offer?.brand || '').trim();
const offerOem = (offer) => String(offer?.oem || offer?.oem_number || offer?.article || '').trim();

const toDate = (value) => {
    const text = String(value || '').trim();
    return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : undefined;
};

// Всё, что можно взять из предложений сайта по позиции.
const buildDraftFromSiteRow = (row) => {
    const offers = Array.isArray(row?.grouped_offers) && row.grouped_offers.length ? row.grouped_offers : [row];
    const pick = (getter) => {
        for (const offer of offers) {
            const value = getter(offer);
            if (value !== undefined && value !== null && value !== '') return value;
        }
        return undefined;
    };
    const certificate = pick((o) => (o?.sys_info?.certificate?.number || o?.sys_info?.certificate?.url ? o.sys_info.certificate : undefined));
    const weight = Number(pick((o) => (Number(o?.weight) > 0 ? o.weight : undefined)));
    const suppliers = [...new Set(offers.map((o) => String(o?.price_name || '').trim()).filter(Boolean))];
    return {
        brandName: offerBrand(row),
        oem_number: cleanOem(offerOem(row)),
        name: String(pick((o) => o?.detail_name || o?.name) || '').trim(),
        weight: Number.isFinite(weight) && weight > 0 ? weight : undefined,
        certification_required: certificate?.not_required ? false : undefined,
        eac_cert_number: certificate?.number || undefined,
        eac_cert_url: certificate?.url || undefined,
        eac_cert_valid_until: toDate(certificate?.expires_at),
        comment: `Создано из предложений сайта dragonzap${suppliers.length ? ` (${suppliers.slice(0, 3).join(', ')})` : ''}`,
    };
};

const AutopartCreateFromSite = ({ open, row, candidates, onClose, onCreated }) => {
    const [form] = Form.useForm();
    const [brandOptions, setBrandOptions] = useState([]);
    const [selected, setSelected] = useState([]);
    const [filter, setFilter] = useState('');
    const [saving, setSaving] = useState(false);
    const draft = useMemo(() => (row ? buildDraftFromSiteRow(row) : null), [row]);

    const loadBrands = async (q) => {
        try {
            const res = await lookupBrands(q || '', 30);
            const list = Array.isArray(res.data) ? res.data : (res.data?.items || []);
            setBrandOptions(list.map((b) => ({ value: b.id, label: b.name })));
        } catch { /* ignore */ }
    };

    useEffect(() => {
        if (!open || !draft) return;
        form.resetFields();
        form.setFieldsValue({ ...draft, brand_id: row?.presence_brand_id || undefined });
        loadBrands(draft.brandName);
        setSelected(candidates.filter((c) => c.preselected && c.brand_id).map((c) => c.key));
        setFilter('');
    }, [open, draft]); // eslint-disable-line react-hooks/exhaustive-deps

    const visible = candidates.filter((c) => {
        const q = filter.trim().toUpperCase();
        return !q || `${c.brand_name} ${c.oem_number} ${c.name || ''}`.toUpperCase().includes(q);
    });
    const selectable = candidates.filter((c) => c.brand_id);

    const submit = async () => {
        let values;
        try { values = await form.validateFields(); } catch { return; }
        setSaving(true);
        let created;
        try {
            const { brandName, ...rest } = values; // eslint-disable-line no-unused-vars
            created = (await createAutopartCatalog({ ...rest, oem_number: cleanOem(values.oem_number) })).data;
        } catch (error) {
            message.error(describeApiError(error, 'Не удалось создать позицию'));
            setSaving(false);
            return;
        }
        const failed = [];
        for (const candidate of candidates.filter((c) => selected.includes(c.key))) {
            try {
                await addAutopartCross(created.id, {
                    cross_brand_id: candidate.brand_id,
                    cross_oem_number: candidate.oem_number,
                    comment: 'Из предложений сайта',
                });
            } catch (error) {
                if (error?.response?.status !== 409) failed.push(`${candidate.brand_name} ${candidate.oem_number}`);
            }
        }
        setSaving(false);
        if (failed.length) {
            message.warning(`Позиция создана, но не добавлены кроссы: ${failed.join(', ')}`);
        } else {
            message.success(`Позиция создана${selected.length ? `, кроссов добавлено: ${selected.length}` : ''}`);
        }
        onCreated?.(created, values);
    };

    const columns = [
        {
            title: '',
            width: 40,
            render: (_, c) => (
                <Checkbox
                    disabled={!c.brand_id}
                    checked={selected.includes(c.key)}
                    onChange={(e) => setSelected((prev) => (e.target.checked ? [...prev, c.key] : prev.filter((k) => k !== c.key)))}
                />
            ),
        },
        { title: 'Бренд', dataIndex: 'brand_name', width: 130, render: (v, c) => (c.brand_id ? v : <Text type="secondary">{v} (нет в справочнике)</Text>) },
        { title: 'Артикул', dataIndex: 'oem_number', width: 140, render: (v) => <Text strong>{v}</Text> },
        { title: 'Название', dataIndex: 'name', ellipsis: true },
        { title: 'Откуда', dataIndex: 'origin', width: 120, render: (v, c) => (c.preselected ? <Tag color="green">кросс сайта</Tag> : <Tag>{v}</Tag>) },
    ];

    return (
        <Modal
            open={open}
            title="Добавить позицию в номенклатуру"
            width={820}
            okText="Создать позицию"
            cancelText="Отмена"
            confirmLoading={saving}
            onOk={submit}
            onCancel={onClose}
            destroyOnClose
        >
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 12 }}
                message="Поля заполнены по ответу сайта dragonzap. Проверьте и поправьте при необходимости."
            />
            <Form form={form} layout="vertical">
                <Space align="start" wrap style={{ width: '100%' }}>
                    <Form.Item name="brand_id" label="Бренд" rules={[{ required: true, message: 'Выберите бренд из справочника' }]} style={{ width: 240 }}
                        extra={draft && !row?.presence_brand_id ? `На сайте: «${draft.brandName}». Такого бренда в справочнике нет — выберите вручную.` : null}>
                        <Select showSearch filterOption={false} options={brandOptions} onSearch={loadBrands} placeholder="Бренд" />
                    </Form.Item>
                    <Form.Item name="oem_number" label="Артикул" rules={[{ required: true, message: 'Укажите артикул' }]} style={{ width: 200 }}>
                        <Input />
                    </Form.Item>
                    <Form.Item name="name" label="Название" rules={[{ required: true, message: 'Укажите название' }]} style={{ width: 300 }}>
                        <Input />
                    </Form.Item>
                </Space>
                <Space align="start" wrap style={{ width: '100%' }}>
                    <Form.Item name="weight" label="Вес (кг)" style={{ width: 110 }}>
                        <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
                    </Form.Item>
                    <Form.Item name="eac_cert_number" label="Сертификат ЕАС" style={{ width: 250 }}>
                        <Input />
                    </Form.Item>
                    <Form.Item name="eac_cert_url" label="Ссылка на сертификат" style={{ width: 250 }}>
                        <Input />
                    </Form.Item>
                    <Form.Item name="eac_cert_valid_until" label="Действует до" style={{ width: 140 }}>
                        <Input type="date" />
                    </Form.Item>
                </Space>
                <Form.Item name="comment" label="Комментарий">
                    <Input />
                </Form.Item>
                <Form.Item name="certification_required" hidden><Input /></Form.Item>
            </Form>

            <div style={{ marginTop: 4 }}>
                <Space wrap style={{ marginBottom: 8 }}>
                    <Text strong>Кроссы ({selected.length} из {selectable.length})</Text>
                    <Button size="small" onClick={() => setSelected(selectable.map((c) => c.key))}>Принять все</Button>
                    <Button size="small" onClick={() => setSelected([])}>Отменить все</Button>
                    <Input.Search allowClear size="small" placeholder="Фильтр" style={{ width: 180 }} onChange={(e) => setFilter(e.target.value)} />
                </Space>
                {candidates.length ? (
                    <Table size="small" rowKey="key" pagination={false} scroll={{ y: 260 }} columns={columns} dataSource={visible} />
                ) : (
                    <Text type="secondary">В ответе сайта кроссов для этой позиции нет.</Text>
                )}
            </div>
        </Modal>
    );
};

export default AutopartCreateFromSite;
