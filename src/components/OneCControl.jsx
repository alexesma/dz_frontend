import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert, Button, Card, Col, Collapse, Input, Modal, Popconfirm, Row, Segmented,
    Select, Space, Statistic, Table, Tag, Typography, message,
} from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import {
    excludeOneCEnterpriseEvent,
    getOneCControl,
    restoreOneCEnterpriseEvent,
    retryOneCEnterpriseErrors,
    retryOneCEnterpriseEvent,
    sendOneCEnterpriseDataEvent,
} from '../api/oneC';
import { describeApiError } from '../utils/apiError';
import OneCExchangeTroubleshooter from './OneCExchangeTroubleshooter';
import OpenInOneC from './OpenInOneC';

const { Text, Paragraph } = Typography;

const TYPES = {
    supplier_receipt: ['Приход', (id) => `/documents/incoming?openId=${id}`],
    shipment: ['Реализация', (id) => `/warehouse/shipments/${id}`],
    customer_order: ['Заказ клиента', (id) => `/customer-orders/${id}`],
    supplier_order: ['Заказ поставщику', (id) => `/customer-orders/suppliers/${id}`],
    customer_return: ['Возврат от клиента', (id) => `/warehouse/returns/customer/${id}`],
    supplier_return: ['Возврат поставщику', (id) => `/warehouse/returns/supplier/${id}`],
    stock_document: ['Складской документ', (id) => `/warehouse/stock-documents/${id}`],
};

const when = (value) => (value ? dayjs(value).format('DD.MM.YYYY HH:mm') : '—');

function DocumentLink({ row }) {
    const [label, path] = TYPES[row.entity_type] || [row.entity_type];
    const text = `${label} № ${row.document_number || row.ed_unf_number || row.entity_id}`;
    return path ? <Link to={path(row.entity_id)}>{text}</Link> : <Text>{text}</Text>;
}

function Party({ row }) {
    if (!row.party_id) return <Text type="secondary">—</Text>;
    const base = row.party_role === 'customer' ? 'customers' : 'providers';
    return <Link to={`/${base}/${row.party_id}/edit`}>{row.party_name || `№${row.party_id}`}</Link>;
}

