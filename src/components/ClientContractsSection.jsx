/**
 * Договоры контрагента (поставщика или покупателя): номер, дата, НДС, срок.
 * Основной договор помечен и дублируется в реквизитах для обмена с 1С:УНФ.
 * Договор указывается в документах поступления (в Диадок это обязательный
 * реквизит).
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
    Button, Checkbox, DatePicker, Form, Input, InputNumber, Modal, Popconfirm,
    Select, Space, Table, Tag, Tooltip, Typography, message,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import {
    createClientContract, deleteClientContract, getClientContracts, updateClientContract,
} from '../api/clientContracts';
import { describeApiError } from '../utils/apiError';
import { VAT_OPTIONS, formatVatRate } from '../utils/vat';

const { Text } = Typography;

const ClientContractsSection = ({ clientId, role, onMainLoaded }) => {
    const [contracts, setContracts] = useState([]);
    const [loading, setLoading] = useState(false);
    const [editing, setEditing] = useState(null); // null | {} (новый) | договор
    const [saving, setSaving] = useState(false);
    const [form] = Form.useForm();

    const load = useCallback(async () => {
        if (!clientId) return;
        setLoading(true);
        try {
            const { data } = await getClientContracts({ client_id: clientId });
            setContracts(data || []);
            const main = (data || []).find((c) => c.is_main);
            if (main) onMainLoaded?.(main);
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось загрузить договоры'));
        } finally {
            setLoading(false);
        }
    }, [clientId, onMainLoaded]);

    useEffect(() => { load(); }, [load]);

    const openEditor = (contract) => {
        setEditing(contract || {});
        form.resetFields();
        form.setFieldsValue(contract ? {
            number: contract.number,
            contract_date: contract.contract_date ? dayjs(contract.contract_date) : null,
            name: contract.name,
            vat_rate: contract.vat_rate != null ? Number(contract.vat_rate) : null,
            prices_include_vat: contract.prices_include_vat,
            valid_until: contract.valid_until ? dayjs(contract.valid_until) : null,
            is_main: contract.is_main,
            is_active: contract.is_active,
            one_c_guid: contract.one_c_guid,
            comment: contract.comment,
        } : { prices_include_vat: true, is_active: true, vat_rate: 22 });
    };

    const submit = async () => {
        setSaving(true);
        try {
            const values = await form.validateFields();
            const payload = {
                ...values,
                contract_date: values.contract_date ? values.contract_date.format('YYYY-MM-DD') : null,
                valid_until: values.valid_until ? values.valid_until.format('YYYY-MM-DD') : null,
                vat_rate: values.vat_rate ?? null,
                name: values.name || null,
                one_c_guid: values.one_c_guid || null,
                comment: values.comment || null,
                is_main: !!values.is_main,
            };
            if (editing?.id) {
                await updateClientContract(editing.id, payload);
            } else {
                await createClientContract({ ...payload, client_id: clientId, role });
            }
            message.success('Договор сохранён');
            setEditing(null);
            await load();
        } catch (err) {
            if (err?.errorFields) return;
            message.error(describeApiError(err, 'Не удалось сохранить договор'));
        } finally {
            setSaving(false);
        }
    };

    const remove = async (contract) => {
        try {
            await deleteClientContract(contract.id);
            message.success('Договор удалён');
            await load();
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось удалить договор'));
        }
    };

    const columns = [
        {
            title: 'Договор', key: 'label',
            render: (_, row) => (
                <Space direction="vertical" size={0}>
                    <Space size={4}>
                        <Text strong>{row.label}</Text>
                        {row.is_main && <Tag color="blue" style={{ margin: 0 }}>Основной</Tag>}
                        {!row.is_active && <Tag style={{ margin: 0 }}>Не действует</Tag>}
                    </Space>
                    {row.name && <Text type="secondary" style={{ fontSize: 12 }}>{row.name}</Text>}
                </Space>
            ),
        },
        {
            title: 'НДС', key: 'vat', width: 120,
            render: (_, row) => (
                <span>
                    {formatVatRate(row.vat_rate)}
                    {row.vat_rate != null && Number(row.vat_rate) > 0 && (
                        <Text type="secondary" style={{ fontSize: 11 }}>
                            {row.prices_include_vat ? ' (в цене)' : ' (сверху)'}
                        </Text>
                    )}
                </span>
            ),
        },
        {
            title: 'Действует до', dataIndex: 'valid_until', key: 'valid_until', width: 120,
            render: (v) => (v ? dayjs(v).format('DD.MM.YYYY') : '—'),
        },
        {
            title: '', key: 'actions', width: 90,
            render: (_, row) => (
                <Space size={0}>
                    <Tooltip title="Редактировать">
                        <Button size="small" type="text" icon={<EditOutlined />} onClick={() => openEditor(row)} />
                    </Tooltip>
                    <Popconfirm title="Удалить договор?" okText="Да" cancelText="Нет" onConfirm={() => remove(row)}>
                        <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    return (
        <div style={{ marginBottom: 16 }}>
            <Space style={{ marginBottom: 8 }}>
                <Button size="small" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
                    Добавить договор
                </Button>
            </Space>
            <Table
                size="small"
                rowKey="id"
                loading={loading}
                dataSource={contracts}
                columns={columns}
                pagination={false}
                locale={{ emptyText: 'Договоры не заведены' }}
            />
            <Modal
                open={editing !== null}
                title={editing?.id ? 'Договор' : 'Новый договор'}
                okText="Сохранить"
                cancelText="Отмена"
                confirmLoading={saving}
                onOk={submit}
                onCancel={() => setEditing(null)}
                destroyOnClose
                forceRender
            >
                <Form form={form} layout="vertical">
                    <Space align="start" size="middle" style={{ width: '100%' }}>
                        <Form.Item
                            name="number" label="Номер договора" style={{ flex: 1 }}
                            rules={[{ required: true, message: 'Укажите номер' }]}
                        >
                            <Input maxLength={100} />
                        </Form.Item>
                        <Form.Item name="contract_date" label="Дата договора">
                            <DatePicker format="DD.MM.YYYY" />
                        </Form.Item>
                    </Space>
                    <Form.Item name="name" label="Название">
                        <Input maxLength={255} placeholder="Договор поставки" />
                    </Form.Item>
                    <Space align="start" size="middle">
                        <Form.Item name="vat_rate" label="НДС по договору">
                            <Select allowClear options={VAT_OPTIONS} style={{ width: 160 }} placeholder="Не задан" />
                        </Form.Item>
                        <Form.Item name="prices_include_vat" valuePropName="checked" label=" ">
                            <Checkbox>Цены включают НДС</Checkbox>
                        </Form.Item>
                        <Form.Item name="valid_until" label="Действует до">
                            <DatePicker format="DD.MM.YYYY" />
                        </Form.Item>
                    </Space>
                    <Space size="large">
                        <Form.Item name="is_main" valuePropName="checked">
                            <Checkbox>Основной (для обмена с УНФ)</Checkbox>
                        </Form.Item>
                        <Form.Item name="is_active" valuePropName="checked">
                            <Checkbox>Действует</Checkbox>
                        </Form.Item>
                    </Space>
                    <Form.Item
                        name="one_c_guid" label="Идентификатор договора в 1С (UUID)"
                        rules={[{
                            pattern: /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
                            message: 'Введите UUID',
                        }]}
                    >
                        <Input maxLength={36} />
                    </Form.Item>
                    <Form.Item name="comment" label="Комментарий">
                        <Input.TextArea rows={2} />
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
};

export default ClientContractsSection;
