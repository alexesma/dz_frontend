import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Progress, Space, Statistic, Table, Typography, message } from 'antd';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import TrendChart from './TrendChart';
import {
    createMonitorSnapshot,
    getMonitorHealth,
    getMonitorSnapshots,
    getMonitorSummary,
} from '../api/settings';

const { Title, Text } = Typography;

const formatBytes = (value) => {
    if (value === null || value === undefined) return '—';
    if (value === 0) return '0 B';
    const sign = value < 0 ? '-' : '';
    const absValue = Math.abs(value);
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const idx = Math.min(
        Math.floor(Math.log(absValue) / Math.log(1024)),
        units.length - 1
    );
    const scaled = absValue / 1024 ** idx;
    const formatted = scaled.toFixed(
        scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2
    );
    return `${sign}${formatted} ${units[idx]}`;
};

const formatNumber = (value) => {
    if (value === null || value === undefined) return '—';
    return Number(value).toLocaleString('ru-RU');
};

const JOB_NAMES = {
    watchlist_site_check: 'Проверка отслеживаемых позиций на сайте',
    watchlist_notify: 'Уведомления по отслеживаемым позициям',
    pricelist_stale_notify: 'Уведомления об устаревших прайсах',
    pricelist_stale_cleanup: 'Очистка старых уведомлений о прайсах',
    cleanup_old_pricelists: 'Удаление старых прайсов',
    metrics_snapshot: 'Снимок показателей системы',
    customer_orders_check: 'Проверка заказов клиентов',
    supplier_responses_check: 'Ответы поставщиков',
    supplier_orders_send: 'Отправка заказов поставщикам',
    diadoc_inbound_sync: 'Диадок: входящие документы',
    diadoc_outbound_status: 'Диадок: статусы исходящих',
    dragonzap_production_waves: 'Волны производства DragonZap',
};

const formatDate = (value) => (value ? dayjs(value).format('DD.MM.YYYY HH:mm') : '—');

const formatGrowth = (value) => {
    if (value === null || value === undefined) return '—';
    return `${value > 0 ? '+' : ''}${formatBytes(Math.round(value))}`;
};

const usedPercent = (free, total) => (total ? Math.round((1 - free / total) * 100) : 0);

