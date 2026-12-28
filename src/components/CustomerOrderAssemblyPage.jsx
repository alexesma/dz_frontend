import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, ConfigProvider, DatePicker, Input, InputNumber, Modal, Popover, Segmented, Select, Space, Table, Tabs, Tag, Tooltip, Typography, message } from 'antd';
import ruRU from 'antd/locale/ru_RU';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PrinterOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import './CustomerOrderAssemblyPage.css';
import DispatchBoard from './DispatchBoard';
import 'dayjs/locale/ru';
import JsBarcode from 'jsbarcode';
import { getCustomerById, getCustomersSummary } from '../api/customers';
import { getPrintJob } from '../api/printJobs';

import {
    approveExactStockSwitch,
    cancelOwnStockLabel,
    confirmOwnPick,
    createAssemblyRealization,
    getCustomerAssemblyPage,
    getOwnStockLabels,
    keepCrossSource,
    moveDispatch,
    previewAssemblyRealization,
    printOwnStockLabels,
    reportOwnStockShortage,
    reprintOwnStockLabel,
    updateCrossPicksBulk,
} from '../api/customerOrders';
import { buildLabelPrintDocument, escapeHtml } from '../utils/labelPrint';
import { buildCustomLabelDocument, usePrintForm } from '../utils/printFormTemplates';
import { usePrintDelivery } from '../utils/usePrintDelivery';

const { Text, Title } = Typography;
dayjs.locale('ru');
const money = (value) => Number(value || 0).toLocaleString('ru-RU', {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
});
const ACTION_LABELS = {
    check_source: 'Проверить источник',
    accept_receipt: 'Принять поступление',
    confirm_own_pick: 'Подтвердить сборку',
    print_own_labels: 'Этикетки нашего склада',
    print_supplier_labels: 'Этикетки поставщика',
    create_realization: 'Готово к реализации',
    await_supplier: 'Ждём поставщика',
    await_stock: 'Нет свободного остатка',
};
const PRINT_STATUS_LABELS = {
    pending: 'в очереди', claimed: 'обрабатывается',
    printed: 'передано принтеру', error: 'ошибка печати',
};
const defaultAssemblyDates = () => {
    const today = dayjs().startOf('day');
    return [today.subtract(today.day() === 1 ? 3 : 1, 'day'), today];
};
const todayMoscow = () => dayjs(new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date()));

const departureKey = row => JSON.stringify([
    row.customer_id, row.dispatch?.ready || row.received_day, row.customer_id ? null : row.id,
]);

const ASSEMBLY_FILTER_KEY = 'customer-assembly-filters';
const readAssemblyFilters = () => {
    const source = window.location.search || window.sessionStorage.getItem(ASSEMBLY_FILTER_KEY) || '';
    const params = new URLSearchParams(source);
    const fallbackDates = defaultAssemblyDates();
    const from = params.get('date_from');
    const to = params.get('date_to');
    return {
        grouped: params.get('grouped') !== '0' && !params.has('location_id') && params.get('view') !== 'dates',
        view: params.get('view') === 'dates' ? 'dates' : 'work',
        customerGroup: ['Retail', 'all'].includes(params.get('customer_group'))
            ? params.get('customer_group') : 'Wholesale',
        customerId: Number(params.get('customer_id')) || null,
        dateRange: from && to && dayjs(from).isValid() && dayjs(to).isValid()
            ? [dayjs(from), dayjs(to)] : fallbackDates,
        query: params.get('search') || '',
        locationFilter: Number(params.get('location_id')) || null,
        activeTab: params.get('tab') === 'own' ? 'own' : 'orders',
        page: Math.max(1, Number(params.get('page')) || 1),
    };
};
const openCustomerOrder = (orderId) => {
    window.open(`/customer-orders/${orderId}`, `customer-order-${orderId}`,
        'popup=yes,width=1200,height=850,scrollbars=yes,resizable=yes');
};

const labelHtml = (labels, printForm) => printForm
    ? buildCustomLabelDocument(printForm, labels, 'Этикетки отбора · наш склад')
    : buildLabelPrintDocument({
    title: 'Этикетки отбора · наш склад',
    fieldsCss: `
        .label { padding: 2mm 2.5mm; }
        .brand { font-size: 9pt; font-weight: 900; text-transform: uppercase; }
        .oem { font-size: 13pt; font-weight: 900; }
        .name { height: 7mm; font-size: 6.5pt; overflow: hidden; }
        .meta { font-size: 7pt; font-weight: 700; }
        .barcode { height: 10mm; text-align: center; }
        .barcode svg { height: 10mm; max-width: 100%; }
        .code { font: 6pt monospace; text-align: center; }
    `,
    items: labels,
    renderLabel: (label) => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        JsBarcode(svg, label.barcode, {
            format: 'CODE128', width: 1, height: 34, displayValue: false, margin: 0,
        });
        return `<div class="brand">${escapeHtml(label.brand)}</div>
            <div class="oem">${escapeHtml(label.oem)}</div>
            <div class="name">${escapeHtml(label.name)}</div>
            <div class="meta">${escapeHtml(label.customer_name)} · Заказ ${escapeHtml(label.order_number)}</div>
            <div class="meta">Место ${escapeHtml(label.location)} · ${label.quantity} шт.</div>
            <div class="barcode">${svg.outerHTML}</div>
            <div class="code">${escapeHtml(label.barcode)}</div>`;
    },
});