export default function OneCControl() {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(null);
    const [view, setView] = useState('problems');
    const [category, setCategory] = useState(undefined);
    const [details, setDetails] = useState(null);
    const [excluding, setExcluding] = useState(null);
    const [reason, setReason] = useState('');

    const load = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            const response = await getOneCControl();
            setData(response.data);
            setError('');
        } catch (err) {
            setError(describeApiError(err, 'Не удалось получить состояние обмена'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
        const timer = setInterval(() => void load(true), 30000);
        return () => clearInterval(timer);
    }, [load]);

    const act = async (key, request, done, fallback) => {
        setBusy(key);
        try {
            const response = await request();
            message.success(done(response.data));
            setDetails(null);
            setExcluding(null);
            setReason('');
        } catch (err) {
            message.error(describeApiError(err, fallback));
        } finally {
            setBusy(null);
            await load(true);
        }
    };

    const retry = (id) => act(id, () => retryOneCEnterpriseEvent(id),
        () => 'Проверка пройдена. Документ отправится сам в течение минуты.', 'Пока не получилось');
    const resend = (id) => act(id, () => sendOneCEnterpriseDataEvent(id),
        () => 'Документ отправлен повторно', 'Не удалось отправить');

    const problems = data?.problems || [];
    const counts = data?.counts || {};
    const health = data?.health;
    const categories = [...new Map(problems.map((row) => [row.category, row.title]))]
        .map(([value, label]) => ({
            value,
            label: `${label} · ${problems.filter((row) => row.category === value).length}`,
        }));
    const shown = category && categories.some((item) => item.value === category)
        ? problems.filter((row) => row.category === category) : problems;

    const offline = health?.odata_bridge?.enabled && !health.odata_bridge.online;
    let state = { type: 'success', message: 'Обмен работает, исправлять нечего' };
    if (data && !data.enabled) {
        state = { type: 'error', message: 'Обмен с 1С выключен' };
    } else if (health?.stalled || offline) {
        state = {
            type: 'error',
            message: 'Обмен с 1С стоит',
            description: [
                ...(health.reasons || []),
                offline && 'Нет связи с 1С. Проверьте, что 1С запущена и доступна, или сообщите администратору.',
            ].filter(Boolean).join('. '),
        };
    } else if (counts.problems) {
        state = {
            type: 'warning',
            message: `Обмен работает. Документов, которые нужно исправить: ${counts.problems}`,
        };
    }

    const documentColumns = [
        {
            title: 'Документ',
            key: 'document',
            width: 250,
            render: (_, row) => (
                <Space direction="vertical" size={0}>
                    <DocumentLink row={row} />
                    <Text type="secondary">от {when(row.created_at)}</Text>
                </Space>
            ),
        },
        { title: 'Контрагент', key: 'party', width: 220, render: (_, row) => <Party row={row} /> },
    ];

    const problemColumns = [
        ...documentColumns,
        {
            title: 'Что случилось и что сделать',
            key: 'problem',
            render: (_, row) => (
                <Space direction="vertical" size={2} style={{ width: '100%' }}>
                    <Tag color={['posting', 'unconfirmed'].includes(row.category) ? 'red' : 'orange'}>
                        {row.title}
                    </Tag>
                    <Text>{row.advice}</Text>
                    {row.auto_retry && (
                        <Text type="secondary">Проведение повторяется автоматически каждые несколько минут.</Text>
                    )}
                    {row.ed_last_error && (
                        <Paragraph type="secondary" style={{ margin: 0 }}
                            ellipsis={{ rows: 1, expandable: true, symbol: 'показать всё' }}>
                            Сообщение: {row.ed_last_error}
                        </Paragraph>
                    )}
                </Space>
            ),
        },
        {
            title: 'Действия',
            key: 'actions',
            width: 210,
            render: (_, row) => (
                <Space direction="vertical" size={4}>
                    {row.actions.includes('retry') && (
                        <Button type="primary" size="small" loading={busy === row.id}
                            onClick={() => retry(row.id)}>Исправил — повторить</Button>
                    )}
                    {row.actions.includes('resend') && (
                        <Popconfirm title="Отправить этот документ в 1С ещё раз?"
                            okText="Отправить" cancelText="Отмена" onConfirm={() => resend(row.id)}>
                            <Button type="primary" size="small" loading={busy === row.id}>
                                Отправить ещё раз
                            </Button>
                        </Popconfirm>
                    )}
                    {row.ed_unf_number && (
                        <OpenInOneC size="small" type={row.entity_type} id={row.entity_id} />
                    )}
                    <Button size="small" onClick={() => setDetails(row)}>Подробнее</Button>
                    {row.actions.includes('exclude') && (
                        <Button size="small" type="link" style={{ padding: 0 }}
                            onClick={() => { setExcluding(row); setReason(''); }}>
                            Убрать из списка
                        </Button>
                    )}
                </Space>
            ),
        },
    ];

    const waitingColumns = [
        ...documentColumns,
        {
            title: 'Состояние',
            key: 'state',
            render: (_, row) => (row.ed_sent_at
                ? `Передан ${when(row.ed_sent_at)}, ждём проведения`
                : 'В очереди на отправку'),
        },
    ];

    const excludedColumns = [
        ...documentColumns,
        { title: 'Почему убран', dataIndex: 'ed_exclusion_reason', key: 'reason' },
        {
            title: '',
            key: 'restore',
            width: 140,
            render: (_, row) => (
                <Popconfirm title="Вернуть документ в обмен?" okText="Вернуть" cancelText="Отмена"
                    onConfirm={() => act(row.id, () => restoreOneCEnterpriseEvent(row.id),
                        () => 'Документ возвращён в обмен', 'Не удалось вернуть')}>
                    <Button size="small" loading={busy === row.id}>Вернуть</Button>
                </Popconfirm>
            ),
        },
    ];

    return (
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            {error && <Alert showIcon type="error" message={error} />}
            {data && <Alert showIcon type={state.type} message={state.message}
                description={state.description} />}
            <Row gutter={[12, 12]}>
                <Col xs={24} sm={8}>
                    <Card size="small">
                        <Statistic title="Нужно исправить" value={counts.problems ?? '—'}
                            valueStyle={counts.problems ? { color: '#cf1322' } : undefined} />
                    </Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card size="small">
                        <Statistic title="Сейчас в пути" value={counts.waiting ?? '—'} />
                    </Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card size="small">
                        <Statistic title="Проведено в 1С сегодня" value={counts.done_today ?? '—'}
                            valueStyle={{ color: '#389e0d' }} />
                    </Card>
                </Col>
            </Row>
            <Card size="small">
                <Space wrap style={{ marginBottom: 12, width: '100%' }}>
                    <Segmented value={view} onChange={setView} options={[
                        { value: 'problems', label: `Нужно исправить (${counts.problems ?? 0})` },
                        { value: 'waiting', label: `В пути (${counts.waiting ?? 0})` },
                        { value: 'excluded', label: `Убранные (${counts.excluded ?? 0})` },
                    ]} />
                    {view === 'problems' && categories.length > 1 && (
                        <Select allowClear placeholder="Все причины" style={{ width: 300 }}
                            value={category} onChange={setCategory} options={categories} />
                    )}
                    {view === 'problems' && problems.some((row) => row.actions.includes('retry')) && (
                        <Button loading={busy === 'all'} onClick={() => act('all', retryOneCEnterpriseErrors,
                            (result) => `Проверено ${result.checked || 0}: исправлено ${result.requeued || 0}, ещё с ошибкой ${result.still_blocked || 0}`,
                            'Не удалось проверить')}>
                            Проверить все неотправленные
                        </Button>
                    )}
                    <Button icon={<ReloadOutlined />} loading={loading} onClick={() => load()}>
                        Обновить
                    </Button>
                </Space>
                <Table rowKey="id" size="small" loading={loading && !data}
                    scroll={{ x: 900 }}
                    columns={{ problems: problemColumns, waiting: waitingColumns, excluded: excludedColumns }[view]}
                    dataSource={view === 'problems' ? shown : data?.[view] || []}
                    pagination={{ pageSize: 20, hideOnSinglePage: true }}
                    locale={{ emptyText: view === 'problems' ? 'Всё проведено, исправлять нечего' : 'Пусто' }} />
            </Card>
            <Collapse size="small" items={[{
                key: 'help',
                label: 'Как исправлять ошибки',
                children: (
                    <ol style={{ margin: 0, paddingLeft: 20 }}>
                        <li>Прочитайте, что случилось, в строке документа.</li>
                        <li>Откройте документ или контрагента по ссылке и исправьте.</li>
                        <li>Нажмите «Исправил — повторить» или «Отправить ещё раз». Через минуту строка исчезнет, если всё в порядке.</li>
                        <li>Если документ не должен попадать в 1С (например, уже заведён там вручную), нажмите «Убрать из списка» и напишите причину. Вернуть можно во вкладке «Убранные».</li>
                    </ol>
                ),
            }]} />
            <OneCExchangeTroubleshooter row={details} onClose={() => setDetails(null)}
                onRetry={retry} onResend={resend} busy={busy !== null && busy === details?.id} />
            <Modal open={Boolean(excluding)} title="Не передавать этот документ в 1С?"
                okText="Убрать из списка" cancelText="Отмена"
                confirmLoading={busy === excluding?.id}
                okButtonProps={{ disabled: reason.trim().length < 3 }}
                onCancel={() => setExcluding(null)}
                onOk={() => act(excluding.id,
                    () => excludeOneCEnterpriseEvent(excluding.id, reason.trim()),
                    () => 'Документ убран из обмена', 'Не удалось убрать')}>
                <Paragraph>Документ останется в программе, но в 1С не пойдёт.</Paragraph>
                <Input.TextArea rows={3} maxLength={1000} value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Причина, например: уже заведён в 1С вручную" />
            </Modal>
        </Space>
    );
}
