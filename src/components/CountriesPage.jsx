/**
 * Справочник стран (ОКСМ): цифровой код → название. Из него подставляется
 * название страны по коду в документах поступления и УПД.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Button, Card, Checkbox, Form, Input, Modal, Popconfirm, Space, Table, Tag, Typography, message,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import {
    createCountry, deleteCountry, getAllCountries, updateCountry,
} from '../api/countries';
import { describeApiError } from '../utils/apiError';

const { Title, Text } = Typography;

const CountriesPage = () => {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState(null); // null | {} | страна
    const [saving, setSaving] = useState(false);
    const [form] = Form.useForm();

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await getAllCountries();
            setRows(data || []);
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось загрузить справочник стран'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return rows;
        return rows.filter((r) => `${r.code} ${r.alpha2 || ''} ${r.name}`.toLowerCase().includes(q));
    }, [rows, search]);

    const openEditor = (row) => {
        setEditing(row || {});
        form.resetFields();
        form.setFieldsValue(row || { is_active: true });
    };

    const submit = async () => {
        setSaving(true);
        try {
            const values = await form.validateFields();
            if (editing?.id) await updateCountry(editing.id, values);
            else await createCountry(values);
            message.success('Сохранено');
            setEditing(null);
            await load();
        } catch (err) {
            if (err?.errorFields) return;
            message.error(describeApiError(err, 'Не удалось сохранить страну'));
        } finally {
            setSaving(false);
        }
    };

    const remove = async (row) => {
        try {
            await deleteCountry(row.id);
            message.success('Удалено');
            await load();
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось удалить страну'));
        }
    };

    const columns = [
        { title: 'Код ОКСМ', dataIndex: 'code', key: 'code', width: 110 },
        { title: 'Альфа-2', dataIndex: 'alpha2', key: 'alpha2', width: 90, render: (v) => v || '—' },
        {
            title: 'Название', dataIndex: 'name', key: 'name',
            render: (v, row) => (
                <Space>
                    <Text>{v}</Text>
                    {!row.is_active && <Tag>Скрыта</Tag>}
                </Space>
            ),
        },
        {
            title: '', key: 'actions', width: 90,
            render: (_, row) => (
                <Space size={0}>
                    <Button size="small" type="text" icon={<EditOutlined />} onClick={() => openEditor(row)} />
                    <Popconfirm title="Удалить страну из справочника?" okText="Да" cancelText="Нет" onConfirm={() => remove(row)}>
                        <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    return (
        <div className="page-shell">
            <Card>
                <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 12 }} wrap>
                    <Title level={3} style={{ margin: 0 }}>Справочник стран</Title>
                    <Space>
                        <Input.Search
                            allowClear
                            placeholder="Код или название"
                            style={{ width: 260 }}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                        <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
                            Добавить страну
                        </Button>
                    </Space>
                </Space>
                <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
                    По коду страны (156, 392…) система подставляет название в документах поступления и УПД.
                    Скрытая страна не предлагается в выборе и не подставляется.
                </Text>
                <Table
                    size="small"
                    rowKey="id"
                    loading={loading}
                    dataSource={filtered}
                    columns={columns}
                    pagination={{ pageSize: 50, showSizeChanger: false }}
                />
            </Card>
            <Modal
                open={editing !== null}
                title={editing?.id ? 'Страна' : 'Новая страна'}
                okText="Сохранить"
                cancelText="Отмена"
                confirmLoading={saving}
                onOk={submit}
                onCancel={() => setEditing(null)}
                destroyOnClose
                forceRender
            >
                <Form form={form} layout="vertical">
                    <Form.Item
                        name="code"
                        label="Код ОКСМ (три цифры)"
                        rules={[{ required: true, pattern: /^\d{3}$/, message: 'Три цифры, например 156' }]}
                    >
                        <Input maxLength={3} />
                    </Form.Item>
                    <Form.Item name="alpha2" label="Альфа-2 (необязательно)">
                        <Input maxLength={2} />
                    </Form.Item>
                    <Form.Item name="name" label="Название" rules={[{ required: true, message: 'Укажите название' }]}>
                        <Input maxLength={255} />
                    </Form.Item>
                    <Form.Item name="is_active" valuePropName="checked">
                        <Checkbox>Показывать и подставлять</Checkbox>
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
};

export default CountriesPage;