const CustomerOrderAssemblyPage = () => {
    const [initialFilters] = useState(readAssemblyFilters);
    const [searchParams, setSearchParams] = useSearchParams();
    const printForm = usePrintForm('own_stock');
    const { printHtml, printers } = usePrintDelivery();
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [dispatchDay, setDispatchDay] = useState(todayMoscow);
    const [grouped, setGrouped] = useState(initialFilters.grouped);
    const [departure, setDeparture] = useState(null);
    const [clock, setClock] = useState(Date.now);
    useEffect(() => {
        const timer = window.setInterval(() => setClock(Date.now()), 30000);
        return () => window.clearInterval(timer);
    }, []);
    const [total, setTotal] = useState(0);
    const loadRequestId = useRef(0);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [customerGroup, setCustomerGroup] = useState(initialFilters.customerGroup);
    const [customerId, setCustomerId] = useState(initialFilters.customerId);
    const [dateRange, setDateRange] = useState(initialFilters.dateRange);
    const [view, setView] = useState(initialFilters.view);
    const [activeTab, setActiveTab] = useState(initialFilters.activeTab);
    const [page, setPage] = useState(initialFilters.page);
    const [query, setQuery] = useState(initialFilters.query);
    const [serverQuery, setServerQuery] = useState(initialFilters.query);
    const [customerSearch, setCustomerSearch] = useState('');
    const [customerOptions, setCustomerOptions] = useState([]);
    const [selectedOrderIds, setSelectedOrderIds] = useState([]);
    const [focusedOrderId, setFocusedOrderId] = useState(null);
    const [perUnit, setPerUnit] = useState(false);
    const [selectedStockIds, setSelectedStockIds] = useState([]);
    const [locationFilter, setLocationFilter] = useState(initialFilters.locationFilter);
    const [labelModal, setLabelModal] = useState(null);
    const [shortage, setShortage] = useState(null);
    const [preview, setPreview] = useState(null);
    const [printJob, setPrintJob] = useState(null);
    const [lastPrintJobId, setLastPrintJobId] = useState(() =>
        Number(window.sessionStorage.getItem('customer-assembly-print-job')) || null);

    const load = useCallback(async () => {
        const requestId = ++loadRequestId.current;
        setLoading(true);
        setLoadError(null);
        try {
            const params = { view, page, grouped, page_size: grouped ? 10 : 50 };
            if (grouped && dispatchDay) {
                params.dispatch_day = dispatchDay.format('YYYY-MM-DD');
                params.include_unscheduled = true;
            }
            if (customerGroup !== 'all') {
                params.customer_group = customerGroup === 'Retail' ? 'retail' : 'wholesale';
            }
            if (customerId) params.customer_id = customerId;
            if (view === 'dates' && dateRange?.length === 2) {
                params.date_from = dateRange[0].format('YYYY-MM-DD');
                params.date_to = dateRange[1].format('YYYY-MM-DD');
            }
            if (serverQuery.trim()) params.search = serverQuery.trim();
            const response = await getCustomerAssemblyPage(params);
            if (requestId === loadRequestId.current) {
                const count = response.data?.total || 0;
                if (page > 1 && (page - 1) * params.page_size >= count) {
                    setPage(1);
                    return;
                }
                setOrders(response.data?.items || []);
                setTotal(response.data?.total || 0);
            }
        } catch (error) {
            if (requestId === loadRequestId.current) {
                const detail = error?.response?.data?.detail;
                setOrders([]);
                setTotal(0);
                setLoadError(typeof detail === 'string' ? detail
                    : 'Не удалось загрузить комплектацию. Попробуйте обновить список.');
            }
        } finally {
            if (requestId === loadRequestId.current) setLoading(false);
        }
    }, [customerGroup, customerId, dateRange, serverQuery, view, page, grouped, dispatchDay]);

    useEffect(() => { void load(); }, [load]);

    useEffect(() => {
        setDeparture(null);
        setSelectedOrderIds([]);
        setFocusedOrderId(null);
        setSelectedStockIds([]);
    }, [customerGroup, customerId, dateRange, serverQuery, view, page, grouped, dispatchDay]);

    useEffect(() => {
        if (query === serverQuery) return undefined;
        const timer = window.setTimeout(() => {
            setPage(1);
            setServerQuery(query);
        }, 300);
        return () => window.clearTimeout(timer);
    }, [query, serverQuery]);

    useEffect(() => {
        const params = new URLSearchParams();
        if (view === 'dates') params.set('view', 'dates');
        if (customerGroup !== 'Wholesale') params.set('customer_group', customerGroup);
        if (customerId) params.set('customer_id', customerId);
        if (dateRange?.length === 2) {
            params.set('date_from', dateRange[0].format('YYYY-MM-DD'));
            params.set('date_to', dateRange[1].format('YYYY-MM-DD'));
        }
        if (query.trim()) params.set('search', query.trim());
        if (locationFilter) params.set('location_id', locationFilter);
        params.set('grouped', grouped ? '1' : '0');
        if (activeTab !== 'orders') params.set('tab', activeTab);
        if (page > 1) params.set('page', page);
        const next = params.toString();
        window.sessionStorage.setItem(ASSEMBLY_FILTER_KEY, next);
        if (next !== searchParams.toString()) setSearchParams(params, { replace: true });
    }, [view, customerGroup, customerId, dateRange, query, locationFilter,
        activeTab, grouped, page, searchParams, setSearchParams]);

    useEffect(() => {
        let cancelled = false;
        const group = customerGroup === 'all' ? undefined
            : customerGroup === 'Retail' ? 'retail' : 'wholesale';
        const timer = window.setTimeout(() => getCustomersSummary({
            page: 1, page_size: 50, customer_group: group,
            ...(customerSearch.trim() ? { search: customerSearch.trim() } : {}),
        }).then(({ data }) => {
            if (!cancelled) {
                const rows = data?.items || [];
                setCustomerOptions((previous) => {
                    const selected = previous.find((row) => row.value === customerId);
                    return [
                        ...(selected && !rows.some((row) => row.id === selected.value)
                            ? [selected] : []),
                        ...rows.map((row) => ({ value: row.id, label: row.name })),
                    ];
                });
            }
        }).catch(() => {}), 250);
        return () => { cancelled = true; window.clearTimeout(timer); };
    }, [customerGroup, customerSearch, customerId]);

    useEffect(() => {
        if (!customerId || customerOptions.some((row) => row.value === customerId)) return;
        let cancelled = false;
        getCustomerById(customerId).then(({ data }) => {
            if (!cancelled) setCustomerOptions((rows) => [
                { value: data.id, label: data.name }, ...rows,
            ]);
        }).catch(() => {});
        return () => { cancelled = true; };
    }, [customerId, customerOptions]);

    useEffect(() => {
        if (!lastPrintJobId) return undefined;
        let cancelled = false;
        const refresh = () => getPrintJob(lastPrintJobId).then(({ data }) => {
            if (!cancelled) setPrintJob(data);
        }).catch(() => {});
        void refresh();
        if (['printed', 'error'].includes(printJob?.status)) {
            return () => { cancelled = true; };
        }
        const timer = window.setInterval(refresh, 5000);
        return () => { cancelled = true; window.clearInterval(timer); };
    }, [lastPrintJobId, printJob?.status]);

    const customers = useMemo(() => [...customerOptions]
        .sort((a, b) => a.label.localeCompare(b.label, 'ru')), [customerOptions]);

    const visibleOrders = grouped ? orders.filter(o => departureKey(o) === departure) : orders;
    const selectedVisible = visibleOrders.filter(o => selectedOrderIds.includes(o.id));

    const focused = visibleOrders.find((order) => order.id === focusedOrderId)
        || visibleOrders.find((order) => selectedOrderIds.includes(order.id))
        || null;
    const detailOrders = selectedVisible.length
        ? selectedVisible
        : focused ? [focused] : [];
    const detailRows = detailOrders.flatMap((order) => order.items.map((item) => ({
        ...item, key: `${order.id}-${item.id}`, order_number: order.number,
    })));
    const selectedCustomer = orders.find((order) => order.id === selectedOrderIds[0])?.customer_id;

    const ownRows = visibleOrders.flatMap((order) => order.items.flatMap((item) =>
        (item.stock_items || []).map((stock) => ({
            ...stock, key: stock.id, orderId: order.id, orderNumber: order.number,
            customerId: order.customer_id, customerName: order.customer_name,
            customerLabelName: order.customer_label_name || order.customer_name,
            brand: item.brand, oem: item.oem, name: item.name,
        }))));
    const locations = [...new Map(ownRows.flatMap((row) => [
        ...(row.location_choices || []), ...(row.printed_locations || []),
    ]).map((location) => [location.id, {
        value: location.id, label: location.name,
    }])).values()].sort((a, b) => a.label.localeCompare(b.label, 'ru'));
    const visibleOwnRows = ownRows.filter((row) =>
        !locationFilter || [...(row.location_choices || []), ...(row.printed_locations || [])]
            .some((location) => location.id === locationFilter));

    const pendingFor = row => (row.pending_labels || []).filter(label =>
        !locationFilter || label.location_id === locationFilter);
    const selectedPending = visibleOwnRows.filter(row => selectedStockIds.includes(row.id))
        .flatMap(pendingFor);
    const confirmPick = async labels => {
        if (!labels.length || busy) return;
        setBusy(true);
        try {
            const { data } = await confirmOwnPick(labels.map(label => label.id));
            if (data.quantity) message.success(`Сборка подтверждена: ${data.quantity} шт.`);
            else message.info('Эти этикетки уже подтверждены');
            if (data.response_errors?.length) {
                message.warning(`Проверьте ответы клиентам по заказам ${data.response_errors.join(', ')}`);
            }
            setSelectedStockIds([]);
        } catch (error) {
            message.error(error?.response?.data?.detail || 'Не удалось подтвердить сборку');
        } finally {
            await load();
            setBusy(false);
        }
    };

    const openPreview = async () => {
        const ids = detailOrders.map(o => o.id);
        if (!ids.length) { message.warning('Выберите заказ клиента'); return; }
        setBusy(true);
        try {
            const response = await previewAssemblyRealization(ids);
            setPreview({ ...response.data, orderIds: ids });
        } catch (error) {
            message.error(error?.response?.data?.detail || 'Не удалось подготовить предпросмотр');
        } finally { setBusy(false); }
    };

    const makeDraft = async () => {
        if (!preview?.orderIds?.length) return;
        setBusy(true);
        try {
            const response = await createAssemblyRealization(preview.orderIds, preview.preview_token);
            message.success('Черновик реализации создан');
            setPreview(null);
            navigate(`/warehouse/shipments/${response.data.id}`);
        } catch (error) {
            message.error(error?.response?.data?.detail || 'Не удалось создать черновик');
        } finally { setBusy(false); }
    };

    const printLabels = async (stockIds) => {
        const ids = [...new Set(stockIds)].filter((id) =>
            ownRows.some((row) => row.id === id && row.remaining > 0));
        if (!ids.length) { message.info('Все выбранные позиции уже переданы на печать'); return; }
        const direct = (printers?.label || []).some((row) => row.is_default);
        const popup = direct ? null : window.open('', '_blank', 'width=480,height=640');
        if (!direct && !popup) { message.error('Браузер заблокировал окно печати'); return; }
        popup?.document.write('<p>Подготавливаем этикетки…</p>');
        setBusy(true);
        const labels = [];
        try {
            for (let offset = 0; offset < ids.length; offset += 200) {
                const response = await printOwnStockLabels(ids.slice(offset, offset + 200), locationFilter, perUnit);
                labels.push(...(response.data || []));
            }
            if (!labels.length) {
                popup?.close();
                message.info('Нет свободного остатка для новых этикеток');
            } else {
                const result = await printHtml(labelHtml(labels, printForm), 'Этикетки отбора · наш склад', () => {
                    popup.document.open();
                    popup.document.write(labelHtml(labels, printForm));
                    popup.document.close();
                    return true;
                });
                if (result.queued) {
                    setPrintJob(result.job);
                    setLastPrintJobId(result.job.id);
                    window.sessionStorage.setItem('customer-assembly-print-job', result.job.id);
                }
                message.success(`Создано ${labels.length} этикеток. ${result.queued
                    ? 'Проверяйте состояние задания печати ниже.'
                    : 'Проверьте печать в открытом окне.'}`);
                setSelectedStockIds([]);
                await load();
            }
        } catch (error) {
            popup?.close();
            message.error(labels.length
                ? `Создано ${labels.length} этикеток, но печать не завершена. Откройте этикетки позиции и повторите печать. ${error?.message || ''}`
                : error?.response?.data?.detail || 'Не удалось подготовить этикетки');
            await load();
        } finally { setBusy(false); }
    };

    const openLabels = async (row) => {
        try {
            const response = await getOwnStockLabels(row.id);
            setLabelModal({ row, labels: response.data || [] });
        } catch (error) {
            message.error(error?.response?.data?.detail || 'Не удалось загрузить этикетки');
        }
    };

    const reprint = async (label) => {
        const direct = (printers?.label || []).some((row) => row.is_default);
        const popup = direct ? null : window.open('', '_blank', 'width=480,height=640');
        if (!direct && !popup) { message.error('Браузер заблокировал окно печати'); return; }
        try {
            await reprintOwnStockLabel(label.id);
            const row = labelModal.row;
            const html = labelHtml([{
                ...label, brand: row.brand, oem: row.oem, name: row.name,
                customer_name: row.customerLabelName || row.customerName, order_number: row.orderNumber,
            }], printForm);
            const result = await printHtml(html, `Повторная этикетка #${label.id}`, () => {
                popup.document.write(html);
                popup.document.close();
                return true;
            });
            if (result.queued) {
                setPrintJob(result.job);
                setLastPrintJobId(result.job.id);
                window.sessionStorage.setItem('customer-assembly-print-job', result.job.id);
            }
            await openLabels(row);
        } catch (error) {
            popup?.close();
            message.error(error?.response?.data?.detail || error.message || 'Не удалось повторить печать');
        }
    };

    const cancelLabel = async (label) => {
        try {
            await cancelOwnStockLabel(label.id);
            message.success('Сборка по этикетке отменена');
            await openLabels(labelModal.row);
            await load();
        } catch (error) {
            message.error(error?.response?.data?.detail || 'Не удалось отменить сборку');
        }
    };

    const openShortage = (row) => setShortage({
        row,
        found: Math.max(0, Number(row.remaining || 0) - 1),
        locationId: (row.location_choices || [])[0]?.id || null,
        comment: '',
    });

    const submitShortage = async () => {
        if (!shortage) return;
        setBusy(true);
        try {
            const { data } = await reportOwnStockShortage(shortage.row.id, {
                found_quantity: Number(shortage.found || 0),
                pending_label_ids: shortage.row.shortageIds || [],
                storage_location_id: shortage.locationId,
                comment: shortage.comment || null,
            });
            message.success(`В отказ ${data.rejected_quantity} шт.; создана инвентаризация по месту ${data.location}`);
            if (shortage.row.shortageIds && shortage.found) {
                message.warning('Найденное осталось в резерве. Напечатайте новую этикетку.');
                await openLabels(shortage.row);
            }
            if (data.response_already_sent) {
                message.warning('Ответ клиенту уже отправлен: согласуйте отказ с клиентом');
            }
            setShortage(null);
            await load();
        } catch (error) {
            message.error(error?.response?.data?.detail || 'Не удалось оформить недостачу');
        } finally { setBusy(false); }
    };

    const acceptCross = async (item, quantity) => {
        const rows = item.cross_stock_items || [];
        if (!rows.length) return;
        setBusy(true);
        try {
            let remaining = Number(quantity);
            const updates = rows.map((row) => {
                const take = Math.min(remaining, row.quantity);
                remaining -= take;
                return { id: row.id, picked_quantity: take };
            });
            await updateCrossPicksBulk(updates);
            await load();
        } catch (error) {
            message.error(error?.response?.data?.detail || 'Не удалось изменить приёмку');
        } finally { setBusy(false); }
    };

    const acceptAllCross = async () => {
        const rows = detailRows.flatMap((item) => item.cross_stock_items || []);
        if (!rows.length) return;
        setBusy(true);
        try {
            await updateCrossPicksBulk(rows.map((row) => ({
                id: row.id, picked_quantity: row.quantity,
            })));
            await load();
            message.success('Полученные позиции отмечены');
        } catch (error) {
            message.error(error?.response?.data?.detail || 'Не удалось принять все позиции');
        } finally { setBusy(false); }
    };

    const decideSourceSwitch = async (row, useExact) => {
        setBusy(true);
        try {
            if (useExact) {
                await approveExactStockSwitch(row.id);
                message.success('Для заказа выбран поступивший товар');
            } else {
                await keepCrossSource(row.id);
                message.info('В заказе оставлен выбранный товар');
            }
            await load();
        } catch (error) {
            message.error(error?.response?.data?.detail || 'Не удалось изменить источник');
        } finally { setBusy(false); }
    };

    // Подпись «название: значение» в одну строку — так в одной ячейке
    // умещается несколько показателей и видно, что к чему относится.
    const stat = (label, value) => (
        <div>
            <Text type="secondary">{label}: </Text>{value}
        </div>
    );
    const hint = (label, text) => (
        <Tooltip title={text}><span style={{ borderBottom: '1px dotted' }}>{label}</span></Tooltip>
    );

    const orderColumns = [
        { title: 'Заказ и клиент', key: 'order', width: '23%', render: (_, row) => {
            const plan = row.dispatch;
            const minutes = plan ? (Date.parse(plan.ready) - clock) / 60000 : null;
            const move = action => Modal.confirm({
                title: action === 'next' ? 'Перенести остаток заказа на следующий день отгрузки?' : 'Вернуть дату по расписанию?',
                content: 'Созданные накладные и заказы поставщикам останутся без изменений.',
                okText: 'Подтвердить', cancelText: 'Отмена',
                onOk: async () => {
                    try {
                        await moveDispatch(row.id, plan.day, action);
                        await load();
                    } catch (error) {
                        message.error(error?.response?.data?.detail || 'Не удалось изменить дату');
                    }
                },
            });
            return <>
                <div className="assembly-metrics">
                    <a href={`/customer-orders/${row.id}`} onClick={event => {
                        event.preventDefault();
                        event.stopPropagation();
                        openCustomerOrder(row.id);
                    }}>{row.number}</a>
                    <Text type="secondary">{row.received_at ? dayjs(row.received_at).format('DD.MM.YY HH:mm') : '—'}</Text>
                </div>
                <div className="assembly-line" title={row.customer_name}><Text strong>{row.customer_name}</Text></div>
                {plan && <div className="assembly-metrics">
                    <Tag color={minutes < 0 ? 'red' : minutes <= plan.warning_minutes ? 'orange' : 'blue'}
                        title="Дата, время готовности и время машины по Москве">
                        {dayjs(plan.day).format('DD.MM')} · {plan.ready.slice(11, 16)} / {plan.pickup.slice(11, 16)}
                    </Tag>
                    <Popover title="Отгрузка (МСК)" trigger="click" content={<Space wrap>
                        <Button size="small" onClick={() => move('next')}>Перенести</Button>
                        {plan.manual && <Button size="small" onClick={() => move('reset')}>По графику</Button>}
                    </Space>}>
                        <Button type="link" size="small" className="assembly-inline-button"
                            onClick={event => event.stopPropagation()}>Дата</Button>
                    </Popover>
                </div>}
            </>;
        } },
        { title: 'Сумма', key: 'amounts', width: '15%', render: (_, row) => <>
            <Text strong>{money(row.amounts.order)}</Text>
            {stat('Наш склад', money(row.amounts.own))}
            {stat('Кросс-докинг', money(row.amounts.cross))}
        </> },
        { title: 'Состав заказа', key: 'size', width: '17%', render: (_, { counts }) => <>
            <div className="assembly-metrics">
                <span>Позиций <b>{counts.lines || 0}</b></span>
                <span>Пришло <b>{counts.received || 0}</b></span>
            </div>
            <div className="assembly-metrics">
                <span>Ждём <b>{counts.awaiting_receipt || 0}</b></span>
                <Text type={counts.rejected ? 'danger' : 'secondary'}>Отказ {counts.rejected || 0}</Text>
            </div>
        </> },
        { title: 'Комплектация, шт.', key: 'progress', width: '19%', render: (_, { counts }) => <>
            <div className="assembly-metrics">
                <span title="Этикетки поставщика">Этикетки <b>{counts.cross_labeled || 0}</b></span>
                <span title="Собрано с нашего склада">Собрано <b>{counts.own_picked || 0}</b></span>
            </div>
            <div className="assembly-metrics">
                <span>В реализациях <b>{counts.committed || 0}</b></span>
                <Tag color={counts.ready ? 'green' : 'default'}>Готово {counts.ready || 0}</Tag>
            </div>
        </> },
        { title: 'Ответ клиенту', key: 'reply', width: '13%', render: (_, row) => <>
            <Tag color={({ sent: 'green', failed: 'red', sending: 'orange', test: 'purple' })[row.reply_state]}>
                {({ sent: 'Отправлен', failed: 'Проверить почту', sending: 'Отправляется',
                    test: 'Тестовый ответ', unconfigured: 'Без настройки', waiting: row.reply_mode === 'manual' ? 'Вручную' : 'Ожидает' })[row.reply_state]}
            </Tag>
            <div>{({ received: 'После приёмки', standard: 'По подтверждению', manual: 'Ручной режим' })[row.reply_mode]}</div>
        </> },
        { title: 'Следующий шаг', key: 'actions', render: (_, { actions = [] }) => {
            if (!actions.length) return <Text type="secondary">Действий нет</Text>;
            return <div className="assembly-metrics">
                <Tag color={actions[0] === 'create_realization' ? 'green' : 'blue'}>
                    {ACTION_LABELS[actions[0]] || actions[0]}
                </Tag>
                {actions.length > 1 && <Popover title="Действия по заказу" trigger="click"
                    content={<Space direction="vertical" size={4}>
                        {actions.map(action => <Tag key={action} color={action === 'create_realization' ? 'green' : 'blue'}>
                            {ACTION_LABELS[action] || action}
                        </Tag>)}
                    </Space>}>
                    <Button type="link" size="small" className="assembly-inline-button"
                        onClick={event => event.stopPropagation()}>Ещё {actions.length - 1}</Button>
                </Popover>}
            </div>;
        } },
    ];

    const detailColumns = [
        { title: 'Позиция', key: 'item', render: (_, row) => <><Text strong>{row.brand} {row.oem}</Text><br /><Text type="secondary">{row.name}</Text>
            <div><Text type="secondary">Заказ {row.order_number}</Text></div>
            <div>{(row.supplier_names || []).length
                ? <Text>Поставщик: {row.supplier_names.join(' / ')}</Text>
                : <Text type="secondary">{row.own_ordered > 0 ? 'Наш склад' : 'Поставщик не назначен'}</Text>}
            </div>
            {row.refusals?.map((r, i) => <div key={i}><a href={`/customer-orders/suppliers/${r.order_id}`}>
                Отказ поставщика · {r.quantity} шт. · проверить №{r.order_id}</a></div>)}
            {row.replacements?.map(r => <div key={r.order_id}><a href={`/customer-orders/suppliers/${r.order_id}`}>
                Перезаказ №{r.order_id} · {r.quantity} шт.</a></div>)}
            {row.rejected > 0 && <Tag color="red">Отказ клиенту · {row.rejected}</Tag>}
            {row.actual_oem && row.actual_oem !== row.oem && <div><Text type="secondary">Подобрано: {row.actual_brand} {row.actual_oem}</Text></div>}
            {row.source_switch?.status === 'switched' && <div><Tag color="green">
                {row.source_switch.basis === 'exact' ? 'После прихода выбран исходный артикул'
                    : row.source_switch.basis === 'published_dragonzap_cross'
                        ? 'После прихода выбран кросс из прайса клиента'
                        : 'После прихода выбран подтверждённый кросс Dragonzap'}
            </Tag></div>}
            {row.source_switch?.status === 'blocked' && <div>
                <Tag color="orange">Проверьте источник: {row.source_switch.reason}</Tag>
                <Space size="small" wrap>
                    <Button size="small" disabled={busy} onClick={() => decideSourceSwitch(row, true)}>Выбрать поступивший</Button>
                    <Button size="small" disabled={busy} onClick={() => decideSourceSwitch(row, false)}>Оставить выбранный</Button>
                </Space>
            </div>}
        </> },
        { title: hint('Заказано', 'Количество в заказе клиента и цена за штуку'), key: 'ordered', width: 120, render: (_, row) => (
            <div>
                {stat('Шт.', row.ordered)}
                {stat('Цена', money(row.price))}
            </div>
        ) },
        { title: hint('Комплектация', 'Наш склад: этикетки напечатаны / заказано. Поставщик: этикетки напечатаны / поступило. Принято — отмечено при приёмке.'), key: 'progress', width: 220, render: (_, row) => (
            <div>
                {stat('Наш склад', `${row.own_picked}/${row.own_ordered}`)}
                {stat('Поставщик', `${row.cross_labeled}/${row.received}`)}
                {stat('Принято', (row.cross_stock_items || []).reduce((sum, item) => sum + Number(item.picked_quantity || 0), 0))}
                {stat('В реализациях', row.committed)}
            </div>
        ) },
        { title: hint('Готово', 'Сколько штук можно отгрузить сейчас'), dataIndex: 'ready', width: 90, render: (value) => <Tag color={value ? 'green' : 'default'}>{value}</Tag> },
        { title: hint('Принято', 'Принятое количество отмечается автоматически при печати этикетки поставщика. «Снять» — если приёмку отметили по ошибке.'), key: 'accept', width: 150, render: (_, row) => {
            if (!row.cross_stock_items?.length) return <Text type="secondary">По этикетке</Text>;
            const accepted = (row.cross_stock_items || []).reduce(
                (sum, item) => sum + Number(item.picked_quantity || 0), 0);
            return <Space size={4} wrap>
                <Tag color={accepted >= row.received && row.received > 0 ? 'green' : accepted > 0 ? 'gold' : 'default'}
                    style={{ marginInlineEnd: 0 }}>{accepted}/{row.received}</Tag>
                {accepted > 0 && <Button size="small" disabled={busy} onClick={() => acceptCross(row, 0)}>Снять</Button>}
            </Space>;
        } },
    ];

    const ownColumns = [
        { title: 'Клиент / заказ', render: (_, row) => <><div>{row.customerName}</div><a href={`/customer-orders/${row.orderId}`} onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            openCustomerOrder(row.orderId);
        }}>{row.orderNumber}</a></> },
        { title: 'Позиция', render: (_, row) => <><Text strong>{row.brand} {row.oem}</Text><br /><Text type="secondary">{row.name}</Text></> },
        { title: 'Место отбора', render: (_, row) => {
            const places = [...new Set((row.printed_locations || []).map(p => p.name))];
            return <>
                {places.length > 0 && <div>{places.join(', ')}</div>}
                {row.remaining > 0 && <Text type={row.location ? 'secondary' : 'danger'}>
                    {row.location ? `Для отбора: ${row.location}` : 'Нет свободного остатка'}
                </Text>}
                {row.picked === row.quantity && <Tag color="green">Собрано</Tag>}
                {row.labeled > row.picked && <Tag color="orange">В сборке</Tag>}
            </>;
        } },
        { title: 'Количество', key: 'qty', width: 160, render: (_, row) => (
            <div>
                {stat('Заказано', row.quantity)}
                {stat('С этикеткой', row.labeled)}
                {stat('Собрано', row.picked || 0)}
            </div>
        ) },
        { title: 'Действия', key: 'labels', width: 235, render: (_, row) => <Space size={4} wrap>
            {pendingFor(row).length > 0 && <Button type="primary" size="small" loading={busy}
                onClick={() => confirmPick(pendingFor(row))}>
                Собрано · {pendingFor(row).reduce((sum, l) => sum + l.quantity, 0)} шт.
            </Button>}
            <Button size="small" onClick={() => openLabels(row)}>Этикетки</Button>
            {[...new Set(pendingFor(row).map(l => l.location_id))].map(id => {
                const labels = pendingFor(row).filter(l => l.location_id === id);
                return <Button size="small" danger key={id} onClick={() => openShortage({
                    ...row, remaining: labels.reduce((sum, l) => sum + l.quantity, 0),
                    shortageIds: labels.map(l => l.id), location_choices: [{ id, name: labels[0].location }],
                })}>Недостача · {labels[0].location}</Button>;
            })}
            {Number(row.remaining) > 0 && <Tooltip title="Нашли меньше, чем по системе: остальное в отказ и инвентаризация по месту">
                <Button size="small" danger onClick={() => openShortage(row)}>{row.labeled ? 'Недостача без этикетки' : 'Недостача'}</Button>
            </Tooltip>}
        </Space> },
    ];

    const resetFilters = () => {
        setDispatchDay(null);
        setGrouped(false);
        setView('work');
        setCustomerGroup('all');
        setCustomerId(null);
        setQuery('');
        setServerQuery('');
        setLocationFilter(null);
        setActiveTab('orders');
        setPage(1);
    };

    return <div className="customer-assembly">
        <Space style={{ marginBottom: 16 }} wrap>
            <Title level={4} style={{ margin: 0 }}>Комплектация заказов клиентов</Title>
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>Обновить</Button>
            <Button type="primary" href="/customer-orders/stock/ozon">Сборка Ozon (скан)</Button>
            <Button type="primary" href="/customer-orders/stock/yandex">Сборка Яндекс (скан)</Button>
            <Button type="primary" href="/customer-orders/stock/wb">Сборка WB (скан)</Button>
        </Space>
        <Space style={{ marginBottom: 16 }} wrap>
            <Segmented value={grouped ? 'groups' : 'single'} options={[
                { label: 'По заказам', value: 'single' }, { label: 'Отгрузки', value: 'groups' },
            ]} onChange={value => { setOrders([]); setGrouped(value === 'groups'); setPage(1); }} />
            {grouped && <Space wrap>
                <Text strong>Дата отгрузки (МСК)</Text>
                <ConfigProvider locale={ruRU}><DatePicker value={dispatchDay} format="DD.MM.YYYY"
                    placeholder="Все даты" onChange={day => { setDispatchDay(day); setPage(1); }} /></ConfigProvider>
                <Button onClick={() => { setDispatchDay(todayMoscow()); setPage(1); }}>Сегодня</Button>
                <Button type="link" onClick={() => { setDispatchDay(null); setPage(1); }}>Все даты и без графика</Button>
            </Space>}
            <Segmented value={view} onChange={(value) => {
                setView(value);
                setPage(1);
            }} options={[
                { value: 'work', label: 'Требуют действия' },
                { value: 'dates', label: 'По датам заказа' },
            ]} />
            <Segmented value={customerGroup} onChange={(value) => {
                setOrders([]);
                setCustomerOptions([]);
                setCustomerGroup(value);
                setCustomerId(null);
                setPage(1);
            }} options={[
                { value: 'Wholesale', label: 'Оптовые клиенты' },
                { value: 'all', label: 'Все клиенты' },
                { value: 'Retail', label: 'Розничные клиенты' },
            ]} />
            <Select allowClear showSearch filterOption={false} style={{ width: 260 }}
                placeholder="Клиент" options={customers} value={customerId}
                onSearch={setCustomerSearch}
                onChange={(value) => { setCustomerId(value || null); setPage(1); setSelectedOrderIds([]); }} />
            {view === 'dates' && <ConfigProvider locale={ruRU}>
                <DatePicker.RangePicker value={dateRange} onChange={(value) => {
                    setDateRange(value); setPage(1);
                }} format="DD.MM.YYYY" />
            </ConfigProvider>}
            <Input.Search style={{ width: 270 }} allowClear placeholder="Заказ или артикул"
                value={query} onChange={(event) => setQuery(event.target.value)} />
        </Space>
        {loadError && <Alert showIcon type="error" style={{ marginBottom: 12 }}
            message={loadError} action={<Button size="small" onClick={load}>Повторить</Button>} />}
        {!loading && !loadError && !total && <Alert showIcon type="info" style={{ marginBottom: 12 }}
            message="По выбранным фильтрам заказов нет"
            action={<Button size="small" onClick={resetFilters}>Все заказы к комплектации</Button>} />}
        {grouped && dispatchDay && <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
            Отгрузки по графику и заказы без графика, поступившие в выбранный день
        </Text>}
        {printJob && <Alert style={{ marginBottom: 16 }} showIcon
            type={printJob.status === 'printed' ? 'success'
                : printJob.status === 'error' ? 'error' : 'warning'}
            message={`Печать этикеток · задание #${printJob.id}: ${PRINT_STATUS_LABELS[printJob.status] || printJob.status}`}
            description={printJob.error || (printJob.status === 'printed'
                ? 'Компьютер печати сообщил об успешной передаче принтеру.'
                : 'Товар зарезервирован. После отбора подтвердите сборку.')}
        />}
        {grouped && <>
            {(serverQuery || view === 'dates') && <Alert type="warning" message="В группах показаны только заказы, подходящие под фильтры." />}
            <DispatchBoard {...{ departureKey, orders, clock, loading, page, total }} selected={departure}
                onPage={setPage} onSelect={({ key, ids }) => {
                    setDeparture(key);
                    setSelectedOrderIds(ids.length <= 100 ? ids : []);
                    setFocusedOrderId(null);
                    setSelectedStockIds([]);
                    setLocationFilter(null);
                    setActiveTab('orders');
                }} />
            {orders.length > 0 && !visibleOrders.length && <Text type="secondary">Откройте группу для сборки и оформления реализации.</Text>}
        </>}
        <Tabs hidden={grouped && !visibleOrders.length} activeKey={activeTab} onChange={setActiveTab} items={[
            { key: 'orders', label: 'Заказы клиентов', children: <Space direction="vertical" style={{ width: '100%' }} size="middle">
                <Card size="small" title={detailOrders.length > 100 ? 'Выберите до 100 заказов для одной реализации' : 'Заказы клиентов'} extra={<Button type="primary" disabled={loading || busy || !detailOrders.length || detailOrders.length > 100}
                    onClick={openPreview}>Создать черновик реализации</Button>}>
                    <Table className="assembly-table" tableLayout="fixed" rowKey="id" size="small" loading={loading}
                        dataSource={visibleOrders} columns={orderColumns}
                        scroll={{ y: 'max(320px, calc(100dvh - 340px))' }} pagination={grouped ? false : { current: page, pageSize: 50, total,
                            showTotal: (count) => `${count} заказов` }}
                        onChange={(pagination) => setPage(pagination.current)}
                        onRow={(row) => ({ onClick: () => setFocusedOrderId(row.id) })}
                        rowSelection={{ columnWidth: 34, selectedRowKeys: selectedOrderIds,
                            getCheckboxProps: (row) => ({ disabled: !!selectedCustomer && row.customer_id !== selectedCustomer }),
                            onChange: setSelectedOrderIds }} />
                </Card>
                <Card size="small" title="Позиции выбранных заказов"
                    extra={<Button size="small" disabled={busy || !detailRows.some((row) => row.cross_stock_items?.length)}
                        onClick={acceptAllCross}>Принять все полученные</Button>}>
                    {detailRows.length ? <Table rowKey="key" size="small" columns={detailColumns.map(column => ({ ...column, width: undefined }))}
                        className="assembly-table" tableLayout="fixed" dataSource={detailRows} pagination={{ pageSize: 30 }} scroll={{ y: 380 }} />
                        : <Text type="secondary">Выберите заказ в верхней таблице.</Text>}
                </Card>
            </Space> },
            { key: 'own', label: 'Наш склад: заказы', children: <Space direction="vertical" style={{ width: '100%' }} size="middle">
                <Alert showIcon type="info" message="Распечатайте этикетки, соберите товар и отметьте фактически собранные строки. При фильтре по ячейке подтверждается только отбор из этой ячейки." />
                <Space wrap>
                    <Select allowClear showSearch optionFilterProp="label" placeholder="Место хранения"
                        style={{ width: 240 }} value={locationFilter}
                        onChange={(value) => { setLocationFilter(value || null); setSelectedStockIds([]); }}
                        options={locations} />
                    <Segmented value={perUnit ? 'unit' : 'batch'} onChange={val => setPerUnit(val === 'unit')}
                        options={[{ value: 'batch', label: 'На партию' }, { value: 'unit', label: 'На штуку' }]} />
                    <Button icon={<PrinterOutlined />} loading={busy} onClick={() => printLabels(visibleOwnRows.map((row) => row.id))}>
                        Печать по заказам текущей страницы
                    </Button>
                    <Button type="primary" icon={<PrinterOutlined />} loading={busy} disabled={!selectedStockIds.length}
                        onClick={() => printLabels(selectedStockIds)}>Печать выбранных</Button>
                    <Button title="Подтвердить только выбранные этикетки" type="primary" loading={busy} disabled={!selectedPending.length || selectedPending.length > 1000}
                        onClick={() => confirmPick(selectedPending)}>
                        Всё собрано · {selectedPending.reduce((sum, label) => sum + label.quantity, 0)} шт.
                    </Button>
                    {selectedPending.length > 1000 && <Text type="warning">Выберите до 1000 этикеток</Text>}
                </Space>
                <Table rowKey="id" size="small" loading={loading} columns={ownColumns.map(column => ({ ...column, width: undefined }))}
                    className="assembly-table" tableLayout="fixed"
                    dataSource={visibleOwnRows} pagination={{ pageSize: 40 }}
                    rowClassName={(row) => (Number(row.labeled) > 0
                        ? (row.picked === row.quantity ? 'assembly-row-done' : 'assembly-row-partial') : '')}
                    rowSelection={{ selectedRowKeys: selectedStockIds, onChange: setSelectedStockIds,
                        getCheckboxProps: (row) => ({ disabled: !pendingFor(row).length && (row.remaining <= 0
                            || !row.location || (locationFilter && !(row.location_choices || [])
                                .some((location) => location.id === locationFilter))) }) }} />
            </Space> },
        ]} />
        <Modal open={!!shortage} title="Недостача при сборке" onCancel={() => setShortage(null)}
            onOk={submitShortage} okText="Оформить недостачу" okButtonProps={{ danger: true, disabled: !shortage || shortage.found >= (shortage.row.remaining || 0) }}
            confirmLoading={busy}>
            {shortage && <Space direction="vertical" style={{ width: '100%' }}>
                <Text strong>{shortage.row.brand} {shortage.row.oem}</Text>
                {shortage.row.shortageIds && <Alert type="warning" message="Неподтверждённые этикетки этой ячейки будут отменены. Найденный товар останется в резерве под новой этикеткой." />}
                <Text type="secondary">Заказ {shortage.row.orderNumber} · осталось собрать {shortage.row.remaining} шт.</Text>
                <div>
                    <Text>Сколько нашли на месте</Text><br />
                    <InputNumber min={0} max={Math.max(0, Number(shortage.row.remaining) - 1)} value={shortage.found}
                        onChange={(value) => setShortage((prev) => ({ ...prev, found: value || 0 }))} />
                    <Text type="secondary"> из {shortage.row.remaining}</Text>
                </div>
                {(shortage.row.location_choices || []).length > 1 && <Select style={{ width: '100%' }}
                    value={shortage.locationId} placeholder="Место хранения"
                    onChange={(value) => setShortage((prev) => ({ ...prev, locationId: value }))}
                    options={shortage.row.location_choices.map((place) => ({ value: place.id, label: place.name }))} />}
                <Input.TextArea rows={2} maxLength={300} placeholder="Комментарий (необязательно)"
                    value={shortage.comment}
                    onChange={(event) => setShortage((prev) => ({ ...prev, comment: event.target.value }))} />
                <Alert showIcon type="warning" message={`Недостающие ${Math.max(0, Number(shortage.row.remaining) - Number(shortage.found || 0))} шт. уйдут клиенту в отказ, ответ клиенту обновится, по месту создастся инвентаризация, администраторы получат уведомление.`} />
            </Space>}
        </Modal>
        <Modal open={!!preview} title={`Предпросмотр реализации · ${preview?.customer_name || ''}`}
            width={900} onCancel={() => setPreview(null)} onOk={makeDraft}
            okText="Создать черновик" okButtonProps={{ disabled: !preview?.ready_total || Boolean(preview?.conflicts?.length) }}
            confirmLoading={busy}>
            <Space style={{ marginBottom: 12 }} wrap>
                <Tag color="green">Готово сейчас: {preview?.ready_total || 0} шт.</Tag>
                <Tag>Останется на следующие реализации: {preview?.remaining_total || 0} шт.</Tag>
            </Space>
            {preview?.requisites && <Space direction="vertical" style={{ width: '100%', marginBottom: 12 }}>
                <Text><strong>Продавец</strong> · {preview.requisites.organization || 'Не указан'}
                    {preview.requisites.organization_inn && ` · ИНН ${preview.requisites.organization_inn}`}</Text>
                <Text><strong>Договор 1С</strong> · {[
                    preview.requisites.contract.name, preview.requisites.contract.number,
                    preview.requisites.contract.date,
                ].filter(Boolean).join(' · ') || preview.requisites.contract.guid || 'Не указан'}</Text>
                <Text><strong>Адрес доставки</strong> · {preview.requisites.delivery_address || 'Не указан'}</Text>
                {preview.conflicts?.map(conflict => <Alert key={conflict} showIcon type="error" message={conflict} />)}
                {preview.warnings?.map(warning => <Alert key={warning} showIcon type="warning" message={warning} />)}
            </Space>}
            <Table rowKey="item_id"
                size="small" pagination={{ pageSize: 20 }} dataSource={preview?.lines || []}
                columns={[
                    { title: 'Заказ', dataIndex: 'order_number' },
                    { title: 'Позиция', render: (_, row) => `${row.brand} ${row.oem}` },
                    { title: 'Заказано', dataIndex: 'ordered' },
                    { title: 'Уже в реализациях', dataIndex: 'committed' },
                    { title: 'В новый черновик', dataIndex: 'ready' },
                    { title: 'Останется', dataIndex: 'remaining_after_draft' },
                    { title: 'Отказ', dataIndex: 'rejected' },
                ]} />
        </Modal>
        <Modal open={!!labelModal} title="Этикетки позиции" footer={null}
            onCancel={() => setLabelModal(null)}>
            {(labelModal?.labels || []).length ? (labelModal?.labels || []).map((label) =>
                <Card key={label.id} size="small" style={{ marginBottom: 8 }}>
                    <Space wrap>
                        <Text>{label.location} · {label.quantity} шт. · {label.barcode}</Text>
                        <Button size="small" onClick={() => reprint(label)}>
                            {label.print_count ? 'Повторить печать' : 'Напечатать новую этикетку'}
                        </Button>
                        <Button size="small" danger onClick={() => Modal.confirm({
                            title: 'Отменить сборку по этикетке?',
                            onOk: () => cancelLabel(label),
                        })}>Отменить сборку</Button>
                    </Space>
                </Card>) : <Text type="secondary">Этикеток ещё нет</Text>}
        </Modal>
    </div>;
};

export default CustomerOrderAssemblyPage;
