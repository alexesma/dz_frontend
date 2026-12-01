/**
 * ShipmentShortagesPage — недостача при списании остатков по реализациям из Диадока.
 *
 * Реализация из УПД списывает остатки так же, как наша. Если товара на складе не
 * хватило, списано то, что было, а остаток строки записан сюда. Когда товар
 * придёт, «Дописать списание» спишет недостающее.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Space, Table, Tag, Typography, message } from 'antd';
import { ReloadOutlined, ThunderboltOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { OpenProductButton } from './AutopartPopup';

const { Title, Text } = Typography;

const ShipmentShortagesPage = () => {
    const navigate = useNavigate();
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [retrying, setRetrying] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get('/inventory/shipments/shortages');
            setRows(res.data || []);
        } catch (err) {
            message.error(err?.response?.data?.detail || 'Не удалось загрузить недостачу');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const retry = async () => {
        setRetrying(true);
        try {
            const res = await api.post('/inventory/shipments/shortages/retry');
            const { items, written } = res.data || {};
            if (items) message.success(`Дописано списание: ${written} шт. по ${items} поз.`);
            else message.info('Товара для дописывания пока нет');
            await load();
        } catch (err) {
            message.error(err?.response?.data?.detail || 'Не удалось дописать списание');
        } finally {
            setRetrying(false);
        }
    };

    const total = rows.reduce((sum, r) => sum + r.shortage, 0);
    const columns = [
        {
            title: 'Накладная',
            width: 150,
            render: (_, r) => (
                <Button type="link" size="small" style={{ padding: 0 }} onClick={() => navigate(`/warehouse/shipments/${r.document_id}`)}>
                    {r.doc_number || `#${r.document_id}`}
                </Button>
            ),
        },
        { title: 'Дата', dataIndex: 'doc_date', width: 100, render: (v) => dayjs(v).format('DD.MM.YYYY') },
        { title: 'Клиент', dataIndex: 'customer_name', ellipsis: true },
        {
            title: 'Позиция',
            render: (_, r) => (
                <div>
                    <Text strong>{r.oem}</Text>
                    {r.brand && <Tag style={{ margin: '0 0 0 6px', fontSize: 11 }}>{r.brand}</Tag>}
                    <OpenProductButton autopartId={r.autopart_id} onSaved={load} />
                    <div style={{ fontSize: 12, color: '#8c8c8c' }}>{r.name}</div>
                </div>
            ),
        },
        { title: 'В УПД', dataIndex: 'quantity', width: 70, align: 'right' },
        { title: 'Недостача', dataIndex: 'shortage', width: 90, align: 'right', render: (v) => <Tag color="red">{v}</Tag> },
        {
            title: 'Свободно сейчас',
            dataIndex: 'free_now',
            width: 120,
            align: 'right',
            render: (v, r) => <Tag color={v >= r.shortage ? 'green' : 'default'}>{v}</Tag>,
        },
    ];

    return (
        <div style={{ padding: 24 }}>
            <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 16 }}>
                <Title level={4} style={{ margin: 0 }}>Недостача по реализациям из Диадока</Title>
                <Space>
                    <Button icon={<ReloadOutlined />} onClick={load}>Обновить</Button>
                    <Button type="primary" icon={<ThunderboltOutlined />} loading={retrying} onClick={retry}>
                        Дописать списание
                    </Button>
                </Space>
            </Space>
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="Остаток не уходит в минус"
                description="Если товара на складе меньше, чем в УПД, списывается то, что есть, а разница записывается здесь. Когда товар оприходован, нажмите «Дописать списание»."
            />
            <Card size="small" title={`Позиций: ${rows.length} · недостача: ${total} шт.`}>
                <Table size="small" rowKey="item_id" loading={loading} pagination={{ pageSize: 50 }} dataSource={rows} columns={columns} />
            </Card>
        </div>
    );
};

export default ShipmentShortagesPage;
