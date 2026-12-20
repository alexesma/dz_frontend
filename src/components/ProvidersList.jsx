import React, { useCallback, useEffect, useState } from 'react';
import { Table, Input, Button, message, Spin, Tag, Space, Card, Popconfirm, Select, Checkbox } from 'antd';
import { SearchOutlined, ReloadOutlined, EditOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import api from "../api.js";
import { formatMoscow } from '../utils/time';
import { useNavigate } from 'react-router-dom';

const { Search } = Input;

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const PRICE_STATUSES = {
    fresh: { label: 'Свежий', color: 'green' },
    stale: { label: 'Устарел', color: 'orange' },
    review: { label: 'Ждёт проверки', color: 'blue' },
    error: { label: 'Ошибка загрузки', color: 'red' },
    empty: { label: 'Нет прайса', color: 'red' },
};
const PRICE_SOURCES = { mail: 'почта', link: 'ссылка', manual: 'вручную' };
const WEEK_DAYS = { mon: 'Пн', tue: 'Вт', wed: 'Ср', thu: 'Чт', fri: 'Пт', sat: 'Сб', sun: 'Вс' };

const describeAge = (days) => (days <= 0 ? 'сегодня' : `${days} дн. назад`);

const describePricelist = (cfg) => {
    const parts = [];
    if (cfg.last_date) {
        const date = cfg.last_date.split('-').reverse().join('.');
        parts.push(`${date} (${describeAge(cfg.days_ago)})`);
    }
    if (cfg.positions != null) {
        const change = cfg.positions_change
            ? ` (${cfg.positions_change > 0 ? '+' : ''}${cfg.positions_change.toLocaleString('ru-RU')})`
            : '';
        parts.push(`${cfg.positions.toLocaleString('ru-RU')} поз.${change}`);
    }
    if (cfg.source) parts.push(PRICE_SOURCES[cfg.source]);
    if (cfg.min_delivery_day != null || cfg.max_delivery_day != null) {
        const days = [...new Set([cfg.min_delivery_day, cfg.max_delivery_day])]
            .filter((value) => value != null)
            .join('–');
        parts.push(`поставка ${days} дн.`);
    }
    return parts.join(' · ');
};

const DEFAULT_FILTERS = {
    problemOnly: false,
    hasActivePricelists: 'all',
    hasPricelistConfig: 'all',
    isVirtual: 'all',
};
const DEFAULT_SORT = { sortBy: 'price_activity', sortDir: 'asc' };

const ProvidersList = () => {
    const [providers, setProviders] = useState([]);
    const [loading, setLoading] = useState(false);
    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [sortState, setSortState] = useState(DEFAULT_SORT);
    const [pagination, setPagination] = useState({
        current: DEFAULT_PAGE,
        pageSize: DEFAULT_PAGE_SIZE,
        total: 0,
        showSizeChanger: true,
        showQuickJumper: true,
        pageSizeOptions: ['10', '20', '50', '100'],
        showTotal: (total, range) => `${range[0]}-${range[1]} из ${total} поставщиков`,
    });
    const [searchText, setSearchText] = useState('');
    const navigate = useNavigate();

    const fetchProviders = useCallback(async (
        page,
        pageSize,
        search,
        filtersState,
        sortStateValue
    ) => {
        const effectivePage = page ?? DEFAULT_PAGE;
        const effectivePageSize = pageSize ?? DEFAULT_PAGE_SIZE;
        const effectiveSearch = search ?? '';
        const effectiveFilters = filtersState || DEFAULT_FILTERS;
        const effectiveSort = sortStateValue || DEFAULT_SORT;
        setLoading(true);
        try {
            const params = {
                page: effectivePage,
                page_size: effectivePageSize,
            };

            if (effectiveSearch) {
                params.search = effectiveSearch;
            }
            if (effectiveFilters.hasActivePricelists !== 'all') {
                params.has_active_pricelists =
                    effectiveFilters.hasActivePricelists === 'yes';
            }
            if (effectiveFilters.hasPricelistConfig !== 'all') {
                params.has_pricelist_config =
                    effectiveFilters.hasPricelistConfig === 'yes';
            }
            if (effectiveFilters.problemOnly) {
                params.problem_only = true;
            }
            if (effectiveFilters.isVirtual !== 'all') {
                params.is_virtual = effectiveFilters.isVirtual === 'yes';
            }
            if (effectiveSort.sortBy) {
                params.sort_by = effectiveSort.sortBy;
                params.sort_dir = effectiveSort.sortDir;
            }

            const response = await api.get('/providers/', { params });

            setProviders(response.data.items);
            setPagination(prev => ({
                ...prev,
                current: response.data.page,
                pageSize: response.data.page_size,
                total: response.data.total,
            }));
        } catch (error) {
            message.error('Ошибка загрузки поставщиков.');
            console.error('Fetch providers error:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchProviders(
            DEFAULT_PAGE,
            DEFAULT_PAGE_SIZE,
            '',
            DEFAULT_FILTERS,
            DEFAULT_SORT
        );
    }, [fetchProviders]);

    const handleSearch = (value) => {
        setSearchText(value);
        setPagination(prev => ({ ...prev, current: 1 }));
        fetchProviders(1, pagination.pageSize, value, filters, sortState);
    };

    const handleTableChange = (paginationConfig, tableFilters, sorter) => {
        setPagination(paginationConfig);
        const sortBy = sorter?.field || sortState.sortBy;
        const sortDir = sorter?.order === 'descend' ? 'desc' : 'asc';
        const nextSort = {
            sortBy,
            sortDir,
        };
        setSortState(nextSort);
        fetchProviders(
            paginationConfig.current,
            paginationConfig.pageSize,
            searchText,
            filters,
            nextSort
        );
    };

    const handleRefresh = () => {
        fetchProviders(
            pagination.current,
            pagination.pageSize,
            searchText,
            filters,
            sortState
        );
    };

    const handleFilterChange = (key, value) => {
        const nextFilters = { ...filters, [key]: value };
        setFilters(nextFilters);
        setPagination(prev => ({ ...prev, current: 1 }));
        fetchProviders(1, pagination.pageSize, searchText, nextFilters, sortState);
    };

    const handleSortChange = (value) => {
        const [sortBy, sortDir] = value.split(':');
        const nextSort = { sortBy, sortDir };
        setSortState(nextSort);
        setPagination(prev => ({ ...prev, current: 1 }));
        fetchProviders(1, pagination.pageSize, searchText, filters, nextSort);
    };

    const handleEdit = (id) => {
        navigate(`/providers/${id}/edit`);
    };

    const handleDelete = (providerId) => {
        // Логика удаления поставщика
        message.info(`Удаление поставщика ID: ${providerId}`);
    };

    const handleAddProvider = () => {
        navigate('/providers/create');
    };

    const columns = [
        {
            title: 'ID',
            dataIndex: 'id',
            key: 'id',
            width: 56,
            sorter: true,
            sortOrder: sortState.sortBy === 'id' ? (sortState.sortDir === 'asc' ? 'ascend' : 'descend') : null,
        },
        {
            title: 'Название',
            dataIndex: 'name',
            key: 'name',
            width: 180,
            sorter: true,
            sortOrder: sortState.sortBy === 'name' ? (sortState.sortDir === 'asc' ? 'ascend' : 'descend') : null,
            render: (text, record) => (
                <div className="directory-cell">
                    <div className="directory-cell__title" title={text}>
                        {text}
                    </div>
                    {record.abbr && (
                        <Tag color="blue">{record.abbr}</Tag>
                    )}
                </div>
            ),
        },
        {
            title: 'Входящий email',
            dataIndex: 'email_incoming_price',
            key: 'email_incoming_price',
            width: 176,
            ellipsis: true,
            render: (email) => (
                <span title={email || ''}>
                    {email || <span style={{ color: '#ccc' }}>—</span>}
                </span>
            ),
        },
        {
            title: 'Контакт',
            dataIndex: 'email_contact',
            key: 'email_contact',
            width: 170,
            ellipsis: true,
            render: (email) => (
                <span title={email || ''}>
                    {email || <span style={{ color: '#ccc' }}>—</span>}
                </span>
            ),
        },
        {
            title: 'Последний UID',
            key: 'last_email_uid',
            width: 152,
            render: (text, record) => {
                if (!record.last_email_uid) {
                    return <span style={{ color: '#ccc' }}>—</span>;
                }
                const uidText = String(record.last_email_uid.uid || '');
                const compactUid = uidText.length > 12 ? `${uidText.slice(0, 12)}...` : uidText;
                return (
                    <div className="directory-cell">
                        <div
                            className="directory-cell__mono"
                            title={`UID: ${uidText}`}
                        >
                            UID: {compactUid}
                        </div>
                        {record.last_email_uid.updated_at && (
                            <div className="directory-cell__meta">
                                {formatMoscow(record.last_email_uid.updated_at)}
                            </div>
                        )}
                    </div>
                );
            },
        },
        {
            title: 'Прайс-листы',
            key: 'pricelist_config',
            width: 440,
            render: (_, record) => {
                const configs = record.pricelist_configs || [];
                if (!configs.length) return <Tag color="red">Не настроен</Tag>;

                return (
                    <Space direction="vertical" size={8} className="directory-cell">
                        {configs.map((cfg) => (
                            <div key={cfg.id}>
                                <Space size={4} wrap>
                                    <Link to={`/provider-configs/${cfg.id}`}>
                                        {cfg.name_price || `Конфиг #${cfg.id}`}
                                    </Link>
                                    <Tag color={cfg.is_active ? 'green' : 'default'}>
                                        {cfg.is_active ? 'Активна' : 'Неактивна'}
                                    </Tag>
                                    {cfg.is_active && PRICE_STATUSES[cfg.status] && (
                                        <Tag color={PRICE_STATUSES[cfg.status].color}>
                                            {PRICE_STATUSES[cfg.status].label}
                                        </Tag>
                                    )}
                                </Space>
                                <div className="directory-cell__meta">{describePricelist(cfg)}</div>
                            </div>
                        ))}
                    </Space>
                );
            },
        },
        {
            title: 'Отправка заказа',
            key: 'order_schedule',
            width: 150,
            render: (_, record) => {
                if (!record.order_schedule_enabled || !record.order_schedule_times?.length) {
                    return <span className="directory-cell__meta">по общему расписанию</span>;
                }
                const days = (record.order_schedule_days || []).map((day) => WEEK_DAYS[day] || day);
                return (
                    <div className="directory-cell">
                        <span>{record.order_schedule_times.join(', ')}</span>
                        <span className="directory-cell__meta">{days.join(', ') || 'ежедневно'}</span>
                    </div>
                );
            },
        },
        {
            title: 'Действия',
            key: 'actions',
            width: 92,
            render: (text, record) => (
                <Space size="small" wrap className="table-actions">
                    <Button
                        type="primary"
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => handleEdit(record.id)}
                    />
                    <Popconfirm
                        title="Удалить поставщика?"
                        description="Это действие необратимо"
                        onConfirm={() => handleDelete(record.id)}
                        okText="Да"
                        cancelText="Нет"
                    >
                        <Button
                            type="primary"
                            danger
                            size="small"
                            icon={<DeleteOutlined />}
                        />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    return (
        <div className="page-shell">
        <Card title="Список поставщиков">
            <div style={{ marginBottom: 16 }}>
                <div className="page-toolbar">
                    <div className="page-toolbar-main">
                        <Search
                            placeholder="Поиск по названию поставщика"
                            allowClear
                            enterButton={<SearchOutlined />}
                            size="middle"
                            onSearch={handleSearch}
                            value={searchText}
                            onChange={(e) => setSearchText(e.target.value)}
                        />
                        <Button
                            icon={<ReloadOutlined />}
                            onClick={handleRefresh}
                            loading={loading}
                        >
                            Обновить
                        </Button>
                        <Select
                            value={filters.hasActivePricelists}
                            onChange={(value) =>
                                handleFilterChange('hasActivePricelists', value)
                            }
                            style={{ width: 220 }}
                            options={[
                                { value: 'all', label: 'Все прайсы' },
                                { value: 'yes', label: 'Есть активные прайсы' },
                                { value: 'no', label: 'Нет активных прайсов' },
                            ]}
                        />
                        <Select
                            value={filters.hasPricelistConfig}
                            onChange={(value) =>
                                handleFilterChange('hasPricelistConfig', value)
                            }
                            style={{ width: 210 }}
                            options={[
                                { value: 'all', label: 'Все конфиги' },
                                { value: 'yes', label: 'Есть конфиг' },
                                { value: 'no', label: 'Без конфига' },
                            ]}
                        />
                        <Checkbox
                            checked={filters.problemOnly}
                            onChange={(event) =>
                                handleFilterChange('problemOnly', event.target.checked)
                            }
                        >
                            Только проблемные
                        </Checkbox>
                        <Select
                            value={filters.isVirtual}
                            onChange={(value) =>
                                handleFilterChange('isVirtual', value)
                            }
                            style={{ width: 190 }}
                            options={[
                                { value: 'all', label: 'Все поставщики' },
                                { value: 'yes', label: 'Виртуальные' },
                                { value: 'no', label: 'Обычные' },
                            ]}
                        />
                        <Select
                            value={`${sortState.sortBy}:${sortState.sortDir}`}
                            onChange={handleSortChange}
                            style={{ width: 220 }}
                            options={[
                                {
                                    value: 'price_activity:asc',
                                    label: 'Сначала с прайсами',
                                },
                                { value: 'name:asc', label: 'По названию А–Я' },
                                { value: 'name:desc', label: 'По названию Я–А' },
                                { value: 'id:desc', label: 'Сначала новые' },
                                { value: 'id:asc', label: 'Сначала старые' },
                            ]}
                        />
                    </div>
                    <div className="page-toolbar-side">
                    <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={handleAddProvider}
                        size="middle"
                    >
                        Добавить поставщика
                    </Button>
                    </div>
                </div>
            </div>

            <Spin spinning={loading}>
                <Table
                    className="directory-table"
                    rowKey="id"
                    columns={columns}
                    dataSource={providers}
                    pagination={pagination}
                    onChange={handleTableChange}
                    scroll={{ x: 1300 }}
                    size="small"
                    tableLayout="fixed"
                />
            </Spin>
        </Card>
        </div>
    );
};

export default ProvidersList;
