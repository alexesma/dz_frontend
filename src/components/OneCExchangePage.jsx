import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Checkbox,
    Col,
    DatePicker,
    Descriptions,
    InputNumber,
    Popconfirm,
    Radio,
    Row,
    Select,
    Space,
    Statistic,
    Table,
    Tabs,
    Tag,
    Tooltip,
    Typography,
    Upload,
    message,
} from 'antd';
import {
    DownloadOutlined,
    FileExcelOutlined,
    ReloadOutlined,
    RetweetOutlined,
    UndoOutlined,
    UploadOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import DocumentNumberingCard from './DocumentNumberingCard';
import OneCForeignDocuments from './OneCForeignDocuments';
import OneCOperatorWorkspace from './OneCOperatorWorkspace';
import OneCODataReconciliation from './OneCODataReconciliation';
import OneCODataBalances from './OneCODataBalances';
import OneCODataInbound from './OneCODataInbound';
import OneCCompactText from './OneCCompactText';
import OneCExchangeTroubleshooter from './OneCExchangeTroubleshooter';
import { exchangeProblem } from '../utils/oneCExchangeProblem';
import UnfStockReconciliationCard from './UnfStockReconciliationCard';
import './OneCExchangePage.css';
import {
    downloadOneCIncoming,
    downloadOneCExport,
    dispatchOneCEnterpriseNext,
    backfillOneCEnterpriseHistory,
    getOneCEnterpriseHistoryAudit,
    getOneCEnterpriseDataStatus,
    getOneCEnterpriseAutoStatus,
    getOneCStatus,
    getOneCBatches,
    getOneCEvents,
    getOneCExchangeCards,
    getSalesHistorySummary,
    importSalesHistory,
    prepareOneCEnterpriseReceipt,
    quarantineOneCEnterpriseHistoryProblems,
    getOneCOpeningBalancePreview,
    createOneCOpeningBalance,
    resetOneCExport,
    retryOneCEvent,
    retryOneCEnterpriseErrors,
    retryOneCEnterpriseEvent,
    restoreOneCEnterpriseEvent,
    sendOneCEnterpriseDataEvent,
    updateOneCEnterpriseAuto,
} from '../api/oneC';
import { describeApiError } from '../utils/apiError';

const { Text, Paragraph } = Typography;
const { RangePicker } = DatePicker;
const ERROR_PAGE_SIZE = 15;
const ERROR_CATEGORIES = {
    posting: 'Проведение в УНФ',
    marking: 'Маркировка',
    contract: 'Договор',
    nomenclature: 'Номенклатура',
    quantity: 'Количество',
    price: 'Цена / сумма',
    party: 'Контрагент',
    other: 'Прочее',
};

const formatAge = (minutes) => {
    if (minutes == null) return '—';
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    return [days && `${days} д.`, hours && `${hours} ч.`, `${minutes % 60} мин.`]
        .filter(Boolean).join(' ');
};

const EVENT_STATUS = {
    pending: { label: 'Ожидает', color: 'gold' },
    in_flight: { label: 'Передано', color: 'blue' },
    succeeded: { label: 'Подтверждено', color: 'green' },
    error: { label: 'Ошибка', color: 'red' },
};

const BATCH_STATUS = {
    sent: { label: 'Ждёт подтверждения', color: 'blue' },
    succeeded: { label: 'Подтверждён', color: 'green' },
    error: { label: 'Ошибка', color: 'red' },
};

const ENTITY_LABELS = {
    shipment: 'Реализация',
    shipment_correction: 'Корректировка реализации',
    supplier_receipt: 'Поступление',
    customer_order: 'Заказ клиента',
    supplier_order: 'Заказ поставщику',
    customer_return: 'Возврат от клиента',
    supplier_return: 'Возврат поставщику',
    stock_document: 'Складской документ',
    production_wave: 'Выпуск DragonZap',
};

const OneCExchangePage = () => {
    const [status, setStatus] = useState(null);
    const [enterpriseStatus, setEnterpriseStatus] = useState(null);
    const [enterpriseAutoStatus, setEnterpriseAutoStatus] = useState(null);
    const [autoBatchSize, setAutoBatchSize] = useState(1);
    const [autoActivationMode, setAutoActivationMode] = useState('new');
    const [autoSettingsSaving, setAutoSettingsSaving] = useState(false);
    const [autoTypes, setAutoTypes] = useState({
        send_receipts: true,
        send_shipments: false,
        send_customer_orders: false,
        send_supplier_orders: false,
        send_returns: false,
        send_stock_documents: false,
    });
    const [dispatchingEnterprise, setDispatchingEnterprise] = useState(false);
    const [dispatchResult, setDispatchResult] = useState(null);
    const [enterpriseErrors, setEnterpriseErrors] = useState([]);
    const [problemRow, setProblemRow] = useState(null);
    const [enterpriseErrorTotal, setEnterpriseErrorTotal] = useState(0);
    const [errorPage, setErrorPage] = useState(1);
    const [errorType, setErrorType] = useState(undefined);
    const [errorCategory, setErrorCategory] = useState(undefined);
    const [errorsLoading, setErrorsLoading] = useState(false);
    const errorQuery = useRef({ page: 1, type: undefined, category: undefined });
    const errorRequest = useRef(0);
    const [enterpriseExcluded, setEnterpriseExcluded] = useState([]);
    const [historyAudit, setHistoryAudit] = useState(null);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyBackfilling, setHistoryBackfilling] = useState(false);
    const [historyQuarantining, setHistoryQuarantining] = useState(false);
    const [restoringEnterpriseId, setRestoringEnterpriseId] = useState(null);
    const [openingPreview, setOpeningPreview] = useState(null);
    const [openingLoading, setOpeningLoading] = useState(false);
    const [openingCreating, setOpeningCreating] = useState(false);
    const [openingDate, setOpeningDate] = useState(dayjs('2026-11-21'));
    const [statusLoading, setStatusLoading] = useState(false);
    const [period, setPeriod] = useState([
        dayjs().startOf('month'),
        dayjs(),
    ]);
    const [downloadingKey, setDownloadingKey] = useState(null);
    const [resetting, setResetting] = useState(false);
    const [salesSummary, setSalesSummary] = useState(null);
    const [salesUploading, setSalesUploading] = useState(false);
    const [events, setEvents] = useState([]);
    const [exchangeCards, setExchangeCards] = useState([]);
    const [batches, setBatches] = useState([]);
    const [retryingEventId, setRetryingEventId] = useState(null);
    const [retryingEnterpriseId, setRetryingEnterpriseId] = useState(null);
    const [sendingEventId, setSendingEventId] = useState(null);
    const [receiptIdToPrepare, setReceiptIdToPrepare] = useState(null);
    const [preparingReceipt, setPreparingReceipt] = useState(false);

    const loadErrors = useCallback(async ({ page, type, category }) => {
        errorQuery.current = { page, type, category };
        const request = ++errorRequest.current;
        setErrorsLoading(true);
        try {
            const params = {
                limit: ERROR_PAGE_SIZE, offset: (page - 1) * ERROR_PAGE_SIZE,
                enterprise_error: true, entity_type: type, error_category: category,
            };
            let { data } = await getOneCEvents(params);
            if (request !== errorRequest.current) return;
            const lastPage = Math.max(1, Math.ceil((data?.total ?? 0) / ERROR_PAGE_SIZE));
            if (page > lastPage) {
                page = lastPage;
                ({ data } = await getOneCEvents({
                    ...params, offset: (page - 1) * ERROR_PAGE_SIZE,
                }));
                if (request !== errorRequest.current) return;
                errorQuery.current = { page, type, category };
            }
            setEnterpriseErrors(data?.items || []);
            setEnterpriseErrorTotal(data?.total ?? data?.items?.length ?? 0);
            setErrorPage(page);
            setErrorType(type);
            setErrorCategory(category);
        } catch (error) {
            if (request === errorRequest.current) {
                message.error(describeApiError(error, 'Не удалось загрузить ошибки подготовки'));
            }
        } finally {
            if (request === errorRequest.current) setErrorsLoading(false);
        }
    }, []);

    const loadStatus = useCallback(async () => {
        setStatusLoading(true);
        try {
            const [statusResponse, enterpriseResponse, autoResponse, eventsResponse, excludedResponse, batchesResponse, salesResponse, cardsResponse] =
                await Promise.all([
                    getOneCStatus(),
                    getOneCEnterpriseDataStatus().catch(() => ({ data: null })),
                    getOneCEnterpriseAutoStatus().catch(() => ({ data: null })),
                    getOneCEvents({ limit: 100 }),
                    getOneCEvents({ limit: 200, enterprise_excluded: true }),
                    getOneCBatches({ limit: 50 }),
                    getSalesHistorySummary().catch(() => ({ data: null })),
                    getOneCExchangeCards({ limit: 100 }).catch(() => ({ data: { items: [] } })),
                    loadErrors(errorQuery.current),
                ]);
            setStatus(statusResponse.data || null);
            setEnterpriseStatus(enterpriseResponse.data || null);
            setEnterpriseAutoStatus(autoResponse.data || null);
            setAutoBatchSize(autoResponse.data?.config?.batch_size || 1);
            setAutoActivationMode(autoResponse.data?.config?.activation_mode || 'new');
            if (autoResponse.data?.config) {
                setAutoTypes((current) => ({
                    ...current,
                    ...Object.fromEntries(
                        Object.keys(current).map((key) => [
                            key,
                            Boolean(autoResponse.data.config[key]),
                        ])
                    ),
                }));
            }
            setEvents(eventsResponse.data?.items || []);
            setEnterpriseExcluded(excludedResponse.data?.items || []);
            setBatches(batchesResponse.data?.items || []);
            setSalesSummary(salesResponse.data || null);
            setExchangeCards(cardsResponse.data?.items || []);
        } catch (err) {
            message.error(
                describeApiError(err, 'Не удалось загрузить статус обмена с 1С')
            );
        } finally {
            setStatusLoading(false);
        }
    }, [loadErrors]);

    useEffect(() => {
        void loadStatus();
    }, [loadStatus]);

    useEffect(() => {
        let active = true;
        const timer = window.setInterval(async () => {
            if (document.visibilityState !== 'visible') return;
            try {
                const { data } = await getOneCEnterpriseAutoStatus();
                if (active) {
                    setEnterpriseAutoStatus(data);
                    setEnterpriseStatus(data.transport);
                }
            } catch {
                // Manual refresh reports network errors without disturbing settings being edited.
            }
        }, 60000);
        return () => { active = false; window.clearInterval(timer); };
    }, []);

    const periodParams = () => ({
        date_from: period?.[0]
            ? period[0].format('YYYY-MM-DD')
            : undefined,
        date_to: period?.[1] ? period[1].format('YYYY-MM-DD') : undefined,
    });

    const handleDownload = async (key, path, filename, withPeriod) => {
        setDownloadingKey(key);
        try {
            await downloadOneCExport(
                path,
                filename,
                withPeriod ? periodParams() : {}
            );
        } catch (err) {
            message.error(
                describeApiError(err, 'Не удалось скачать файл')
            );
        } finally {
            setDownloadingKey(null);
        }
    };

    const handleReset = async () => {
        setResetting(true);
        try {
            const { data } = await resetOneCExport(periodParams());
            message.success(
                `Возвращено в очередь выгрузки: ${data?.reset ?? 0} отгрузок`
            );
            await loadStatus();
        } catch (err) {
            message.error(
                describeApiError(err, 'Не удалось вернуть отгрузки в очередь')
            );
        } finally {
            setResetting(false);
        }
    };

    const handleIncomingDownload = async (filename) => {
        setDownloadingKey(`incoming:${filename}`);
        try {
            await downloadOneCIncoming(filename);
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось скачать сообщение УНФ'));
        } finally {
            setDownloadingKey(null);
        }
    };

    const exchangeUrl = `${window.location.origin}/api/1c/exchange`;

    const handleRetryEvent = async (eventId) => {
        setRetryingEventId(eventId);
        try {
            await retryOneCEvent(eventId);
            message.success('Событие возвращено в очередь');
            await loadStatus();
        } catch (err) {
            message.error(
                describeApiError(err, 'Не удалось повторить событие')
            );
        } finally {
            setRetryingEventId(null);
        }
    };

    const handlePrepareReceipt = async () => {
        if (!receiptIdToPrepare) return;
        setPreparingReceipt(true);
        try {
            const { data } = await prepareOneCEnterpriseReceipt(receiptIdToPrepare);
            message.success(`Поступление добавлено в очередь как событие №${data.id}`);
            setReceiptIdToPrepare(null);
            await loadStatus();
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось подготовить поступление'));
        } finally {
            setPreparingReceipt(false);
        }
    };

    const handleEnterpriseSend = async (eventId) => {
        setSendingEventId(eventId);
        try {
            const { data } = await sendOneCEnterpriseDataEvent(eventId);
            message.success(`Сообщение №${data.message_no} размещено для УНФ`);
            setProblemRow(null);
            await loadStatus();
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось отправить сообщение в УНФ'));
        } finally {
            setSendingEventId(null);
        }
    };

    const handleEnterpriseRetryAll = async () => {
        setRetryingEnterpriseId('all');
        try {
            const { data } = await retryOneCEnterpriseErrors();
            message.info(`Проверено: ${data?.checked || 0}, готово к отправке: ${data?.requeued || 0}, требуют исправления: ${data?.still_blocked || 0}`);
            await loadStatus();
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось повторить подготовку'));
        } finally {
            setRetryingEnterpriseId(null);
        }
    };

    const handleEnterpriseRetry = async (eventId) => {
        setRetryingEnterpriseId(eventId);
        try {
            const { data } = await retryOneCEnterpriseEvent(eventId);
            message.success(data?.ed_excluded_at ? 'Документ исключён по результату проверки' : 'Документ проверен и возвращён в очередь');
            setProblemRow(null);
            await loadStatus();
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось повторить подготовку'));
        } finally {
            setRetryingEnterpriseId(null);
        }
    };

    const handleHistoryAudit = async () => {
        setHistoryLoading(true);
        try {
            const { data } = await getOneCEnterpriseHistoryAudit();
            setHistoryAudit(data);
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось проверить историю'));
        } finally {
            setHistoryLoading(false);
        }
    };

    const handleHistoryBackfill = async () => {
        setHistoryBackfilling(true);
        try {
            const { data } = await backfillOneCEnterpriseHistory(50);
            message.success(`Подготовлено документов: ${data.count}`);
            await Promise.all([handleHistoryAudit(), loadStatus()]);
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось подготовить историю'));
        } finally {
            setHistoryBackfilling(false);
        }
    };

    const handleOpeningPreview = async () => {
        setOpeningLoading(true);
        try {
            const { data } = await getOneCOpeningBalancePreview();
            setOpeningPreview(data);
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось собрать остатки'));
        } finally {
            setOpeningLoading(false);
        }
    };

    const handleOpeningCreate = async () => {
        setOpeningCreating(true);
        try {
            const { data } = await createOneCOpeningBalance(openingDate.format('YYYY-MM-DD'));
            message.success(`Документ №${data.document_id} поставлен в очередь обмена (строк: ${data.lines})`);
            await Promise.all([handleOpeningPreview(), loadStatus()]);
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось создать документ остатков'));
        } finally {
            setOpeningCreating(false);
        }
    };

    const handleHistoryQuarantine = async () => {
        setHistoryQuarantining(true);
        try {
            const { data } = await quarantineOneCEnterpriseHistoryProblems();
            message.success(`Исключено из автообмена: ${data.count}`);
            await Promise.all([handleHistoryAudit(), loadStatus()]);
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось поместить документы в карантин'));
        } finally {
            setHistoryQuarantining(false);
        }
    };

    const handleEnterpriseRestore = async (eventId) => {
        setRestoringEnterpriseId(eventId);
        try {
            await restoreOneCEnterpriseEvent(eventId);
            message.success('Документ возвращён в очередь');
            await Promise.all([handleHistoryAudit(), loadStatus()]);
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось вернуть документ в очередь'));
        } finally {
            setRestoringEnterpriseId(null);
        }
    };

    const handleAutoSettings = async (enabled) => {
        setAutoSettingsSaving(true);
        try {
            await updateOneCEnterpriseAuto({
                enabled,
                ...autoTypes,
                include_history: false,
                activation_mode: autoActivationMode,
                batch_size: autoBatchSize,
            });
            message.success(enabled ? 'Автоматический обмен включён' : 'Настройки обмена сохранены');
            await loadStatus();
        } catch (err) {
            message.error(describeApiError(err, 'Не удалось сохранить настройки обмена'));
        } finally {
            setAutoSettingsSaving(false);
        }
    };

    const handleDispatchEnterprise = async () => {
        setDispatchingEnterprise(true);
        try {
            const { data } = await dispatchOneCEnterpriseNext();
            setDispatchResult(data);
            if (data.sent_event_ids?.length) {
                message.success(`Отправлено сообщение №${data.message_no}: ${data.sent_event_ids.length} документ(а)`);
            } else {
                message.info(data.note || 'Новых документов для отправки нет');
            }
            await loadStatus();
        } catch (err) {
            setDispatchResult({ note: describeApiError(err, 'Не удалось отправить следующую партию') });
            message.error(describeApiError(err, 'Не удалось отправить следующую партию'));
        } finally {
            setDispatchingEnterprise(false);
        }
    };

    const eventColumns = [
        {
            title: 'Создано',
            dataIndex: 'created_at',
            width: '15%',
            render: (value) => dayjs(value).format('DD.MM.YY HH:mm:ss'),
        },
        {
            title: 'Документ',
            key: 'entity',
            width: '20%',
            render: (_, row) => (
                <Space direction="vertical" size={0}>
                    <OneCCompactText strong value={ENTITY_LABELS[row.entity_type] || row.entity_type} title="Тип документа" />
                    <Text type="secondary">ID {row.entity_id} · {row.event_type}</Text>
                </Space>
            ),
        },
        {
            title: 'Сайт / JSON',
            dataIndex: 'status',
            width: '12%',
            render: (value) => {
                const meta = EVENT_STATUS[value] || { label: value };
                return <Tag color={meta.color}>{meta.label}</Tag>;
            },
        },
        {
            title: 'EnterpriseData',
            key: 'enterprise',
            width: '23%',
            render: (_, row) => {
                const waiting = enterpriseAutoStatus?.health?.production_waiting?.find(
                    (item) => item.event_id === row.id
                );
                if (row.ed_last_error) {
                    return <Space direction="vertical" size={0}>
                        <Tag color={exchangeProblem(row).color}>{exchangeProblem(row).title}</Tag>
                        <OneCCompactText value={row.ed_last_error} title={`Событие №${row.id}`} />
                    </Space>;
                }
                if (waiting) {
                    return <Tooltip title={waiting.reason}><Tag color="gold">Ждёт выпуска</Tag></Tooltip>;
                }
                if (row.ed_unf_received_at && typeof row.ed_unf_posted === 'boolean') {
                    const expectedPosted = row.event_type === 'posted';
                    const stateMatches = row.ed_unf_posted === expectedPosted;
                    return (
                        <Space direction="vertical" size={0}>
                            <Tag color={stateMatches ? 'green' : 'red'}>
                                {row.ed_unf_posted ? 'Проведён в УНФ' : 'Не проведён в УНФ'}
                            </Tag>
                            <OneCCompactText value={row.ed_unf_number || row.ed_unf_ref || 'Без номера'} />
                        </Space>
                    );
                }
                if (row.ed_transport_confirmed_at) {
                    return <Tooltip title="УНФ прочитала сообщение, ждём учётного статуса"><Tag color="cyan">Ждёт проведения №{row.ed_message_no}</Tag></Tooltip>;
                }
                if (row.ed_message_no) {
                    return <Tag color="blue">Ждёт чтения №{row.ed_message_no}</Tag>;
                }
                return <Text type="secondary">Подготовлено к отправке</Text>;
            },
        },
        {
            title: 'Попыток',
            dataIndex: 'attempt_count',
            width: '7%',
            align: 'center',
        },
        {
            title: 'Номер / GUID в УНФ',
            key: 'result',
            ellipsis: true,
            width: '12%',
            render: (_, row) => <OneCCompactText value={row.ed_unf_number || row.ed_unf_ref || row.external_id || row.last_error} />,
        },
        {
            title: '',
            key: 'actions',
            width: '11%',
            render: (_, row) => (
                <Space size={0}>
                    {row.event_type === 'posted' && !row.ed_unf_received_at && ['shipment', 'supplier_receipt', 'stock_document'].includes(row.entity_type) && (
                        <Popconfirm
                            title={row.ed_message_no ? 'Повторно отправить документ в тестовую УНФ?' : 'Отправить этот документ в тестовую УНФ?'}
                            description={row.ed_message_no
                                ? `Предыдущее сообщение №${row.ed_message_no} уже прочитано, но результат проведения не получен. Будет создано новое сообщение.`
                                : 'Файл будет размещён на FTP. Затем запустите синхронизацию в УНФ и проверьте результат.'}
                            onConfirm={() => handleEnterpriseSend(row.id)}
                        >
                            <Tooltip title={row.ed_message_no ? 'Повторная отправка EnterpriseData' : 'Пробная отправка EnterpriseData'}>
                                <Button type="text" size="small" icon={<UploadOutlined />}
                                    aria-label={row.ed_message_no ? 'Повторить в УНФ' : 'В УНФ'}
                                    loading={sendingEventId === row.id} />
                            </Tooltip>
                        </Popconfirm>
                    )}
                    {row.status !== 'succeeded' && (
                        <Tooltip title="Вернуть в очередь">
                            <Button type="text" size="small" icon={<RetweetOutlined />} aria-label="Вернуть в очередь"
                                loading={retryingEventId === row.id}
                                onClick={() => handleRetryEvent(row.id)} />
                        </Tooltip>
                    )}
                    {row.ed_last_error && (
                        <Tooltip title="Причина ошибки и способ исправления">
                            <Button type="text" size="small" icon={<ReloadOutlined />} aria-label="Решить проблему"
                                loading={retryingEnterpriseId === row.id}
                                onClick={() => setProblemRow(row)} />
                        </Tooltip>
                    )}
                </Space>
            ),
        },
    ];

    const exchangeCardColumns = [
        {
            title: 'Документ DragonZap',
            key: 'source',
            width: '28%',
            render: (_, row) => (
                <Space direction="vertical" size={0}>
                    <OneCCompactText strong value={`${ENTITY_LABELS[row.entity_type] || row.entity_type} №${row.entity_id}`} />
                    <OneCCompactText value={row.document_number || 'Номер ещё не присвоен'} />
                </Space>
            ),
        },
        {
            title: 'УНФ',
            key: 'unf',
            width: '40%',
            render: (_, row) => {
                if (row.unf?.error) {
                    return <Space direction="vertical" size={0}>
                        <Tag color={exchangeProblem(row).color}>{exchangeProblem(row).title}</Tag>
                        <OneCCompactText value={row.unf.error} title={`Документ №${row.entity_id}`} />
                        {row.event_id && <Button size="small" type="link" onClick={() => setProblemRow({
                            ...row, id: row.event_id, ed_last_error: row.unf.error,
                            ed_message_no: row.unf.message_no, ed_unf_number: row.unf.number,
                            ed_unf_posted: row.unf.posted, ed_transport_confirmed_at: row.unf.transport_confirmed_at,
                            ed_odata_audit: row.unf.odata_audit,
                        })}>Решить</Button>}
                    </Space>;
                }
                if (row.unf?.excluded_at) {
                    return <Space direction="vertical" size={0}>
                        <Tag color="orange">Исключён из обмена</Tag>
                        <OneCCompactText value={row.unf.exclusion_reason} />
                    </Space>;
                }
                const stages = row.stages || {};
                const mark = (value) => (value === true ? '✓' : value === false ? '✗' : '?');
                const color = (value) => (value === true ? 'green' : value === false ? 'default' : 'gold');
                const hint = 'Вопрос: УНФ приняла сообщение, но о документе ничего не ответила';
                return (
                    <Space direction="vertical" size={2}>
                        <Space size={4} wrap>
                            <Tag color={color(stages.delivered)}>{mark(stages.delivered)} Доставлен</Tag>
                            <Tooltip title={stages.created === null ? hint : undefined}>
                                <Tag color={color(stages.created)}>{mark(stages.created)} Создан</Tag>
                            </Tooltip>
                            <Tooltip title={stages.posted === null ? hint : undefined}>
                                <Tag color={color(stages.posted)}>{mark(stages.posted)} Проведён</Tag>
                            </Tooltip>
                        </Space>
                        <OneCCompactText value={row.unf?.number || row.unf?.ref || stages.title || 'Не отправлено'} />
                    </Space>
                );
            },
        },
        {
            title: 'Диадок',
            key: 'diadoc',
            width: '19%',
            render: (_, row) => row.diadoc ? (
                <Space direction="vertical" size={0}>
                        <Tag title={row.diadoc.status_text || row.diadoc.status}
                            color={row.diadoc.error ? 'red' : row.diadoc.is_finished ? 'green' : 'blue'}>
                        {row.diadoc.status_text || row.diadoc.status || 'В обработке'}
                    </Tag>
                    <Text type="secondary">
                        {row.diadoc.direction === 'inbound' ? 'Входящий' : 'Исходящий'}
                        {row.diadoc.document_number ? ` · №${row.diadoc.document_number}` : ''}
                    </Text>
                </Space>
            ) : <Text type="secondary">Не связан</Text>,
        },
        {
            title: 'Последнее изменение',
            dataIndex: 'event_created_at',
            width: '13%',
            render: (value) => value ? dayjs(value).format('DD.MM.YY HH:mm') : '—',
        },
    ];

    const batchColumns = [
        {
            title: 'Отправлен',
            dataIndex: 'sent_at',
            width: '17%',
            render: (value) => dayjs(value).format('DD.MM.YY HH:mm:ss'),
        },
        {
            title: 'Канал',
            dataIndex: 'channel',
            width: '17%',
            render: (value) => value === 'commerceml' ? 'CommerceML' : 'JSON API',
        },
        {
            title: 'Пакет',
            dataIndex: 'batch_uid',
            width: '30%',
            render: (value) => <OneCCompactText value={value} title="Идентификатор пакета" />,
        },
        {
            title: 'Событий',
            dataIndex: 'event_count',
            width: '10%',
            align: 'center',
        },
        {
            title: 'Попыток',
            dataIndex: 'attempt_count',
            width: '10%',
            align: 'center',
        },
        {
            title: 'Статус',
            dataIndex: 'status',
            width: '16%',
            render: (value) => {
                const meta = BATCH_STATUS[value] || { label: value };
                return <Tag color={meta.color}>{meta.label}</Tag>;
            },
        },
    ];

    const exportButtons = [
        {
            key: 'shipments-xlsx',
            label: 'Реализации (Excel)',
            path: 'shipments.xlsx',
            filename: 'realizatsii_1c.xlsx',
            withPeriod: true,
        },
        {
            key: 'shipments-xml',
            label: 'Реализации (CommerceML XML)',
            path: 'shipments.xml',
            filename: 'orders_1c.xml',
            withPeriod: true,
        },
        {
            key: 'receipts-xlsx',
            label: 'Поступления (Excel)',
            path: 'receipts.xlsx',
            filename: 'postupleniya_1c.xlsx',
            withPeriod: true,
        },
        {
            key: 'counterparties-xlsx',
            label: 'Контрагенты (Excel)',
            path: 'counterparties.xlsx',
            filename: 'kontragenty_1c.xlsx',
            withPeriod: false,
        },
        {
            key: 'nomenclature-xlsx',
            label: 'Номенклатура (Excel)',
            path: 'nomenclature.xlsx',
            filename: 'nomenklatura_1c.xlsx',
            withPeriod: false,
        },
    ];

    const selectedHistoryHasGaps = autoActivationMode !== 'new' && Boolean(
        (autoTypes.send_receipts && (
            (historyAudit?.posted_receipts?.without_event ?? 0) > 0 ||
            (historyAudit?.providers_missing_contract?.length ?? 0) > 0 ||
            (historyAudit?.suspicious_auto_receipt_count ?? 0) > 0 ||
            (historyAudit?.missing_price_receipt_count ?? 0) > 0
        )) ||
        (autoTypes.send_shipments && (historyAudit?.posted_shipments?.without_event ?? 0) > 0) ||
        (autoTypes.send_customer_orders && (historyAudit?.additional_documents?.customer_orders?.without_event ?? 0) > 0) ||
        (autoTypes.send_supplier_orders && (historyAudit?.additional_documents?.supplier_orders?.without_event ?? 0) > 0) ||
        (autoTypes.send_returns && (
            (historyAudit?.additional_documents?.customer_returns?.without_event ?? 0) > 0 ||
            (historyAudit?.additional_documents?.supplier_returns?.without_event ?? 0) > 0
        )) ||
        (autoTypes.send_stock_documents && (historyAudit?.additional_documents?.stock_documents?.without_event ?? 0) > 0)
    );
    const stockWriteOffSupported = Boolean(
        enterpriseStatus?.negotiated_sending?.includes('Документ.ОприходованиеТоваров')
    );

    return (
        <div className="one-c-exchange" style={{ margin: 16 }}>
            <OneCExchangeTroubleshooter row={problemRow} onClose={() => setProblemRow(null)} onRetry={handleEnterpriseRetry} onResend={handleEnterpriseSend} busy={retryingEnterpriseId === problemRow?.id || sendingEventId === problemRow?.id} />
            <Space direction="vertical" size="large" style={{ width: '100%' }}>
                <Card title="1С:Управление нашей фирмой — EnterpriseData">
                    {enterpriseAutoStatus?.health?.stalled && (
                        <Alert showIcon type="error" style={{ marginBottom: 12 }}
                            message={`Транспорт обмена с УНФ остановился (порог ${enterpriseAutoStatus.health.stall_minutes} мин.)`}
                            description={(
                                <Space direction="vertical" size={2}>
                                    {enterpriseAutoStatus.health.reasons.map((reason) => (
                                        <Text key={reason}>{reason}</Text>
                                    ))}
                                    <Text type="secondary">
                                        Ждут отправки: {enterpriseAutoStatus.health.waiting_events},
                                        с ошибкой подготовки: {enterpriseAutoStatus.health.error_events}.
                                        {' '}Проверьте расписание УНФ и обработку файлов FTP.
                                    </Text>
                                </Space>
                            )} />
                    )}
                    {!!enterpriseAutoStatus?.health?.warnings?.length && (
                        <Alert showIcon type="warning" style={{ marginBottom: 12 }}
                            message="Очередь и подтверждение документов требуют внимания"
                            description={<Space direction="vertical" size={2}>
                                {enterpriseAutoStatus.health.warnings.map((warning) => (
                                    <Text key={warning}>{warning}</Text>
                                ))}
                            </Space>} />
                    )}
                    <Alert showIcon type={enterpriseAutoStatus?.config?.enabled ? 'info' : 'warning'}
                        message={enterpriseAutoStatus?.config?.enabled ? 'Автоотправка EnterpriseData включена' : 'Автоотправка EnterpriseData выключена до подготовки истории'}
                        description="Подтверждение чтения сообщения не означает проведения документа в УНФ. Исторические остатки и документы переносятся отдельно; корректировки реализации эта УНФ через FTP не принимает." />
                    <Descriptions size="small" column={1} style={{ marginTop: 16 }}
                        items={[
                            { key: 'auto', label: 'Автоотправка', children: enterpriseAutoStatus?.config?.enabled ? 'Включена' : 'Выключена' },
                            { key: 'autoTypes', label: 'Типы автоотправки', children: [enterpriseAutoStatus?.config?.send_receipts && 'Поступления', enterpriseAutoStatus?.config?.send_shipments && 'Реализации', enterpriseAutoStatus?.config?.send_customer_orders && 'Заказы клиентов', enterpriseAutoStatus?.config?.send_supplier_orders && 'Заказы поставщикам', enterpriseAutoStatus?.config?.send_returns && 'Возвраты', enterpriseAutoStatus?.config?.send_stock_documents && 'Складские корректировки'].filter(Boolean).join(', ') || 'Не выбраны' },
                            { key: 'autoBatch', label: 'Документов в сообщении', children: enterpriseAutoStatus?.config?.batch_size || 1 },
                            { key: 'autoStart', label: 'События начиная с', children: enterpriseAutoStatus?.config?.first_event_id ?? 'Не задано' },
                            { key: 'autoMode', label: 'Режим запуска', children: enterpriseAutoStatus?.config?.activation_mode === 'history' ? 'Вся история' : enterpriseAutoStatus?.config?.activation_mode === 'resume' ? 'Продолжить с сохранённого места' : 'Только новые документы' },
                            { key: 'directory', label: 'Каталог обмена', children: enterpriseStatus?.directory_exists ? 'Доступен' : 'Не найден или статус недоступен' },
                            { key: 'incoming', label: 'Входящих сообщений', children: enterpriseStatus?.incoming_files?.length ?? '—' },
                            { key: 'sent', label: 'Номер нашего сообщения', children: enterpriseStatus?.sent_no ?? '—' },
                            { key: 'received', label: 'Номер сообщения УНФ', children: enterpriseStatus?.received_no ?? '—' },
                            { key: 'confirmed', label: 'УНФ подтвердила наше сообщение №', children: enterpriseStatus?.peer_confirmed_our_no ?? '—' },
                            { key: 'pending', label: 'Ожидает чтения УНФ', children: enterpriseStatus?.pending_body && enterpriseStatus.pending_body.message_no > (enterpriseStatus.peer_confirmed_our_no || 0) ? `Сообщение №${enterpriseStatus.pending_body.message_no}: ${enterpriseStatus.pending_body.description}` : 'Нет' },
                            { key: 'lastBody', label: 'Последний документ, прочитанный УНФ', children: enterpriseStatus?.last_confirmed_body ? `Сообщение №${enterpriseStatus.last_confirmed_body.message_no}: ${enterpriseStatus.last_confirmed_body.description}` : '—' },
                            { key: 'peerActivity', label: 'Последний ответ УНФ', children: enterpriseAutoStatus?.health?.last_peer_activity_at ? dayjs(enterpriseAutoStatus.health.last_peer_activity_at).format('DD.MM.YYYY HH:mm:ss') : 'Ответ пока не зарегистрирован' },
                            { key: 'lastAck', label: 'Последнее подтверждение чтения', children: enterpriseAutoStatus?.health?.last_transport_confirmed_at ? dayjs(enterpriseAutoStatus.health.last_transport_confirmed_at).format('DD.MM.YYYY HH:mm:ss') : '—' },
                            { key: 'oldestPackage', label: 'Возраст старейшего ожидающего пакета', children: formatAge(enterpriseAutoStatus?.health?.oldest_package_minutes) },
                            { key: 'postingWait', label: 'Прочитаны, ждут подтверждения проведения', children: enterpriseAutoStatus?.health?.awaiting_posting_count ?? '—' },
                            { key: 'expectedInterval', label: 'Ожидаемый интервал запуска УНФ', children: enterpriseAutoStatus?.health?.expected_interval_minutes == null ? '—' : `${enterpriseAutoStatus.health.expected_interval_minutes} мин.` },
                            { key: 'sending', label: 'Согласованы типы на отправку', children: (enterpriseStatus?.negotiated_sending || []).join(', ') || 'Пока нет подтверждения узла' },
                            { key: 'corrections', label: 'УНФ принимает корректировки через FTP', children: enterpriseStatus?.peer_receives_corrections === true ? 'Да' : enterpriseStatus?.peer_receives_corrections === false ? 'Нет' : 'Неизвестно' },
                        ]} />
                    <Space wrap style={{ marginTop: 12 }}>
                        <Text>Старт:</Text>
                        <Radio.Group
                            value={autoActivationMode}
                            disabled={Boolean(enterpriseAutoStatus?.config?.enabled)}
                            onChange={(event) => setAutoActivationMode(event.target.value)}
                            options={[
                                { value: 'new', label: 'Только новые' },
                                { value: 'resume', label: 'Продолжить' },
                                { value: 'history', label: 'Вся история' },
                            ]}
                            optionType="button"
                            buttonStyle="solid"
                        />
                        <Text>Размер партии:</Text>
                        <InputNumber min={1} max={50} precision={0} value={autoBatchSize}
                            onChange={(value) => setAutoBatchSize(value || 1)} />
                        <Button loading={autoSettingsSaving}
                            onClick={() => handleAutoSettings(Boolean(enterpriseAutoStatus?.config?.enabled))}>
                            Сохранить размер партии
                        </Button>
                        {enterpriseAutoStatus?.config?.enabled ? (
                            <Button danger loading={autoSettingsSaving} onClick={() => handleAutoSettings(false)}>
                                Остановить автоотправку
                            </Button>
                        ) : (
                            <Popconfirm
                                title={autoActivationMode === 'new' ? 'Включить обмен только для новых документов?' : 'Запустить обработку накопленной истории?'}
                                description={autoActivationMode === 'new'
                                    ? 'Существующие документы не будут отправлены. Новые будут передаваться выбранными партиями.'
                                    : 'Документы будут отправляться партиями через FTP. Проведение в УНФ нужно проверять отдельно.'}
                                onConfirm={() => { void handleAutoSettings(true); }}
                            >
                                <Button type="primary" loading={autoSettingsSaving}
                                    disabled={!historyAudit || selectedHistoryHasGaps}>
                                    Включить выбранный обмен
                                </Button>
                            </Popconfirm>
                        )}
                        <Button loading={dispatchingEnterprise}
                            disabled={!enterpriseAutoStatus?.config?.enabled}
                            onClick={handleDispatchEnterprise}>
                            Отправить следующую партию сейчас
                        </Button>
                    </Space>
                    <Checkbox.Group
                        style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 16 }}
                        value={Object.keys(autoTypes).filter((key) => autoTypes[key])}
                        onChange={(values) => setAutoTypes(
                            Object.fromEntries(
                                Object.keys(autoTypes).map((key) => [key, values.includes(key)])
                            )
                        )}
                        options={[
                            { value: 'send_receipts', label: 'Поступления' },
                            { value: 'send_shipments', label: 'Реализации' },
                            { value: 'send_customer_orders', label: 'Заказы клиентов' },
                            { value: 'send_supplier_orders', label: 'Заказы поставщикам' },
                            { value: 'send_returns', label: 'Возвраты' },
                            { value: 'send_stock_documents', label: 'Складские корректировки', disabled: !stockWriteOffSupported },
                        ]}
                    />
                    {enterpriseStatus && !stockWriteOffSupported && (
                        <Alert showIcon type="warning" style={{ marginTop: 12 }}
                            message="Оприходование пока не согласовано УНФ"
                            description="УНФ не объявила приём оприходования, поэтому передача складских документов отключена." />
                    )}
                    {enterpriseStatus && stockWriteOffSupported
                        && !enterpriseStatus?.negotiated_sending?.includes('Документ.СписаниеЗапасов') && (
                        <Alert showIcon type="info" style={{ marginTop: 12 }}
                            message="Списания УНФ не принимает"
                            description="Оприходования (в том числе начальные остатки) передаются; складские списания будут остановлены с ошибкой." />
                    )}
                    {!!enterpriseAutoStatus?.health?.production_waiting?.length && (
                        <Alert showIcon type="warning" style={{ marginTop: 12 }}
                            message="Документы выпуска ждут подтверждения проведения"
                            description={(
                                <Space direction="vertical" size={2}>
                                    {enterpriseAutoStatus.health.production_waiting.slice(0, 5).map((item) => (
                                        <Text key={`${item.event_id}:${item.reason}`}>
                                            Событие №{item.event_id} · {item.reason}
                                        </Text>
                                    ))}
                                </Space>
                            )} />
                    )}
                    {dispatchResult && (
                        <Alert showIcon style={{ marginTop: 12 }}
                            type={dispatchResult.error_event_id ? 'error' : 'info'}
                            message={dispatchResult.message_no
                                ? `Отправлено сообщение №${dispatchResult.message_no}`
                                : dispatchResult.error_event_id
                                    ? `Ошибка подготовки события №${dispatchResult.error_event_id}`
                                    : 'Результат ручного запуска'}
                            description={dispatchResult.note || (
                                dispatchResult.sent_event_ids?.length
                                    ? `Документов: ${dispatchResult.sent_event_ids.length}`
                                    : 'Новых документов нет'
                            )} />
                    )}
                    {(enterpriseErrorTotal > 0 || errorType || errorCategory || errorsLoading) && (
                        <Table size="small" tableLayout="fixed" style={{ marginTop: 12 }}
                            rowKey="id" loading={errorsLoading}
                            pagination={{ current: errorPage, pageSize: ERROR_PAGE_SIZE,
                                total: enterpriseErrorTotal, showSizeChanger: false,
                                showTotal: (total) => `Всего: ${total}`,
                                onChange: (page) => loadErrors({ page, type: errorType, category: errorCategory }),
                            }}
                            title={() => (
                                <Space wrap>
                                    <Text strong>Документы с ошибками · {enterpriseErrorTotal}</Text>
                                    <Select size="small" allowClear placeholder="Тип документа"
                                        style={{ width: 185 }} value={errorType}
                                        options={Object.entries(ENTITY_LABELS).map(([value, label]) => ({ value, label }))}
                                        onChange={(type) => loadErrors({ page: 1, type, category: errorCategory })} />
                                    <Select size="small" allowClear placeholder="Причина ошибки"
                                        style={{ width: 185 }} value={errorCategory}
                                        options={Object.entries(ERROR_CATEGORIES).map(([value, label]) => {
                                            const count = enterpriseAutoStatus?.health?.error_groups?.find(
                                                (group) => group.category === value,
                                            )?.count;
                                            return { value, label: count == null ? label : `${label} · ${count}` };
                                        })}
                                        onChange={(category) => loadErrors({ page: 1, type: errorType, category })} />
                                    <Button size="small" loading={retryingEnterpriseId === 'all'}
                                        onClick={handleEnterpriseRetryAll}>Проверить 50 неотправленных</Button>
                                </Space>
                            )}
                            dataSource={enterpriseErrors}
                            columns={[
                                { title: 'Событие', dataIndex: 'id', width: '10%' },
                                { title: 'Документ', width: '24%', render: (_, row) => (
                                    <OneCCompactText value={`${ENTITY_LABELS[row.entity_type] || row.entity_type} №${row.entity_id}`} />
                                ) },
                                { title: 'Причина · полный текст по нажатию', dataIndex: 'ed_last_error', width: '54%',
                                    render: (value, row) => <Space direction="vertical" size={0}><Tag color={exchangeProblem(row).color}>{exchangeProblem(row).title}</Tag><OneCCompactText value={value} title={`Ошибка события №${row.id}`} /></Space> },
                                { title: 'Действие', width: '12%', render: (_, row) => (
                                    <Button size="small" type="link" onClick={() => setProblemRow(row)}>Решить</Button>
                                ) },
                            ]} />
                    )}
                    {(enterpriseStatus?.incoming_messages || []).map((item) => (
                        <Alert key={item.file} showIcon type={item.error ? 'error' : 'info'}
                            style={{ marginTop: 8 }}
                            message={`Входящий файл: ${item.file}`}
                            action={<Button size="small" icon={<DownloadOutlined />}
                                loading={downloadingKey === `incoming:${item.file}`}
                                onClick={() => handleIncomingDownload(item.file)}>
                                Скачать XML/ZIP
                            </Button>}
                            description={item.error || item.note || (
                                `Изменён: ${item.modified_at ? dayjs(item.modified_at).format('DD.MM.YYYY HH:mm:ss') : '—'}; сообщение №${item.message_no}; ${item.has_body ? 'содержит данные — автоматический разбор пока не реализован' : 'служебное рукопожатие'}; версий формата: ${(item.format_versions || []).join(', ') || '—'}`
                            )} />
                    ))}
                    <Space wrap style={{ marginTop: 16 }}>
                        <Text>Проверить существующее проведённое поступление:</Text>
                        <InputNumber min={1} precision={0} placeholder="ID поступления"
                            value={receiptIdToPrepare} onChange={setReceiptIdToPrepare} />
                        <Button disabled={!receiptIdToPrepare} loading={preparingReceipt}
                            onClick={handlePrepareReceipt}>Добавить в очередь</Button>
                    </Space>
                </Card>
                <DocumentNumberingCard />

                <OneCForeignDocuments />

                <OneCODataInbound />
                <OneCODataBalances />
                <UnfStockReconciliationCard />

                <OneCOperatorWorkspace onApplied={loadStatus} />
                <Card title="Перенос истории в УНФ">
                    <Space wrap>
                        <Button loading={historyLoading} onClick={handleHistoryAudit}>Проверить историю</Button>
                        <Popconfirm
                            title="Исключить известные проблемные поступления?"
                            description="Документы останутся в DragonZap и появятся в карантине. Их можно будет вернуть после исправления цены или количества."
                            onConfirm={() => { void handleHistoryQuarantine(); }}
                        >
                            <Button danger loading={historyQuarantining}
                                disabled={enterpriseAutoStatus?.config?.enabled || !historyAudit || (
                                    (historyAudit?.suspicious_auto_receipt_count ?? 0) === 0 &&
                                    (historyAudit?.missing_price_receipt_count ?? 0) === 0
                                )}>Поместить проблемы в карантин</Button>
                        </Popconfirm>
                        <Popconfirm
                            title="Подготовить 50 исторических документов?"
                            description="Создаст события EnterpriseData без отправки в УНФ. Очередь CommerceML не затрагивается."
                            onConfirm={() => { void handleHistoryBackfill(); }}
                        >
                            <Button loading={historyBackfilling}
                                disabled={enterpriseAutoStatus?.config?.enabled}>Подготовить следующую партию</Button>
                        </Popconfirm>
                    </Space>
                    {historyAudit && (
                        <Descriptions size="small" column={1} style={{ marginTop: 16 }}
                            items={[
                                { key: 'receipts', label: 'Проведённые поступления', children: `${historyAudit.posted_receipts?.count ?? 0}; без события: ${historyAudit.posted_receipts?.without_event ?? 0}` },
                                { key: 'shipments', label: 'Проведённые реализации', children: `${historyAudit.posted_shipments?.count ?? 0}; без события: ${historyAudit.posted_shipments?.without_event ?? 0}` },
                                { key: 'customerOrders', label: 'Заказы клиентов', children: `${historyAudit.additional_documents?.customer_orders?.count ?? 0}; без события: ${historyAudit.additional_documents?.customer_orders?.without_event ?? 0}` },
                                { key: 'supplierOrders', label: 'Заказы поставщикам', children: `${historyAudit.additional_documents?.supplier_orders?.count ?? 0}; без события: ${historyAudit.additional_documents?.supplier_orders?.without_event ?? 0}` },
                                { key: 'returns', label: 'Возвраты', children: `${(historyAudit.additional_documents?.customer_returns?.count ?? 0) + (historyAudit.additional_documents?.supplier_returns?.count ?? 0)}; без события: ${(historyAudit.additional_documents?.customer_returns?.without_event ?? 0) + (historyAudit.additional_documents?.supplier_returns?.without_event ?? 0)}` },
                                { key: 'stockDocuments', label: 'Складские корректировки', children: `${historyAudit.additional_documents?.stock_documents?.count ?? 0}; без события: ${historyAudit.additional_documents?.stock_documents?.without_event ?? 0}` },
                                { key: 'dates', label: 'Период', children: `${historyAudit.posted_receipts?.first_date || '—'} — ${historyAudit.posted_shipments?.last_date || '—'}` },
                                { key: 'contracts', label: 'Поставщики без договора УНФ', children: historyAudit.providers_missing_contract?.length ?? 0 },
                                { key: 'quantity', label: 'Авто-черновики с превышением заказа более чем в 10 раз', children: historyAudit.suspicious_auto_receipt_count ?? historyAudit.suspicious_auto_receipts?.length ?? 0 },
                                { key: 'prices', label: 'Поступления с нулевой или отсутствующей ценой', children: historyAudit.missing_price_receipt_count ?? historyAudit.missing_price_receipts?.length ?? 0 },
                                { key: 'quarantine', label: 'В карантине обмена', children: historyAudit.quarantined_event_count ?? 0 },
                            ]} />
                    )}
                    <Card size="small" title="Начальные остатки основного склада" style={{ marginTop: 16 }}>
                        <Space wrap>
                            <DatePicker value={openingDate} onChange={(v) => v && setOpeningDate(v)}
                                format="DD.MM.YYYY" allowClear={false} />
                            <Button loading={openingLoading} onClick={handleOpeningPreview}>Собрать предпросмотр</Button>
                            <Popconfirm
                                title="Создать документ оприходования и поставить в очередь 1С?"
                                description="Остатки в нашей системе не изменятся. Документ создаётся один раз."
                                okText="Создать" cancelText="Отмена"
                                onConfirm={handleOpeningCreate}
                                disabled={!openingPreview || openingPreview.existing_document_id}
                            >
                                <Button type="primary" loading={openingCreating}
                                    disabled={!openingPreview || !!openingPreview.existing_document_id}>
                                    Выгрузить остатки в 1С
                                </Button>
                            </Popconfirm>
                        </Space>
                        {openingPreview && (
                            <Descriptions size="small" column={2} style={{ marginTop: 12 }}
                                items={[
                                    { key: 'wh', label: 'Склад', children: openingPreview.warehouse?.name },
                                    { key: 'pos', label: 'Позиций', children: openingPreview.positions },
                                    { key: 'lines', label: 'Строк документа', children: openingPreview.lines },
                                    { key: 'qty', label: 'Штук', children: openingPreview.quantity },
                                    { key: 'amt', label: 'Сумма по себестоимости, ₽', children: openingPreview.amount },
                                    { key: 'gtd', label: 'Строк с ГТД', children: openingPreview.lines_with_gtd },
                                    { key: 'nocost', label: 'Штук без себестоимости', children: openingPreview.quantity_without_cost },
                                    { key: 'short', label: 'Позиций, где партий меньше остатка', children: openingPreview.positions_lots_short },
                                    { key: 'over', label: 'Позиций, где партий больше остатка', children: openingPreview.positions_lots_over },
                                ]} />
                        )}
                        {openingPreview?.existing_document_id && (
                            <Alert showIcon type="info" style={{ marginTop: 12 }}
                                message={`Документ остатков уже создан (№${openingPreview.existing_document_id}); повторно выгружать нельзя`} />
                        )}
                    </Card>
                    {enterpriseExcluded.length > 0 && (
                        <Table size="small" tableLayout="fixed" style={{ marginTop: 12 }}
                            rowKey="id" dataSource={enterpriseExcluded}
                            pagination={{ pageSize: 10 }}
                            title={() => `Карантин EnterpriseData: ${enterpriseExcluded.length}`}
                            columns={[
                                { title: 'Событие', dataIndex: 'id', width: '10%' },
                                { title: 'Документ', width: '24%', render: (_, row) => (
                                    <OneCCompactText value={`${ENTITY_LABELS[row.entity_type] || row.entity_type} №${row.entity_id}`} />
                                ) },
                                { title: 'Причина', dataIndex: 'ed_exclusion_reason', width: '54%',
                                    render: (value, row) => <OneCCompactText value={value} title={`Карантин события №${row.id}`} /> },
                                { title: 'Действие', width: '12%', render: (_, row) => (
                                    <Tooltip title="Вернуть после исправления">
                                        <Button size="small" icon={<UndoOutlined />} aria-label="Вернуть после исправления"
                                            loading={restoringEnterpriseId === row.id}
                                            onClick={() => handleEnterpriseRestore(row.id)}>Вернуть</Button>
                                    </Tooltip>
                                ) },
                            ]} />
                    )}
                    {(historyAudit?.suspicious_auto_receipts || []).length > 0 && (
                        <Alert showIcon type="error" style={{ marginTop: 12 }}
                            message="Проверьте подозрительные исторические поступления"
                            description="Автоотправка этих документов заблокирована до исправления данных." />
                    )}
                    {(historyAudit?.suspicious_auto_receipts || []).length > 0 && (
                        <Table size="small" tableLayout="fixed" style={{ marginTop: 12 }}
                            rowKey="receipt_id" dataSource={historyAudit.suspicious_auto_receipts}
                            pagination={{ pageSize: 10 }}
                            columns={[
                                { title: 'Поступление', dataIndex: 'receipt_id', render: (id) => <Link to={`/documents/incoming?openId=${id}`}>№{id}</Link> },
                                { title: 'Поставщик', dataIndex: 'provider',
                                    render: (value) => <OneCCompactText value={value} /> },
                                { title: 'Заказ поставщику', dataIndex: 'supplier_order_id' },
                                { title: 'Получено, шт.', dataIndex: 'received_quantity' },
                                { title: 'Заказано, шт.', dataIndex: 'ordered_quantity' },
                            ]} />
                    )}
                    {(historyAudit?.missing_price_receipts || []).length > 0 && (
                        <Alert showIcon type="warning" style={{ marginTop: 12 }}
                            message="Поступления без цены поставщика не будут переданы автоматически"
                            description={`Показаны первые ${historyAudit.missing_price_receipts.length} из ${historyAudit.missing_price_receipt_count ?? historyAudit.missing_price_receipts.length}. Уточните цену по документу поставщика.`} />
                    )}
                    {(historyAudit?.missing_price_receipts || []).length > 0 && (
                        <Table size="small" tableLayout="fixed" style={{ marginTop: 12 }}
                            rowKey="receipt_id" dataSource={historyAudit.missing_price_receipts}
                            pagination={{ pageSize: 10 }}
                            columns={[
                                { title: 'Поступление', dataIndex: 'receipt_id', render: (id) => <Link to={`/documents/incoming?openId=${id}`}>№{id}</Link> },
                                { title: 'Поставщик', dataIndex: 'provider',
                                    render: (value) => <OneCCompactText value={value} /> },
                                { title: 'Строк без цены', dataIndex: 'items' },
                            ]} />
                    )}
                    {(historyAudit?.providers_placeholder_contract || []).length > 0 && (
                        <Paragraph type="warning">
                            Договор-заглушка, заменить до боевого режима ({historyAudit.providers_placeholder_contract.length}):{' '}
                            {historyAudit.providers_placeholder_contract.slice(0, 10).map((item) => item.name).join(', ')}
                            {historyAudit.providers_placeholder_contract.length > 10 ? '…' : ''}
                        </Paragraph>
                    )}
                    {(historyAudit?.providers_missing_contract || []).length > 0 && (
                        <Paragraph type="warning">
                            Нет договора: {historyAudit.providers_missing_contract.slice(0, 10).map((item) => `${item.name} (${item.posted_receipts})`).join(', ')}
                            {historyAudit.providers_missing_contract.length > 10 ? '…' : ''}
                        </Paragraph>
                    )}
                </Card>
                <Card
                    title="Отдельный канал: «Обмен с сайтом» (CommerceML)"
                    extra={
                        <Button
                            icon={<ReloadOutlined />}
                            loading={statusLoading}
                            onClick={loadStatus}
                        >
                            Обновить
                        </Button>
                    }
                >
                    {status && !status.configured ? (
                        <Alert
                            type="warning"
                            showIcon
                            style={{ marginBottom: 16 }}
                            message="Обмен не настроен"
                            description="Задайте переменные окружения ONE_C_EXCHANGE_LOGIN и ONE_C_EXCHANGE_PASSWORD на сервере и перезапустите приложение."
                        />
                    ) : null}
                    <Row gutter={[16, 16]}>
                        <Col xs={12} md={6}>
                            <Statistic
                                title="Ожидают выгрузки"
                                value={status?.pending_shipments ?? '—'}
                            />
                        </Col>
                        <Col xs={12} md={6}>
                            <Statistic
                                title="Выгружено в 1С"
                                value={status?.synced_shipments ?? '—'}
                            />
                        </Col>
                        <Col xs={12} md={6}>
                            <Statistic
                                title="Передано, ждёт ответа"
                                value={status?.in_flight_events ?? '—'}
                            />
                        </Col>
                        <Col xs={12} md={6}>
                            <Statistic
                                title="Ошибок обмена"
                                value={status?.error_events ?? '—'}
                                valueStyle={status?.error_events ? { color: '#cf1322' } : undefined}
                            />
                        </Col>
                    </Row>
                    {status?.active_batch_uid ? (
                        <Alert
                            type="info"
                            showIcon
                            style={{ marginTop: 16 }}
                            message="1С получила пакет, ожидается подтверждение"
                            description={
                                <Text copyable>{status.active_batch_uid}</Text>
                            }
                        />
                    ) : null}
                    <Descriptions
                        column={1}
                        size="small"
                        style={{ marginTop: 16 }}
                        items={[
                            {
                                key: 'url',
                                label: 'Адрес сайта в настройках 1С',
                                children: <Text copyable>{exchangeUrl}</Text>,
                            },
                            {
                                key: 'login',
                                label: 'Логин',
                                children: status?.login || '—',
                            },
                        ]}
                    />
                    <Paragraph type="secondary" style={{ marginTop: 12 }}>
                        Этот канал отдаёт отгрузки в формате CommerceML как заказы.
                        Он не передаёт корректировки реализации и не заменяет
                        обмен EnterpriseData с вашей УНФ. Адрес приведён только
                        для существующей настройки «Обмен с сайтом».
                    </Paragraph>
                </Card>

                <OneCODataReconciliation />

                <Card title="Единая карточка обмена">
                    <Alert showIcon type="info" style={{ marginBottom: 16 }}
                        message="Один документ — три независимых состояния"
                        description="Здесь отдельно видны состояние документа в DragonZap, учётный номер и проведение в УНФ, а также юридический документооборот в Диадоке." />
                    <Table
                        rowKey={(row) => `${row.entity_type}:${row.entity_id}`}
                        size="small"
                        columns={exchangeCardColumns}
                        dataSource={exchangeCards}
                        pagination={{ pageSize: 15, showSizeChanger: false }}
                        tableLayout="fixed"
                    />
                </Card>

                <Card title="Очередь JSON API и техническая история обмена">
                    <Alert showIcon type="info" style={{ marginBottom: 16 }}
                        message="Событие в очереди ещё не означает загрузку в УНФ"
                        description="Очередь JSON работает отдельно от штатной синхронизации. Реализации, заказы и поступления проверяем через EnterpriseData; корректировки через этот узел УНФ не принимаются." />
                    <Tabs
                        items={[
                            {
                                key: 'events',
                                label: `События (${events.length})`,
                                children: (
                                    <Table
                                        rowKey="id"
                                        size="small"
                                        columns={eventColumns}
                                        dataSource={events}
                                        pagination={{ pageSize: 15, showSizeChanger: false }}
                                        tableLayout="fixed"
                                    />
                                ),
                            },
                            {
                                key: 'batches',
                                label: `Пакеты (${batches.length})`,
                                children: (
                                    <Table
                                        rowKey="id"
                                        size="small"
                                        columns={batchColumns}
                                        dataSource={batches}
                                        pagination={{ pageSize: 10, showSizeChanger: false }}
                                        tableLayout="fixed"
                                    />
                                ),
                            },
                        ]}
                    />
                </Card>

                <Card title="Ручные выгрузки для бухгалтерии">
                    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                        <Space wrap align="center">
                            <Text>Период:</Text>
                            <RangePicker
                                value={period}
                                format="DD.MM.YYYY"
                                onChange={(value) => setPeriod(value)}
                                allowClear={false}
                            />
                        </Space>
                        <Space wrap>
                            {exportButtons.map((item) => (
                                <Button
                                    key={item.key}
                                    icon={
                                        item.key === 'shipments-xml'
                                            ? <DownloadOutlined />
                                            : <FileExcelOutlined />
                                    }
                                    loading={downloadingKey === item.key}
                                    onClick={() =>
                                        handleDownload(
                                            item.key,
                                            item.path,
                                            item.filename,
                                            item.withPeriod
                                        )
                                    }
                                >
                                    {item.label}
                                </Button>
                            ))}
                        </Space>
                        <Paragraph type="secondary" style={{ marginBottom: 0 }}>
                            Excel-файлы можно загрузить в 1С типовой
                            обработкой «Загрузка данных из табличного
                            документа». Выгрузки «Реализации» и «Поступления»
                            учитывают выбранный период; контрагенты и
                            номенклатура выгружаются целиком.
                        </Paragraph>
                        <Popconfirm
                            title="Вернуть отгрузки периода в очередь?"
                            description="Все выгруженные отгрузки выбранного периода снова уйдут в 1С при следующем обмене."
                            okText="Вернуть"
                            cancelText="Отмена"
                            onConfirm={handleReset}
                        >
                            <Button
                                icon={<UndoOutlined />}
                                loading={resetting}
                                danger
                            >
                                Вернуть период в очередь выгрузки
                            </Button>
                        </Popconfirm>
                    </Space>
                </Card>
                <Card title="История продаж из 1С (разовая загрузка)">
                    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                        <Row gutter={[16, 16]}>
                            <Col xs={12} md={6}>
                                <Statistic
                                    title="Строк загружено"
                                    value={salesSummary?.rows ?? 0}
                                />
                            </Col>
                            <Col xs={12} md={6}>
                                <Statistic
                                    title="Уникальных артикулов"
                                    value={salesSummary?.unique_oems ?? 0}
                                />
                            </Col>
                            <Col xs={12} md={6}>
                                <Statistic
                                    title="Период"
                                    value={
                                        salesSummary?.period_from
                                            ? `${dayjs(salesSummary.period_from).format('MM.YYYY')} — ${dayjs(salesSummary.period_to).format('MM.YYYY')}`
                                            : '—'
                                    }
                                />
                            </Col>
                            <Col xs={12} md={6}>
                                <Statistic
                                    title="Всего продано, шт"
                                    value={salesSummary?.total_quantity ?? 0}
                                />
                            </Col>
                        </Row>
                        <Upload
                            accept=".xlsx,.xls"
                            showUploadList={false}
                            customRequest={async ({ file, onSuccess, onError }) => {
                                setSalesUploading(true);
                                try {
                                    const formData = new FormData();
                                    formData.append('file', file);
                                    const { data } = await importSalesHistory(formData);
                                    message.success(
                                        `Загружено: новых ${data.created}, обновлено ${data.updated}, пропущено ${data.skipped}`
                                    );
                                    onSuccess(data);
                                    await loadStatus();
                                } catch (err) {
                                    message.error(
                                        describeApiError(err, 'Не удалось загрузить файл')
                                    );
                                    onError(err);
                                } finally {
                                    setSalesUploading(false);
                                }
                            }}
                        >
                            <Button
                                icon={<UploadOutlined />}
                                loading={salesUploading}
                            >
                                Загрузить Excel из 1С
                            </Button>
                        </Upload>
                        <Paragraph type="secondary" style={{ marginBottom: 0 }}>
                            Выгрузите из 1С отчёт по продажам за 5 лет с
                            колонками: Период (месяц/дата), Артикул, Бренд,
                            Количество, Выручка (необязательно). Повторная
                            загрузка того же периода безопасна — данные
                            обновятся, а не задвоятся. История используется
                            аналитикой и прогнозом спроса.
                        </Paragraph>
                    </Space>
                </Card>
            </Space>
        </div>
    );
};

export default OneCExchangePage;