const AdminMonitoringPage = () => {
    const [summary, setSummary] = useState(null);
    const [snapshots, setSnapshots] = useState([]);
    const [health, setHealth] = useState(null);
    const [loading, setLoading] = useState(false);
    const [snapLoading, setSnapLoading] = useState(false);

    const refresh = async ({ withSnapshot } = { withSnapshot: true }) => {
        setLoading(true);
        try {
            if (withSnapshot) {
                try {
                    await createMonitorSnapshot();
                } catch (error) {
                    console.error('Snapshot save failed:', error);
                    message.error('Не удалось сохранить снимок');
                }
            }
            const [summaryResp, snapshotsResp, healthResp] = await Promise.all([
                getMonitorSummary(),
                getMonitorSnapshots({ limit: 200 }),
                getMonitorHealth(),
            ]);
            setSummary(summaryResp.data);
            setHealth(healthResp.data);
            setSnapshots(snapshotsResp.data || []);
        } catch (error) {
            console.error('Monitoring load failed:', error);
            message.error('Не удалось загрузить мониторинг');
        } finally {
            setLoading(false);
        }
    };

    const handleManualSnapshot = async () => {
        setSnapLoading(true);
        try {
            await createMonitorSnapshot();
            const snapshotsResp = await getMonitorSnapshots({ limit: 200 });
            setSnapshots(snapshotsResp.data || []);
            message.success('Снимок сохранён');
        } catch (error) {
            console.error('Snapshot save failed:', error);
            message.error('Не удалось сохранить снимок');
        } finally {
            setSnapLoading(false);
        }
    };

    useEffect(() => {
        refresh({ withSnapshot: true });
    }, []);

    const sortedSnapshots = useMemo(() => {
        return [...(snapshots || [])].sort(
            (a, b) => new Date(a.created_at) - new Date(b.created_at)
        );
    }, [snapshots]);

    const system = summary?.system || {};
    const db = summary?.db || {};
    const capacity = health?.capacity || {};
    const problems = health?.problems || [];
    const growthDays = health?.tables_growth_days;
    const schedulerRuns = summary?.app?.scheduler_last_runs || [];
    const diskPercent = usedPercent(system.disk_free_bytes, system.disk_total_bytes);
    const memoryPercent = usedPercent(system.mem_available_bytes, system.mem_total_bytes);

    return (
        <div className="page-shell">
            <div className="page-toolbar">
                <div className="page-toolbar-main">
                    <div>
                        <Title level={3} style={{ margin: 0 }}>Мониторинг системы</Title>
                        <Text type="secondary">
                            Последняя проверка прайсов: {formatDate(summary?.app?.last_price_check_at)}
                        </Text>
                    </div>
                </div>
                <div className="page-toolbar-side">
                    <Button onClick={() => refresh({ withSnapshot: false })} loading={loading}>
                        Обновить данные
                    </Button>
                    <Button type="primary" onClick={handleManualSnapshot} loading={snapLoading}>
                        Сохранить снимок
                    </Button>
                </div>
            </div>

            <Card title={`Проблемы${problems.length ? `: ${problems.length}` : ''}`} loading={!health}>
                {problems.length ? (
                    <Space direction="vertical" style={{ width: '100%' }}>
                        {problems.map((problem) => (
                            <Alert
                                key={problem.title}
                                showIcon
                                type={problem.level === 'critical' ? 'error' : 'warning'}
                                message={problem.title}
                                description={problem.detail}
                                action={problem.link ? <Link to={problem.link}>Открыть</Link> : null}
                            />
                        ))}
                    </Space>
                ) : (
                    <Alert type="success" showIcon message="Проблем не найдено" />
                )}
            </Card>

            <div className="responsive-form-grid-4">
                <Card>
                    <Statistic title="Свободно на диске" value={formatBytes(system.disk_free_bytes)} />
                    <Progress percent={diskPercent} status={diskPercent > 80 ? 'exception' : 'normal'} />
                    <Text type="secondary">
                        Занято {formatBytes(system.disk_used_bytes)} из {formatBytes(system.disk_total_bytes)}
                    </Text>
                </Card>
                <Card>
                    <Statistic
                        title="Хватит места примерно на"
                        value={capacity.disk_days_left != null ? `${capacity.disk_days_left} дн.` : '—'}
                    />
                    <Text type="secondary">
                        По росту за 30 дней: {formatGrowth(capacity.rate_per_day)} в сутки
                    </Text>
                </Card>
                <Card>
                    <Statistic title="Размер базы" value={formatBytes(db.size_bytes)} />
                    <Text type="secondary">
                        Рост в сутки: {formatGrowth(capacity.db_growth_per_day)} · в месяц:{' '}
                        {formatGrowth(capacity.db_growth_per_day != null ? capacity.db_growth_per_day * 30 : null)}
                        <br />
                        Подключений: {formatNumber(db.connections)} из {formatNumber(db.max_connections)}
                    </Text>
                </Card>
                <Card>
                    <Statistic title="Свободно памяти" value={formatBytes(system.mem_available_bytes)} />
                    <Progress percent={memoryPercent} status={memoryPercent > 90 ? 'exception' : 'normal'} />
                    <Text type="secondary">
                        Нагрузка CPU: {system.cpu_load_1?.toFixed(2) ?? '—'} · сервер приложения работает{' '}
                        {system.uptime_seconds != null ? `${(system.uptime_seconds / 3600).toFixed(1)} ч` : '—'}
                    </Text>
                </Card>
            </div>

            <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
                <Card title="Размер базы данных">
                    <TrendChart data={sortedSnapshots} valueKey="db_size_bytes" color="#722ed1" />
                </Card>
                <Card title="Свободное место на диске">
                    <TrendChart data={sortedSnapshots} valueKey="disk_free_bytes" color="#52c41a" />
                </Card>
                <Card title="Свободная память">
                    <TrendChart data={sortedSnapshots} valueKey="mem_available_bytes" color="#fa8c16" />
                </Card>
            </div>

            <Card title="Ошибки фоновых задач за сутки">
                <Table
                    size="small"
                    rowKey={(row) => `${row.job}-${row.error}`}
                    dataSource={health?.errors || []}
                    pagination={{ pageSize: 10, hideOnSinglePage: true }}
                    locale={{ emptyText: 'Ошибок нет' }}
                    scroll={{ x: 'max-content' }}
                    columns={[
                        { title: 'Задача', dataIndex: 'job' },
                        { title: 'Что случилось', dataIndex: 'error', width: 520 },
                        { title: 'Раз', dataIndex: 'count' },
                        { title: 'Последний', dataIndex: 'last_at', render: formatDate },
                    ]}
                />
            </Card>

            <div className="responsive-form-grid-2">
                <Card title="Самые большие таблицы">
                    <Table
                        size="small"
                        rowKey="table"
                        pagination={false}
                        dataSource={health?.tables || []}
                        scroll={{ x: 'max-content' }}
                        columns={[
                            { title: 'Таблица', dataIndex: 'table' },
                            { title: 'Размер', dataIndex: 'size_bytes', render: formatBytes },
                            {
                                title: growthDays ? `Прирост за ${growthDays} дн.` : 'Прирост (копится)',
                                dataIndex: 'growth_bytes',
                                render: formatGrowth,
                            },
                            { title: 'Строк', dataIndex: 'live_rows', render: formatNumber },
                            { title: 'Удалённых', dataIndex: 'dead_rows', render: formatNumber },
                        ]}
                    />
                </Card>
                <Card title="Задачи по расписанию">
                    <Table
                        size="small"
                        rowKey="key"
                        pagination={false}
                        dataSource={schedulerRuns}
                        scroll={{ x: 'max-content' }}
                        columns={[
                            { title: 'Задача', dataIndex: 'key', render: (key) => JOB_NAMES[key] || key },
                            { title: 'Последний запуск', dataIndex: 'last_run_at', render: formatDate },
                            {
                                title: 'Включена',
                                dataIndex: 'enabled',
                                render: (value) => (value ? 'Да' : 'Нет'),
                            },
                        ]}
                    />
                </Card>
            </div>
        </div>
    );
};

export default AdminMonitoringPage;
