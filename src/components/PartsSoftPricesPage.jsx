/**
 * Соответствие прайсов Parts-Soft нашим поставщикам. В строках заказов
 * Parts-Soft указан только номер прайса, поставщика определяем по этой
 * таблице; выбор сразу проставляется уже загруженным строкам.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
    Button, Card, Select, Space, Table, Typography, message,
} from 'antd';
import { SyncOutlined } from '@ant-design/icons';
import api from '../api';
import { getAllProviders } from '../api/providers';
import { describeApiError } from '../utils/apiError';

const { Title, Text } = Typography;

const PartsSoftPricesPage = () => {
    const [rows, setRows] = useState([]);
    const [providers, setProviders] = useState([]);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [autofilling, setAutofilling] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await api.get('/integrations/partssoft/prices');
            setRows(data || []);
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось загрузить прайсы Parts-Soft'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
        getAllProviders({ sort_by: 'name', sort_dir: 'asc' })
            .then((items) => setProviders(items || []))
            .catch(() => message.error('Не удалось загрузить поставщиков'));
    }, [load]);

    const assign = async (row, providerId) => {
        try {
            const { data } = await api.put(`/integrations/partssoft/prices/${row.price_id}`, {
                provider_id: providerId || null,
            });
            message.success(
                data.items_updated
                    ? `Сохранено, поставщик проставлен в ${data.items_updated} строках`
                    : 'Сохранено',
            );
            await load();
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось сохранить'));
        }
    };

    const refresh = async () => {
        setRefreshing(true);
        try {
            const { data } = await api.post('/integrations/partssoft/orders/refresh');
            message.success(`Обновлено строк: ${data?.counts?.items_updated ?? 0}`);
            await load();
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось обновить заказы'));
        } finally {
            setRefreshing(false);
        }
    };

    const autofill = async () => {
        setAutofilling(true);
        try {
            const { data } = await api.post('/integrations/partssoft/prices/autofill');
            const assigned = data?.counts?.assigned ?? 0;
            const unresolved = data?.counts?.unresolved ?? 0;
            message.success(
                `Сопоставлено прайсов: ${assigned}, без пары: ${unresolved}; строк заказов обновлено: ${data?.items_updated ?? 0}`,
            );
            await load();
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось сопоставить прайсы'));
        } finally {
            setAutofilling(false);
        }
    };

    const columns = [
        { title: 'Прайс Parts-Soft', dataIndex: 'price_id', width: 140, render: (v) => `№ ${v}` },
        { title: 'Название', dataIndex: 'price_name', render: (v) => v || <Text type="secondary">—</Text> },
        { title: 'Строк заказов', dataIndex: 'items_count', width: 130, align: 'right' },
        {
            title: 'Наш поставщик',
            dataIndex: 'provider_id',
            width: 360,
            render: (value, row) => (
                <Select
                    showSearch
                    allowClear
                    placeholder="Выберите поставщика"
                    optionFilterProp="label"
                    style={{ width: '100%' }}
                    value={value || undefined}
                    options={providers.map((p) => ({ value: p.id, label: p.name }))}
                    onChange={(val) => assign(row, val)}
                />
            ),
        },
    ];

    return (
        <Card>
            <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 12 }}>
                <Title level={4} style={{ margin: 0 }}>Прайсы Parts-Soft и поставщики</Title>
                <Space>
                    <Button loading={autofilling} onClick={autofill}>
                        Подобрать поставщиков автоматически
                    </Button>
                    <Button icon={<SyncOutlined />} loading={refreshing} onClick={refresh}>
                        Обновить заказы из Parts-Soft
                    </Button>
                </Space>
            </Space>
            <Text type="secondary">
                Прайсы подбираются автоматически по поставщику Parts-Soft; то, что не нашлось, выберите вручную,
                и поставщик проставится в строках заказов клиентов.
            </Text>
            <Table
                style={{ marginTop: 12 }}
                rowKey="price_id"
                size="small"
                loading={loading}
                columns={columns}
                dataSource={rows}
                pagination={false}
            />
        </Card>
    );
};

export default PartsSoftPricesPage;
