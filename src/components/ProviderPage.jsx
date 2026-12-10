// src/components/ProviderPage.jsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    useNavigate,
    useParams,
    useSearchParams,
} from "react-router-dom";
import {
    Card,
    Form,
    Input,
    Button,
    message,
    Spin,
    Divider,
    Space,
    Select,
    InputNumber,
    Typography,
    Table,
    Tag,
    Tooltip,
    Modal,
    Popconfirm,
    Upload,
    Switch,
    Radio,
    Alert,
    Tabs,
} from "antd";
import {
    SaveOutlined,
    PlusOutlined,
    EditOutlined,
    DeleteOutlined,
    ArrowLeftOutlined,
    LinkOutlined,
    SwapOutlined,
    UploadOutlined,
    CloudDownloadOutlined,
    DownloadOutlined,
    CheckCircleOutlined,
    CloseCircleOutlined,
} from "@ant-design/icons";

import {
    getProviderFullById,
    getAllProviders,
    createProvider,
    updateProvider,
    deleteProviderApi,
    createProviderConfig,
    updateProviderConfig,
    deleteProviderConfig,
    createAbbreviation,
    updateAbbreviation,
    deleteAbbreviation,
    createProviderExternalReference,
    updateProviderExternalReference,
    deleteProviderExternalReference,
    mergeProviderInto,
    downloadProviderPricelist,
    uploadProviderPricelist,
    parseProviderExcludePositions,
    createSupplierResponseConfig,
    updateSupplierResponseConfig,
    deleteSupplierResponseConfig,
    checkSupplierResponseConfigNow,
    classifySupplierResponseMessage,
    getSupplierResponseImportErrors,
    getSupplierResponseMessages,
    retrySupplierResponseImportErrors,
    retrySupplierResponseMessage,
    getProviderPricelistReviews,
    downloadProviderPricelistReview,
    approveProviderPricelistReview,
    rejectProviderPricelistReview,
    getProviderIntakeProblems,
    getProviderInventoryRoleRules,
    createProviderInventoryRoleRule,
    updateProviderInventoryRoleRule,
    deleteProviderInventoryRoleRule,
} from "../api/providers";
import { searchAutopartsByOem } from "../api/autoparts";
import { updateCustomerPricelistSource } from "../api/customers";
import { getCanonicalBrands } from "../api/brands";
import { getEmailAccounts } from "../api/emailAccounts";
import { getPriceStaleAlerts } from "../api/settings";
import { getWarehouses } from "../api/storage";
import { formatMoscow } from '../utils/time';
import useAuth from '../context/useAuth';
import ProviderPricelistAnalyticsSection from "./ProviderPricelistAnalyticsSection";
import ProviderPricelistExplorer from "./ProviderPricelistExplorer";
import DiadocBindingCard from './DiadocBindingCard';
import ClientContractsSection from './ClientContractsSection';

const { Title, Text } = Typography;
const providerPriceTypeOptions = [
    { value: "Wholesale", label: "Цена с НДС" },
    { value: "Retail", label: "Цена без НДС" },
    { value: "Cash", label: "Цена за наличные" },
];

const deriveVatPayerFromPriceType = (typePrice) => typePrice === "Wholesale";

// Ставки НДС поставщика: 0 — работает без НДС. Остальные ставки задаются
// явно, поэтому признак плательщика НДС выводится из выбранной ставки.
const PROVIDER_VAT_RATE_OPTIONS = [
    { value: 0, label: "Без НДС" },
    { value: 5, label: "5%" },
    { value: 7, label: "7%" },
    { value: 10, label: "10%" },
    { value: 22, label: "22%" },
];

const normalizeProviderVatRate = (value, typePrice) => {
    if (value === null || value === undefined || value === "") {
        return deriveVatPayerFromPriceType(typePrice) ? 22 : 0;
    }
    const rate = Number(value);
    return Number.isFinite(rate) ? rate : 0;
};

const providerVatRateOptions = (current) =>
    current !== null && current !== undefined &&
    !PROVIDER_VAT_RATE_OPTIONS.some((option) => option.value === Number(current))
        ? [...PROVIDER_VAT_RATE_OPTIONS, { value: Number(current), label: `${Number(current)}%` }]
        : PROVIDER_VAT_RATE_OPTIONS;

// Доля округлённых остатков, выше которой это уже не дробные остатки
// поставщика, а перепутанные колонки цены и количества. Совпадает с
// порогом на бэкенде (QUANTITY_ROUNDED_SHARE_LIMIT).
const QUANTITY_ROUNDED_SHARE_LIMIT = 0.1;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEmailTags = (values = [], pendingValue = "") => [
    ...new Set(
        [...values, pendingValue]
            .map((email) => String(email || "").trim().toLowerCase())
            .filter(Boolean)
    ),
];

const formatApiErrorDetail = (detail, fallback) => {
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail)) {
        const messages = detail
            .map((item) => item?.msg || item?.message)
            .filter(Boolean);
        if (messages.length) return messages.join("; ");
    }
    if (detail && typeof detail === "object") {
        return detail.msg || detail.message || fallback;
    }
    return fallback;
};

// Итог загрузки прайса. Массовое округление остатков показываем
// предупреждением: раньше такая подмена колонок просто срывала загрузку
// молча, и поставщик выпадал из обновлений на месяцы.
const reportPricelistStats = (stats, prefix) => {
    const summary =
        `${prefix} Строк: ${stats.rows_total}, ` +
        `после очистки: ${stats.rows_clean}, ` +
        `после дедупликации: ${stats.rows_deduplicated}`;
    const checked = Number(stats.quantity_rows_checked) || 0;
    const rounded = Number(stats.rows_quantity_rounded) || 0;
    if (checked > 0 && rounded / checked >= QUANTITY_ROUNDED_SHARE_LIMIT) {
        message.warning({
            content:
                `${summary}. Дробных остатков ${rounded} из ${checked} ` +
                `(${Math.round((rounded / checked) * 100)}%) — они округлены. ` +
                `Проверьте колонки цены и количества в конфигурации.`,
            duration: 12,
        });
        return;
    }
    message.success(summary);
};

const deliveryMethodOptions = [
    { value: "Delivered", label: "Привозят" },
    { value: "Self pickup", label: "Забираем сами" },
    { value: "Courier foot", label: "Курьер пеший" },
    { value: "Courier car", label: "Курьер авто" },
];

const inventoryPolicyOptions = [
    {
        value: "original_goods",
        label: "Обычный товар",
    },
    {
        value: "dragonzap_material",
        label: "Всегда материал DragonZap",
    },
    {
        value: "mixed",
        label: "Смешанный поставщик",
    },
];

const inventoryRoleOptions = [
    { value: "original_good", label: "Обычный товар" },
    { value: "dragonzap_material", label: "Материал DragonZap" },
];

const supplierResponseMessageTypeOptions = [
    { value: "UNKNOWN", label: "Не определено" },
    { value: "IMPORT_ERROR", label: "Ошибка импорта" },
    { value: "RESPONSE_FILE", label: "Файл-ответ" },
    { value: "TEXT_RESPONSE", label: "Текстовый ответ" },
    { value: "SHIPPING_DOC", label: "Документ УПД/накладная" },
    { value: "STATUS", label: "Статусное письмо" },
    { value: "IGNORED", label: "Служебное / игнор" },
    { value: "RETRY_PENDING", label: "Ожидает перепроверки" },
];

const externalSourceOptions = [
    { value: "DRAGONZAP", label: "DRAGONZAP" },
    { value: "DIADOC_COUNTERAGENT_BOX", label: "DIADOC_COUNTERAGENT_BOX" },
    { value: "DIADOC_BOX", label: "DIADOC_BOX" },
];

// popupProviderId — карточка открыта в окне поверх другой страницы (например,
// из документа поступления): адрес браузера не трогаем, вкладка хранится
// локально, удаление поставщика скрыто. Окно рендерится прямо в приложении, а не
// в iframe: iframe заново грузил весь сайт и стили antd при каждом открытии.
const ProviderPage = ({ popupProviderId = null, onClose = null }) => {
    const { user } = useAuth();
    const { providerId: routeProviderId } = useParams();
    const providerIdParam = popupProviderId != null ? String(popupProviderId) : routeProviderId;
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const isPopup = popupProviderId != null;
    const embedded = isPopup || searchParams.get('embedded') === '1';
    const leavePage = () => {
        if (isPopup) onClose?.();
        else navigate("/providers");
    };
    const [providerFormTab, setProviderFormTab] = useState("main");
    const [popupPageTab, setPopupPageTab] = useState("main");
    const urlPageTab = ["main", "prices", "responses", "rules"].includes(
        searchParams.get("tab")
    )
        ? searchParams.get("tab")
        : (searchParams.get("pricelist_review") ? "prices" : "main");
    const pageTab = isPopup ? popupPageTab : urlPageTab;
    const handlePageTabChange = (key) => {
        if (isPopup) {
            setPopupPageTab(key);
            return;
        }
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            next.set("tab", key);
            return next;
        }, { replace: true });
    };
    const pricelistReviewsCardRef = useRef(null);

    const isNew = !providerIdParam || providerIdParam.toLowerCase() === "create";
    const providerId = !isNew ? Number(providerIdParam) : null;

    const [loading, setLoading] = useState(!isNew);
    const [downloading, setDownloading] = useState({});

    const [saving, setSaving] = useState(false);
    const [providerData, setProviderData] = useState(null);
    const [alertsLoading, setAlertsLoading] = useState(false);
    const [staleAlerts, setStaleAlerts] = useState([]);
    const [priceInEmailAccounts, setPriceInEmailAccounts] = useState([]);
    const [responseEmailAccounts, setResponseEmailAccounts] = useState([]);
    const [analyticsRefreshKey, setAnalyticsRefreshKey] = useState(0);
    const [pricelistReviews, setPricelistReviews] = useState([]);
    const [pricelistReviewsLoading, setPricelistReviewsLoading] = useState(false);
    const [pricelistReviewActionId, setPricelistReviewActionId] = useState(null);
    const [expandedPricelistReviewIds, setExpandedPricelistReviewIds] = useState([]);
    const [rejectReview, setRejectReview] = useState(null);
    const [rejectReason, setRejectReason] = useState("");
    const [intakeProblems, setIntakeProblems] = useState([]);
    const [inventoryRules, setInventoryRules] = useState([]);
    const [inventoryRulesLoading, setInventoryRulesLoading] = useState(false);
    const [inventoryRuleModalOpen, setInventoryRuleModalOpen] = useState(false);
    const [editingInventoryRule, setEditingInventoryRule] = useState(null);
    const [inventoryRuleSaving, setInventoryRuleSaving] = useState(false);
    const [autopartOptions, setAutopartOptions] = useState([]);
    const [autopartSearching, setAutopartSearching] = useState(false);
    const inventoryRuleSearchTimer = useRef(null);
    const [excludeAutopartOptions, setExcludeAutopartOptions] = useState([]);
    const [excludeAutopartSearching, setExcludeAutopartSearching] = useState(false);
    const excludeAutopartSearchTimer = useRef(null);
    const hasRunningPricelistReview = pricelistReviews.some(
        (review) => ['queued', 'processing'].includes(review.status)
    );

    const [configModalVisible, setConfigModalVisible] = useState(false);
    const [editingConfig, setEditingConfig] = useState(null);
    const [pendingOrderEmail, setPendingOrderEmail] = useState("");

    const [abbrModalVisible, setAbbrModalVisible] = useState(false);
    const [editingAbbr, setEditingAbbr] = useState(null);
    const [externalRefModalVisible, setExternalRefModalVisible] = useState(false);
    const [editingExternalRef, setEditingExternalRef] = useState(null);
    const [externalRefSaving, setExternalRefSaving] = useState(false);
    const [mergeModalVisible, setMergeModalVisible] = useState(false);
    const [mergeCandidatesLoading, setMergeCandidatesLoading] = useState(false);
    const [mergeCandidates, setMergeCandidates] = useState([]);
    const [mergeSaving, setMergeSaving] = useState(false);

    const [uploadModalVisible, setUploadModalVisible] = useState(false);
    const [uploadingForConfigId, setUploadingForConfigId] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [configSaving, setConfigSaving] = useState(false);
    const [responseConfigModalVisible, setResponseConfigModalVisible] = useState(false);
    const [editingResponseConfig, setEditingResponseConfig] = useState(null);
    const [responseConfigSaving, setResponseConfigSaving] = useState(false);
    const [checkingResponseConfigId, setCheckingResponseConfigId] = useState(null);
    const [responseImportErrorsLoading, setResponseImportErrorsLoading] = useState(false);
    const [responseImportErrorsRetrying, setResponseImportErrorsRetrying] = useState(false);
    const [responseImportErrors, setResponseImportErrors] = useState([]);
    const [responseMessagesLoading, setResponseMessagesLoading] = useState(false);
    const [responseMessages, setResponseMessages] = useState([]);
    const [responseMessageActionLoadingById, setResponseMessageActionLoadingById] = useState({});
    const [sourceUsageModalVisible, setSourceUsageModalVisible] = useState(false);
    const [editingSourceUsage, setEditingSourceUsage] = useState(null);
    const [sourceUsageSaving, setSourceUsageSaving] = useState(false);
    const [markupBrandOptions, setMarkupBrandOptions] = useState([]);
    const [markupBrandLoading, setMarkupBrandLoading] = useState(false);
    const [warehouseOptions, setWarehouseOptions] = useState([]);
    const [uploadForm] = Form.useForm();
    const [sourceUsageForm] = Form.useForm();
    const [configNumberingFromOne, setConfigNumberingFromOne] = useState(true);
    const [uploadNumberingFromOne, setUploadNumberingFromOne] = useState(true);
    const [excludeUploading, setExcludeUploading] = useState(false);

    const [providerForm] = Form.useForm();
    const watchedVatRate = Form.useWatch("vat_rate", providerForm);
    // Основной договор из списка договоров дублируем в поля формы, иначе
    // сохранение карточки затрёт его старыми значениями.
    const syncMainContractToForm = useCallback((contract) => {
        providerForm.setFieldsValue({
            one_c_contract_name: contract.name || null,
            one_c_contract_number: contract.number,
            one_c_contract_date: contract.contract_date || null,
            one_c_contract_guid: contract.one_c_guid || null,
        });
    }, [providerForm]);
    const [configForm] = Form.useForm();
    const [responseConfigForm] = Form.useForm();
    const [abbrForm] = Form.useForm();
    const [externalRefForm] = Form.useForm();
    const [mergeForm] = Form.useForm();
    const [inventoryRuleForm] = Form.useForm();

    const refreshAnalytics = () => {
        setAnalyticsRefreshKey((prev) => prev + 1);
    };

    const refreshProviderData = async () => {
        if (!providerId) return null;
        const { data } = await getProviderFullById(providerId);
        setProviderData(data);
        refreshAnalytics();
        return data;
    };

    // Причины, по которым конфигурации остались без прайса. Молчащую
    // конфигурацию иначе не отличить от той, которой просто не пришло
    // письмо: прайс Кунцево так не обновлялся четыре с половиной месяца.
    const loadIntakeProblems = useCallback(async () => {
        if (!providerId) {
            setIntakeProblems([]);
            return;
        }
        try {
            const { data } = await getProviderIntakeProblems(providerId);
            setIntakeProblems(data || []);
        } catch (err) {
            // Диагностика вспомогательная — из-за неё карточку не ломаем.
            console.error("Не удалось загрузить причины загрузки прайсов", err);
            setIntakeProblems([]);
        }
    }, [providerId]);

    useEffect(() => {
        if (!isNew && providerId) {
            loadIntakeProblems();
        }
    }, [isNew, providerId, loadIntakeProblems]);

    const loadInventoryRules = useCallback(async () => {
        if (!providerId) return;
        setInventoryRulesLoading(true);
        try {
            const { data } = await getProviderInventoryRoleRules(providerId);
            setInventoryRules(data || []);
        } catch (err) {
            message.error(
                err?.response?.data?.detail
                || "Не удалось загрузить правила складской роли"
            );
        } finally {
            setInventoryRulesLoading(false);
        }
    }, [providerId]);

    useEffect(() => {
        if (!isNew && providerId) {
            loadInventoryRules();
        }
        return () => {
            if (inventoryRuleSearchTimer.current) {
                clearTimeout(inventoryRuleSearchTimer.current);
            }
            if (excludeAutopartSearchTimer.current) {
                clearTimeout(excludeAutopartSearchTimer.current);
            }
        };
    }, [isNew, providerId, loadInventoryRules]);

    const loadPricelistReviews = async () => {
        if (!providerId || user?.role !== 'admin') {
            setPricelistReviews([]);
            return;
        }
        setPricelistReviewsLoading(true);
        try {
            const { data } = await getProviderPricelistReviews(providerId);
            setPricelistReviews(data || []);
        } catch (err) {
            setPricelistReviews([]);
            message.error(
                err?.response?.data?.detail
                || "Не удалось загрузить очередь проверки прайсов"
            );
        } finally {
            setPricelistReviewsLoading(false);
        }
    };

    const dayOptions = [
        { label: 'Пн', value: 'mon' },
        { label: 'Вт', value: 'tue' },
        { label: 'Ср', value: 'wed' },
        { label: 'Чт', value: 'thu' },
        { label: 'Пт', value: 'fri' },
        { label: 'Сб', value: 'sat' },
        { label: 'Вс', value: 'sun' },
    ];
    const timeOptions = Array.from({ length: 24 * 12 }, (_, i) => {
        const hour = String(Math.floor(i / 12)).padStart(2, '0');
        const minute = String((i % 12) * 5).padStart(2, '0');
        return { label: `${hour}:${minute}`, value: `${hour}:${minute}` };
    });

    const adjustForDisplay = (value, useFromOne) => {
        if (value === null || value === undefined || value === "") return value;
        const num = Number(value);
        if (Number.isNaN(num)) return value;
        return useFromOne ? num + 1 : num;
    };

    const adjustForPayload = (value, useFromOne) => {
        if (value === null || value === undefined || value === "") return value;
        const num = Number(value);
        if (Number.isNaN(num)) return value;
        return useFromOne ? Math.max(num - 1, 0) : num;
    };

    const normalizeExcludeItem = (item) => {
        const brand = String(item?.brand ?? "").trim();
        const oem = String(item?.oem ?? "").trim();
        const name = String(item?.name ?? "").trim();
        const numericId = Number(item?.autopart_id);
        return {
            ...(Number.isInteger(numericId) && numericId > 0
                ? { autopart_id: numericId }
                : {}),
            brand,
            oem,
            name,
        };
    };

    const excludeOptionFromItem = (item) => {
        const normalized = normalizeExcludeItem(item);
        const value = normalized.autopart_id
            || `legacy:${normalized.brand}:${normalized.oem}`;
        return {
            value,
            label: [normalized.oem, normalized.brand, normalized.name]
                .filter(Boolean)
                .join(" · "),
            part: normalized,
        };
    };

    const mergeExcludeItems = (currentItems, newItems) => {
        const map = new Map();
        [...currentItems, ...newItems].forEach((item) => {
            const normalized = normalizeExcludeItem(item);
            if (!normalized.brand || !normalized.oem) return;
            const key = `${normalized.brand.toUpperCase()}|${normalized.oem.toUpperCase()}`;
            map.set(key, normalized);
        });
        return Array.from(map.values());
    };

    const mergeExcludeOptions = (items) => {
        const options = items.map(excludeOptionFromItem);
        setExcludeAutopartOptions((current) => {
            const map = new Map(current.map((option) => [option.value, option]));
            options.forEach((option) => map.set(option.value, option));
            return Array.from(map.values());
        });
    };

    const parseStringList = (value) => String(value || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

    const parseSenderEmails = (value) => {
        const seen = new Set();
        return parseStringList(value)
            .map((email) => email.toLowerCase())
            .filter((email) => {
                if (seen.has(email)) return false;
                seen.add(email);
                return true;
            });
    };

    const supplierResponseMessageTypeLabel = (value) => {
        const found = supplierResponseMessageTypeOptions.find(
            (item) => item.value === value
        );
        return found?.label || value || "Не определено";
    };

    const supplierResponseMessageTypeColor = (value) => {
        if (value === "IMPORT_ERROR") return "red";
        if (value === "RESPONSE_FILE") return "blue";
        if (value === "TEXT_RESPONSE") return "cyan";
        if (value === "SHIPPING_DOC") return "green";
        if (value === "STATUS") return "orange";
        if (value === "IGNORED") return "default";
        if (value === "RETRY_PENDING") return "purple";
        return "default";
    };

    const formatSuggestionConfidence = (value) => {
        const number = Number(value);
        if (Number.isNaN(number)) return null;
        const pct = Math.round(Math.max(0, Math.min(1, number)) * 100);
        return `${pct}%`;
    };

    const handleExcludeUpload = async (file) => {
        if (!file) return;
        setExcludeUploading(true);
        try {
            const { data } = await parseProviderExcludePositions(file);
            const existing = configForm.getFieldValue("exclude_positions") || [];
            const merged = mergeExcludeItems(existing, data?.items || []);
            mergeExcludeOptions(merged);
            configForm.setFieldsValue({ exclude_positions: merged });
            message.success("Список исключений обновлен");
        } catch (err) {
            message.error(err?.response?.data?.detail || "Ошибка загрузки файла исключений");
        } finally {
            setExcludeUploading(false);
        }
    };

    const handleExcludeAutopartSearch = (value) => {
        if (excludeAutopartSearchTimer.current) {
            clearTimeout(excludeAutopartSearchTimer.current);
        }
        const query = String(value || "").trim();
        if (query.length < 2) return;
        excludeAutopartSearchTimer.current = setTimeout(async () => {
            setExcludeAutopartSearching(true);
            try {
                const { data } = await searchAutopartsByOem(query, 40);
                setExcludeAutopartOptions((data || []).map((item) => (
                    excludeOptionFromItem({
                        autopart_id: item.id,
                        brand: item.brand,
                        oem: item.oem_number,
                        name: item.name,
                    })
                )));
            } catch {
                setExcludeAutopartOptions([]);
            } finally {
                setExcludeAutopartSearching(false);
            }
        }, 300);
    };

    // --- загрузка данных при редактировании ---
    useEffect(() => {
        getWarehouses({ include_inactive: true })
            .then(({ data }) => setWarehouseOptions(data || []))
            .catch(() => setWarehouseOptions([]));
    }, []);

    useEffect(() => {
        if (isNew) {
            // режим создания — чистая форма
            providerForm.resetFields();
            providerForm.setFieldsValue({
                type_prices: "Wholesale",
                default_delivery_method: "Delivered",
                is_own_price: false,
                vat_rate: 22,
                is_vat_payer: true,
                autopurchase_blocked: false,
                autopurchase_block_reason: "",
                order_schedule_enabled: false,
                order_stub_enabled: true,
                order_stub_email: "",
                order_schedule_days: [],
                order_schedule_times: [],
                split_orders_by_pricelist: false,
                default_warehouse_id: undefined,
                inventory_policy: "original_goods",
                inventory_policy_note: "",
            });
            setProviderData(null);
            setLoading(false);
            return;
        }

        // защита от кривого урла /providers/undefined/edit или /providers/abc/edit
        if (!providerId || Number.isNaN(providerId)) {
            message.error("Некорректный идентификатор поставщика");
            leavePage();
            return;
        }

        (async () => {
            setLoading(true);
            try {
                const { data } = await getProviderFullById(providerId);
                setProviderData(data);
                providerForm.setFieldsValue({
                    name: data.provider.name,
                    email_contact: data.provider.email_contact,
                    email_incoming_price: data.provider.email_incoming_price,
                    inn: data.provider.inn,
                    kpp: data.provider.kpp,
                    one_c_contract_name: data.provider.one_c_contract_name,
                    one_c_contract_number: data.provider.one_c_contract_number,
                    one_c_contract_date: data.provider.one_c_contract_date,
                    one_c_contract_guid: data.provider.one_c_contract_guid,
                    legal_name: data.provider.legal_name,
                    label_name: data.provider.label_name,
                    legal_address: data.provider.legal_address,
                    postal_address: data.provider.postal_address,
                    company_type: data.provider.company_type,
                    phone: data.provider.phone,
                    additional_phone: data.provider.additional_phone,
                    vat_rate: normalizeProviderVatRate(
                        data.provider.vat_rate,
                        data.provider.type_prices
                    ),
                    bank_bik: data.provider.bank_bik,
                    bank_name: data.provider.bank_name,
                    bank_city: data.provider.bank_city,
                    bank_account: data.provider.bank_account,
                    correspondent_account: data.provider.correspondent_account,
                    credit_limit: data.provider.credit_limit,
                    type_prices: data.provider.type_prices,
                    description: data.provider.description,
                    comment: data.provider.comment,
                    is_virtual: data.provider.is_virtual,
                    is_own_price: data.provider.is_own_price,
                    is_vat_payer:
                        normalizeProviderVatRate(
                            data.provider.vat_rate,
                            data.provider.type_prices
                        ) > 0,
                    autopurchase_blocked: data.provider.autopurchase_blocked || false,
                    autopurchase_block_reason:
                        data.provider.autopurchase_block_reason || "",
                    default_warehouse_id: data.provider.default_warehouse_id,
                    inventory_policy:
                        data.provider.inventory_policy || "original_goods",
                    inventory_policy_note:
                        data.provider.inventory_policy_note || "",
                    default_delivery_method:
                        data.provider.default_delivery_method || "Delivered",
                    order_schedule_days: data.provider.order_schedule_days || [],
                    order_schedule_times: data.provider.order_schedule_times || [],
                    order_schedule_enabled: data.provider.order_schedule_enabled || false,
                    order_stub_enabled: data.provider.order_stub_enabled ?? true,
                    order_stub_email: data.provider.order_stub_email || "",
                    split_orders_by_pricelist:
                        data.provider.split_orders_by_pricelist || false,
                    return_allowed: data.provider.return_allowed ?? true,
                    return_window_days: data.provider.return_window_days ?? null,
                    return_blocked_brands:
                        data.provider.return_blocked_brands || [],
                    return_request_email:
                        data.provider.return_request_email || "",
                });
            } catch (err) {
                message.error(err?.message || "Ошибка загрузки поставщика");
                leavePage();
            } finally {
                setLoading(false);
            }
        })();
        // leavePage зависит только от navigate/onClose; перезагрузка при их смене не нужна.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isNew, providerId, providerForm, navigate]);

    useEffect(() => {
        if (!isNew || !warehouseOptions.length) return;
        const currentWarehouseId = providerForm.getFieldValue(
            "default_warehouse_id"
        );
        if (currentWarehouseId) return;
        providerForm.setFieldValue(
            "default_warehouse_id",
            warehouseOptions[0]?.id ?? undefined
        );
    }, [isNew, providerForm, warehouseOptions]);

    useEffect(() => {
        if (!providerId || isNew) return;
        (async () => {
            setAlertsLoading(true);
            try {
                const { data } = await getPriceStaleAlerts({
                    provider_id: providerId,
                    limit: 50,
                });
                setStaleAlerts(data || []);
            } catch {
                setStaleAlerts([]);
            } finally {
                setAlertsLoading(false);
            }
        })();
    }, [providerId, isNew]);

    useEffect(() => {
        void loadPricelistReviews();
        // Загрузка привязана к открытому поставщику и роли пользователя.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [providerId, isNew, user?.role]);

    useEffect(() => {
        if (!providerId || isNew || !hasRunningPricelistReview) return undefined;
        const timer = window.setInterval(async () => {
            try {
                const { data } = await getProviderPricelistReviews(providerId);
                setPricelistReviews(data || []);
            } catch {
                // Основная загрузка покажет ошибку; фоновый poll остаётся тихим.
            }
        }, 5000);
        return () => window.clearInterval(timer);
    }, [hasRunningPricelistReview, isNew, providerId]);

    useEffect(() => {
        const requestedReviewId = Number(
            searchParams.get('pricelist_review')
        );
        if (
            !requestedReviewId
            || pricelistReviewsLoading
            || !pricelistReviews.some(
                (review) => review.id === requestedReviewId
            )
        ) {
            return;
        }
        setExpandedPricelistReviewIds((current) => (
            current.includes(requestedReviewId)
                ? current
                : [...current, requestedReviewId]
        ));
        const scrollTimer = window.setTimeout(() => {
            pricelistReviewsCardRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
            });
        }, 100);
        return () => window.clearTimeout(scrollTimer);
    }, [pricelistReviews, pricelistReviewsLoading, searchParams]);

    useEffect(() => {
        (async () => {
            try {
                const { data } = await getEmailAccounts();
                const activeAccounts = (data || []).filter(
                    (account) => account.is_active
                );
                const priceInAccounts = (data || []).filter(
                    (account) =>
                        account.is_active
                        && (account.purposes || []).includes("prices_in")
                );
                setPriceInEmailAccounts(priceInAccounts);
                setResponseEmailAccounts(activeAccounts);
            } catch {
                setPriceInEmailAccounts([]);
                setResponseEmailAccounts([]);
            }
        })();
    }, []);

    // Справочник брендов тяжёлый (весь список с синонимами) и нужен только на
    // вкладках с наценками и правилами, поэтому грузим его при первом заходе туда.
    const markupBrandsRequestedRef = useRef(false);
    useEffect(() => {
        if (isNew || pageTab === "main" || markupBrandsRequestedRef.current) return;
        markupBrandsRequestedRef.current = true;
        (async () => {
            setMarkupBrandLoading(true);
            try {
                const { data } = await getCanonicalBrands();
                setMarkupBrandOptions(mapMarkupBrandOptions(data || []));
            } catch {
                setMarkupBrandOptions([]);
            } finally {
                setMarkupBrandLoading(false);
            }
        })();
    }, [isNew, pageTab]);


    const handleProviderSubmit = async (values) => {
        if (values.order_schedule_enabled && !(values.order_schedule_times || []).length) {
            message.error('Укажите время индивидуальной отправки по Москве');
            return;
        }
        const providerVatRate = normalizeProviderVatRate(
            values.vat_rate,
            values.type_prices
        );
        const normalizedValues = {
            ...values,
            vat_rate: providerVatRate,
            is_vat_payer: providerVatRate > 0,
        };
        if (user?.role !== "admin") {
            delete normalizedValues.inventory_policy;
            delete normalizedValues.inventory_policy_note;
            delete normalizedValues.one_c_contract_name;
            delete normalizedValues.one_c_contract_number;
            delete normalizedValues.one_c_contract_date;
            delete normalizedValues.one_c_contract_guid;
            delete normalizedValues.order_stub_enabled;
            delete normalizedValues.order_stub_email;
        }
        setSaving(true);
        try {
            if (isNew) {
                const { data } = await createProvider(normalizedValues);
                message.success("Поставщик успешно создан");
                // после создания переходим на страницу редактирования созданного поставщика
                navigate(`/providers/${data.id}/edit`);
            } else {
                await updateProvider(providerId, normalizedValues);
                message.success("Данные поставщика обновлены");
                await refreshProviderData();
            }
        } catch (err) {
            console.error(err);
            message.error("Ошибка сохранения поставщика");
        } finally {
            setSaving(false);
        }
    };

    const openInventoryRuleModal = (rule = null) => {
        setEditingInventoryRule(rule);
        setAutopartOptions(rule ? [{
            value: rule.autopart_id,
            label: [
                rule.autopart_brand,
                rule.autopart_oem,
                rule.autopart_name,
            ].filter(Boolean).join(" · "),
        }] : []);
        inventoryRuleForm.setFieldsValue({
            autopart_id: rule?.autopart_id,
            inventory_role: rule?.inventory_role || "dragonzap_material",
            reason: rule?.reason || "",
            is_active: rule?.is_active ?? true,
        });
        setInventoryRuleModalOpen(true);
    };

    const handleInventoryRuleSearch = (value) => {
        if (inventoryRuleSearchTimer.current) {
            clearTimeout(inventoryRuleSearchTimer.current);
        }
        const query = String(value || "").trim();
        if (query.length < 2) {
            setAutopartOptions([]);
            return;
        }
        inventoryRuleSearchTimer.current = setTimeout(async () => {
            setAutopartSearching(true);
            try {
                const { data } = await searchAutopartsByOem(query, 30);
                setAutopartOptions((data || []).map((item) => ({
                    value: item.id,
                    label: [item.brand, item.oem_number, item.name]
                        .filter(Boolean)
                        .join(" · "),
                })));
            } catch {
                setAutopartOptions([]);
            } finally {
                setAutopartSearching(false);
            }
        }, 300);
    };

    const saveInventoryRule = async () => {
        const values = await inventoryRuleForm.validateFields();
        setInventoryRuleSaving(true);
        try {
            if (editingInventoryRule) {
                await updateProviderInventoryRoleRule(
                    providerId,
                    editingInventoryRule.id,
                    {
                        inventory_role: values.inventory_role,
                        reason: values.reason,
                        is_active: values.is_active,
                    }
                );
            } else {
                await createProviderInventoryRoleRule(providerId, values);
            }
            message.success("Правило складской роли сохранено");
            setInventoryRuleModalOpen(false);
            setEditingInventoryRule(null);
            inventoryRuleForm.resetFields();
            await loadInventoryRules();
        } catch (err) {
            if (!err?.errorFields) {
                message.error(
                    err?.response?.data?.detail
                    || "Не удалось сохранить правило"
                );
            }
        } finally {
            setInventoryRuleSaving(false);
        }
    };

    const removeInventoryRule = async (ruleId) => {
        try {
            await deleteProviderInventoryRoleRule(providerId, ruleId);
            message.success("Правило удалено");
            await loadInventoryRules();
        } catch (err) {
            message.error(
                err?.response?.data?.detail || "Не удалось удалить правило"
            );
        }
    };

    // --- удалить поставщика ---
    const handleDeleteProvider = async () => {
        if (!providerId) return;

        try {
            await deleteProviderApi(providerId);
            message.success('Поставщик удалён');
            navigate('/providers');
        } catch (err) {
            message.error(err?.message || 'Ошибка удаления поставщика');
        }
    };

    // --- конфиги ---
    const openConfigModal = (config = null) => {
        setPendingOrderEmail("");
        setEditingConfig(config);
        if (config) {
            const excludePositions = (config.exclude_positions || [])
                .map(normalizeExcludeItem)
                .filter((item) => item.brand && item.oem)
                .map((item) => ({
                    ...item,
                    autopart_id: item.autopart_id
                        || `legacy:${item.brand}:${item.oem}`,
                }));
            setExcludeAutopartOptions(
                excludePositions.map(excludeOptionFromItem)
            );
            setConfigNumberingFromOne(true);
            configForm.setFieldsValue({
                ...config,
                order_emails: (config.order_emails || []).length
                    ? config.order_emails
                    : parseStringList(config.order_email_to),
                exclude_positions: excludePositions,
                excluded_brands: config.excluded_brands || [],
                mailing_included_brands:
                    config.mailing_included_brands || [],
                max_days_without_update: config.max_days_without_update ?? 3,
                is_active: config.is_active ?? true,
                use_for_order_insights:
                    config.use_for_order_insights ?? false,
                autopurchase_blocked:
                    config.autopurchase_blocked ?? false,
                autopurchase_block_reason:
                    config.autopurchase_block_reason || "",
                start_row: adjustForDisplay(config.start_row, true),
                oem_col: adjustForDisplay(config.oem_col, true),
                brand_col: adjustForDisplay(config.brand_col, true),
                name_col: adjustForDisplay(config.name_col, true),
                multiplicity_col: adjustForDisplay(
                    config.multiplicity_col,
                    true
                ),
                qty_col: adjustForDisplay(config.qty_col, true),
                price_col: adjustForDisplay(config.price_col, true),
                tnved_col: adjustForDisplay(config.tnved_col, true),
                okpd2_col: adjustForDisplay(config.okpd2_col, true),
                honest_sign_col: adjustForDisplay(config.honest_sign_col, true),
                eac_cert_col: adjustForDisplay(config.eac_cert_col, true),
                eac_cert_url_col: adjustForDisplay(
                    config.eac_cert_url_col,
                    true
                ),
            });
        } else {
            configForm.resetFields();
            setExcludeAutopartOptions([]);
            setConfigNumberingFromOne(true);
            configForm.setFieldsValue({
                order_emails: [],
                exclude_positions: [],
                excluded_brands: [],
                mailing_included_brands: [],
                max_days_without_update: 3,
                is_active: true,
                use_for_order_insights: false,
                autopurchase_blocked: false,
                autopurchase_block_reason: "",
            });
        }
        setConfigModalVisible(true);
    };

    const handleConfigSubmit = async (values) => {
        if (!providerId) return;

        setConfigSaving(true);
        try {
            const cleanedExcludePositions = (values.exclude_positions || [])
                .map(normalizeExcludeItem)
                .filter((item) => item.brand && item.oem)
                .map((item) => ({
                    ...item,
                    // Existing JSON stores this id as text.  Ant Design
                    // Select returns a number, so normalise the wire format.
                    ...(item.autopart_id
                        ? { autopart_id: String(item.autopart_id) }
                        : {}),
                }));
            // Ant Design keeps the text currently being typed in a tags
            // Select outside the form value until Enter is pressed. Include
            // it explicitly so clicking "Обновить" cannot silently discard
            // the last recipient.
            const orderEmails = normalizeEmailTags(
                values.order_emails || [],
                pendingOrderEmail
            );
            const invalidOrderEmail = orderEmails.find(
                (email) => !EMAIL_PATTERN.test(email)
            );
            if (invalidOrderEmail) {
                message.error(`Некорректный email: ${invalidOrderEmail}`);
                return;
            }
            const cleanedExcludedBrands = [
                ...new Set(
                    (values.excluded_brands || [])
                        .map((brand) => String(brand || "").trim().toUpperCase())
                        .filter(Boolean)
                ),
            ];
            const cleanedMailingIncludedBrands = [
                ...new Set(
                    (values.mailing_included_brands || [])
                        .map((brand) => String(brand || "").trim().toUpperCase())
                        .filter(Boolean)
                ),
            ];
            const payload = {
                ...values,
                order_emails: orderEmails,
                exclude_positions: cleanedExcludePositions,
                excluded_brands: cleanedExcludedBrands,
                mailing_included_brands: cleanedMailingIncludedBrands,
                start_row: adjustForPayload(values.start_row, configNumberingFromOne),
                oem_col: adjustForPayload(values.oem_col, configNumberingFromOne),
                brand_col: adjustForPayload(values.brand_col, configNumberingFromOne),
                name_col: adjustForPayload(values.name_col, configNumberingFromOne),
                multiplicity_col: adjustForPayload(
                    values.multiplicity_col,
                    configNumberingFromOne
                ),
                qty_col: adjustForPayload(values.qty_col, configNumberingFromOne),
                price_col: adjustForPayload(values.price_col, configNumberingFromOne),
                tnved_col: adjustForPayload(
                    values.tnved_col,
                    configNumberingFromOne
                ),
                okpd2_col: adjustForPayload(
                    values.okpd2_col,
                    configNumberingFromOne
                ),
                honest_sign_col: adjustForPayload(
                    values.honest_sign_col,
                    configNumberingFromOne
                ),
                eac_cert_col: adjustForPayload(
                    values.eac_cert_col,
                    configNumberingFromOne
                ),
                eac_cert_url_col: adjustForPayload(
                    values.eac_cert_url_col,
                    configNumberingFromOne
                ),
            };
            if (editingConfig) {
                await updateProviderConfig(providerId, editingConfig.id, payload);
                message.success("Конфигурация обновлена");
            } else {
                await createProviderConfig(providerId, payload);
                message.success("Конфигурация создана");
            }
            setConfigModalVisible(false);
            setEditingConfig(null);
            setPendingOrderEmail("");
            configForm.resetFields();

            // обновляем данные
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            const detail = err?.response?.data?.detail;
            message.error(
                formatApiErrorDetail(detail, "Ошибка сохранения конфигурации")
            );
        } finally {
            setConfigSaving(false);
        }
    };

    const commitPendingOrderEmail = () => {
        const pending = pendingOrderEmail.trim();
        if (!pending) return;
        const current = configForm.getFieldValue("order_emails") || [];
        configForm.setFieldValue(
            "order_emails",
            normalizeEmailTags(current, pending)
        );
        setPendingOrderEmail("");
    };

    const getPriceInMailboxLabel = (accountId) => {
        if (!accountId) return "По умолчанию (.env)";
        const account = priceInEmailAccounts.find((item) => item.id === accountId);
        if (!account) return `ID ${accountId}`;
        return `${account.name} (${account.email})`;
    };

    const handleDeleteConfig = async (configId) => {
        if (!providerId) return;

        try {
            await deleteProviderConfig(providerId, configId);
            message.success("Конфигурация удалена");

            // обновляем данные
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error("Ошибка удаления конфигурации");
        }
    };

    const handleToggleConfigActive = async (configId, checked) => {
        if (!providerId) return;
        try {
            await updateProviderConfig(providerId, configId, {
                is_active: checked,
            });
            message.success(
                checked
                    ? "Конфигурация включена"
                    : "Конфигурация отключена"
            );
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error("Не удалось обновить статус конфигурации");
        }
    };

    const handleToggleConfigUseForOrderInsights = async (configId, checked) => {
        if (!providerId) return;
        try {
            await updateProviderConfig(providerId, configId, {
                use_for_order_insights: checked,
            });
            message.success(
                checked
                    ? "Конфиг выбран для сводки заказа"
                    : "Конфиг убран из сводки заказа"
            );
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error(
                err?.response?.data?.detail
                || "Не удалось обновить конфиг для сводки заказа"
            );
        }
    };

    const handleToggleConfigAutopurchaseBlocked = async (configId, checked) => {
        if (!providerId) return;
        try {
            await updateProviderConfig(providerId, configId, {
                autopurchase_blocked: checked,
            });
            message.success(
                checked
                    ? "Конфиг исключён из автозаказа"
                    : "Конфиг снова доступен для автозаказа"
            );
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error(
                err?.response?.data?.detail
                || "Не удалось обновить блокировку автозаказа"
            );
        }
    };

    const openResponseConfigModal = (config = null) => {
        setEditingResponseConfig(config);
        if (config) {
                responseConfigForm.setFieldsValue({
                    ...config,
                    response_type: config.response_type || "file",
                    file_payload_type: config.file_payload_type || "response",
                    auto_confirm_unmentioned_items: !!config.auto_confirm_unmentioned_items,
                    auto_confirm_after_minutes: config.auto_confirm_after_minutes ?? null,
                    auto_confirm_grace_minutes: config.auto_confirm_grace_minutes ?? null,
                    sender_emails_text: (config.sender_emails || []).join(", "),
                    subject_pattern: config.subject_pattern || "",
                    confirm_keywords_text: (config.confirm_keywords || []).join(", "),
                    reject_keywords_text: (config.reject_keywords || []).join(", "),
                    fixed_brand_name: config.fixed_brand_name || "",
                    brand_priority_list_text: (
                        config.brand_priority_list || []
                    ).join(", "),
                    brand_from_name_regex: config.brand_from_name_regex || "",
                    oem_col_regex: config.oem_col_regex || "",
                    document_number_cell: config.document_number_cell || "",
                    document_date_cell: config.document_date_cell || "",
                    document_meta_cell: config.document_meta_cell || "",
                });
        } else {
            responseConfigForm.resetFields();
                responseConfigForm.setFieldsValue({
                    name: "",
                    is_active: true,
                    response_type: "file",
                    process_shipping_docs: true,
                    auto_confirm_unmentioned_items: false,
                    auto_confirm_after_minutes: null,
                    auto_confirm_grace_minutes: 15,
                    file_format: null,
                    file_payload_type: "response",
                start_row: 1,
                value_after_article_type: "both",
                sender_emails_text: "",
                subject_pattern: "",
                confirm_keywords_text: "в наличии, есть, отгружаем, собрали, да",
                reject_keywords_text: "нет, 0, отсутствует, не можем, снято с производства",
                fixed_brand_name: "",
                brand_priority_list_text: "",
                brand_from_name_regex: "",
                oem_col_regex: "",
                document_number_cell: "",
                document_date_cell: "",
                document_meta_cell: "",
            });
            setResponseImportErrors([]);
            setResponseMessages([]);
        }
        if (config?.id) {
            loadResponseImportErrors(config.id);
            loadResponseMessages(config.id);
        } else {
            setResponseImportErrors([]);
            setResponseMessages([]);
        }
        setResponseMessageActionLoadingById({});
        setResponseConfigModalVisible(true);
    };

    const handleResponseConfigSubmit = async (values) => {
        if (!providerId) return;
        setResponseConfigSaving(true);
        try {
            const payload = {
                ...values,
                sender_emails: parseSenderEmails(values.sender_emails_text),
                confirm_keywords: parseStringList(values.confirm_keywords_text),
                reject_keywords: parseStringList(values.reject_keywords_text),
                brand_priority_list: parseStringList(
                    values.brand_priority_list_text
                ),
            };
            payload.response_type = payload.response_type || "file";
            payload.file_payload_type = payload.file_payload_type || "response";
            payload.auto_confirm_after_minutes =
                payload.auto_confirm_after_minutes || null;
            payload.auto_confirm_grace_minutes = payload.auto_confirm_after_minutes
                ? (payload.auto_confirm_grace_minutes ?? 0)
                : null;
            payload.fixed_brand_name = payload.fixed_brand_name || null;
            payload.brand_from_name_regex = payload.brand_from_name_regex || null;
            payload.oem_col_regex = payload.oem_col_regex || null;
            payload.document_number_cell = payload.document_number_cell || null;
            payload.document_date_cell = payload.document_date_cell || null;
            payload.document_meta_cell = payload.document_meta_cell || null;
            delete payload.sender_emails_text;
            delete payload.confirm_keywords_text;
            delete payload.reject_keywords_text;
            delete payload.brand_priority_list_text;
            if (payload.response_type !== "file") {
                payload.file_format = null;
                payload.file_payload_type = "response";
                payload.start_row = 1;
                payload.oem_col = null;
                payload.oem_col_regex = null;
                payload.brand_col = null;
                payload.name_col = null;
                payload.qty_col = null;
                payload.status_col = null;
                payload.comment_col = null;
                payload.price_col = null;
                payload.document_number_col = null;
                payload.document_date_col = null;
                payload.document_number_cell = null;
                payload.document_date_cell = null;
                payload.document_meta_cell = null;
                payload.gtd_col = null;
                payload.country_code_col = null;
                payload.country_name_col = null;
                payload.total_price_with_vat_col = null;
                payload.fixed_brand_name = null;
                payload.brand_priority_list = [];
                payload.brand_from_name_regex = null;
                payload.filename_pattern = null;
            }
            if (payload.response_type === "file" && payload.file_payload_type !== "document") {
                payload.document_number_col = null;
                payload.document_date_col = null;
                payload.document_number_cell = null;
                payload.document_date_cell = null;
                payload.document_meta_cell = null;
                payload.gtd_col = null;
                payload.country_code_col = null;
                payload.country_name_col = null;
                payload.total_price_with_vat_col = null;
            }
            if (payload.response_type !== "text") {
                payload.confirm_keywords = [];
                payload.reject_keywords = [];
                payload.value_after_article_type = "both";
            }
            if (editingResponseConfig) {
                await updateSupplierResponseConfig(
                    providerId,
                    editingResponseConfig.id,
                    payload
                );
                message.success("Конфигурация ответа обновлена");
            } else {
                await createSupplierResponseConfig(providerId, payload);
                message.success("Конфигурация ответа создана");
            }
            setResponseConfigModalVisible(false);
            setEditingResponseConfig(null);
            responseConfigForm.resetFields();
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error(
                err?.response?.data?.detail
                || "Ошибка сохранения конфигурации ответа"
            );
        } finally {
            setResponseConfigSaving(false);
        }
    };

    const handleDeleteResponseConfig = async (configId) => {
        if (!providerId) return;
        try {
            await deleteSupplierResponseConfig(providerId, configId);
            message.success("Конфигурация ответа удалена");
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error("Ошибка удаления конфигурации ответа");
        }
    };

    const buildResponseCheckHints = (data = {}) => {
        const fetched = data?.fetched_messages || 0;
        const processed = data?.processed_messages || 0;
        const parsedFiles = data?.parsed_response_files || 0;
        const parsedText = data?.parsed_text_positions || 0;
        const recognized = data?.recognized_positions || 0;
        const hints = [];
        if (fetched > 0 && processed === 0) {
            hints.push("Письма в ящике есть, но они не прошли фильтры конфигурации.");
            hints.push("Проверьте sender_email: нужен точный email из поля From.");
            hints.push("Проверьте inbox_email: письмо должно быть в выбранном ящике и папке INBOX.");
        }
        if (processed > 0 && parsedFiles === 0 && parsedText === 0) {
            hints.push("Письма обработаны, но ответ не извлечен.");
            hints.push("Для типа 'Файл' проверьте шаблон имени файла и формат вложения.");
            hints.push("Для типа 'Текст письма' проверьте словари статусов и правило после артикула.");
        }
        if (processed > 0 && recognized === 0) {
            hints.push("Ответ получен, но позиции не сопоставлены с заказами.");
            hints.push("Проверьте OEM/бренд в ответе и активные заказы поставщику.");
        }
        return hints;
    };

    const loadResponseMessages = async (configId) => {
        if (!providerId || !configId) {
            setResponseMessages([]);
            return;
        }
        setResponseMessagesLoading(true);
        try {
            const { data } = await getSupplierResponseMessages(
                providerId,
                configId,
                { limit: 100 }
            );
            setResponseMessages(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error(err);
            setResponseMessages([]);
            message.error(
                err?.response?.data?.detail
                || "Не удалось загрузить реестр обработанных писем"
            );
        } finally {
            setResponseMessagesLoading(false);
        }
    };

    const loadResponseImportErrors = async (configId) => {
        if (!providerId || !configId) {
            setResponseImportErrors([]);
            return;
        }
        setResponseImportErrorsLoading(true);
        try {
            const { data } = await getSupplierResponseImportErrors(
                providerId,
                configId,
                { limit: 50 }
            );
            setResponseImportErrors(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error(err);
            setResponseImportErrors([]);
            message.error(
                err?.response?.data?.detail
                || "Не удалось загрузить ошибки импорта ответов"
            );
        } finally {
            setResponseImportErrorsLoading(false);
        }
    };

    const setResponseMessageActionLoading = (messageId, value) => {
        setResponseMessageActionLoadingById((prev) => ({
            ...prev,
            [messageId]: value,
        }));
    };

    const handleClassifyResponseMessage = async (messageId, messageType) => {
        if (!providerId || !editingResponseConfig?.id) return;
        setResponseMessageActionLoading(messageId, true);
        try {
            await classifySupplierResponseMessage(
                providerId,
                editingResponseConfig.id,
                messageId,
                messageType
            );
            await loadResponseMessages(editingResponseConfig.id);
            if (messageType !== "IMPORT_ERROR") {
                await loadResponseImportErrors(editingResponseConfig.id);
            }
            message.success("Классификация письма обновлена");
        } catch (err) {
            console.error(err);
            message.error(
                err?.response?.data?.detail
                || "Не удалось обновить классификацию письма"
            );
        } finally {
            setResponseMessageActionLoading(messageId, false);
        }
    };

    const handleRetryResponseMessage = async (messageId) => {
        if (!providerId || !editingResponseConfig?.id) return;
        setResponseMessageActionLoading(messageId, true);
        try {
            const { data } = await retrySupplierResponseMessage(
                providerId,
                editingResponseConfig.id,
                messageId
            );
            message.success(
                data?.queued
                    ? (
                        "Письмо отправлено в перепроверку. "
                        + `Обработано: ${data?.processed_messages || 0}`
                    )
                    : "Письмо нельзя перепроверить: нет source UID/message id"
            );
            await loadResponseMessages(editingResponseConfig.id);
            await loadResponseImportErrors(editingResponseConfig.id);
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error(
                err?.response?.data?.detail
                || "Не удалось перепроверить письмо"
            );
        } finally {
            setResponseMessageActionLoading(messageId, false);
        }
    };

    const handleRetryResponseImportErrors = async () => {
        if (!providerId || !editingResponseConfig?.id) return;
        setResponseImportErrorsRetrying(true);
        try {
            const { data } = await retrySupplierResponseImportErrors(
                providerId,
                editingResponseConfig.id
            );
            message.success(
                `Перепроверка завершена: в очереди ${data?.queued || 0}, `
                + `обработано ${data?.processed_messages || 0}`
            );
            await loadResponseImportErrors(editingResponseConfig.id);
            await loadResponseMessages(editingResponseConfig.id);
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error(
                err?.response?.data?.detail
                || "Не удалось перепроверить ошибки импорта ответов"
            );
        } finally {
            setResponseImportErrorsRetrying(false);
        }
    };

    const handleCheckResponseConfigNow = async (configId) => {
        if (!providerId) return;
        setCheckingResponseConfigId(configId);
        try {
            const { data } = await checkSupplierResponseConfigNow(
                providerId,
                configId
            );
            const unresolved = data?.unresolved_examples || [];
            const hints = buildResponseCheckHints(data);
            Modal.info({
                title: "Результат проверки почты",
                width: 700,
                content: (
                    <div>
                        <div>Писем найдено: {data?.fetched_messages || 0}</div>
                        <div>Писем обработано: {data?.processed_messages || 0}</div>
                        <div>Позиции распознано: {data?.recognized_positions || 0}</div>
                        <div>Позиции не разобраны: {data?.unresolved_positions || 0}</div>
                        <div>Создано документов поступления: {data?.created_receipts || 0}</div>
                        <div>Обновлено черновиков поступления: {data?.updated_receipts || 0}</div>
                        <div>Автопроведено по УПД/накладным: {data?.posted_receipts || 0}</div>
                        <div>Строк добавлено в поступления: {data?.receipt_items_added || 0}</div>
                        <div>Автоподтверждено по таймеру: {data?.timeout_auto_confirmed_orders || 0}</div>
                        {hints.length > 0 && (
                            <div style={{ marginTop: 10 }}>
                                <b>Что проверить в настройке:</b>
                                <ul style={{ marginTop: 6, paddingLeft: 18 }}>
                                    {hints.map((item, index) => (
                                        <li key={`${index}_${item}`}>{item}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {unresolved.length > 0 && (
                            <div style={{ marginTop: 10 }}>
                                <b>Не удалось разобрать:</b>
                                <ul style={{ marginTop: 6, paddingLeft: 18 }}>
                                    {unresolved.map((item, index) => (
                                        <li key={`${index}_${item}`}>{item}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                ),
            });
            await loadResponseImportErrors(configId);
            await loadResponseMessages(configId);
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error(
                err?.response?.data?.detail
                || "Не удалось выполнить проверку почты"
            );
        } finally {
            setCheckingResponseConfigId(null);
        }
    };

    // ===== Handlers: Abbreviations =====
    const openAbbrModal = (abbr = null) => {
        setEditingAbbr(abbr);
        if (abbr) {
            abbrForm.setFieldsValue({ abbreviation: abbr.abbreviation });
        } else {
            abbrForm.resetFields();
        }
        setAbbrModalVisible(true);
    };

    const handleAbbrSubmit = async (values) => {
        if (!providerId) return;

        try {
            if (editingAbbr) {
                await updateAbbreviation(
                    providerId,
                    editingAbbr.id,
                    values.abbreviation
                );
                message.success("Аббревиатура обновлена");
            } else {
                await createAbbreviation(providerId, values.abbreviation);
                message.success("Аббревиатура добавлена");
            }
            setAbbrModalVisible(false);
            setEditingAbbr(null);
            abbrForm.resetFields();

            // обновляем данные
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error("Ошибка сохранения аббревиатуры");
        }
    };

    const handleDeleteAbbr = async (abbrId) => {
        if (!providerId) return;

        try {
            await new Promise((resolve, reject) => {
                Modal.confirm({
                    title: "Удалить аббревиатуру?",
                    content: "Это действие необратимо.",
                    okText: "Удалить",
                    cancelText: "Отмена",
                    onOk: resolve,
                    onCancel: () => reject(new Error("cancel")),
                });
            });
            await deleteAbbreviation(providerId, abbrId);
            message.success("Аббревиатура удалена");

            // обновляем данные
            await refreshProviderData();
        } catch (err) {
            if (err?.message === "cancel") return;
            console.error(err);
            message.error("Ошибка удаления аббревиатуры");
        }
    };

    const openExternalRefModal = (reference = null) => {
        setEditingExternalRef(reference);
        if (reference) {
            externalRefForm.setFieldsValue({
                source_system: reference.source_system || "DRAGONZAP",
                external_supplier_id: reference.external_supplier_id ?? null,
                external_supplier_name: reference.external_supplier_name || "",
                is_active: reference.is_active ?? true,
            });
        } else {
            externalRefForm.resetFields();
            externalRefForm.setFieldsValue({
                source_system: "DRAGONZAP",
                external_supplier_id: null,
                external_supplier_name: "",
                is_active: true,
            });
        }
        setExternalRefModalVisible(true);
    };

    const handleExternalRefSubmit = async (values) => {
        if (!providerId) return;
        setExternalRefSaving(true);
        try {
            const payload = {
                ...values,
                source_system: String(values.source_system || "DRAGONZAP").trim().toUpperCase(),
                external_supplier_id:
                    values.external_supplier_id === null
                    || values.external_supplier_id === undefined
                    || values.external_supplier_id === ""
                        ? null
                        : Number(values.external_supplier_id),
                external_supplier_name: values.external_supplier_name?.trim() || null,
                is_active: values.is_active ?? true,
            };
            if (editingExternalRef) {
                await updateProviderExternalReference(
                    providerId,
                    editingExternalRef.id,
                    payload
                );
                message.success("Внешняя связка обновлена");
            } else {
                await createProviderExternalReference(providerId, payload);
                message.success("Внешняя связка добавлена");
            }
            setExternalRefModalVisible(false);
            setEditingExternalRef(null);
            externalRefForm.resetFields();
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error(
                err?.response?.data?.detail || "Ошибка сохранения внешней связки"
            );
        } finally {
            setExternalRefSaving(false);
        }
    };

    const handleDeleteExternalRef = async (referenceId) => {
        if (!providerId) return;
        try {
            await new Promise((resolve, reject) => {
                Modal.confirm({
                    title: "Удалить внешнюю связку?",
                    content: "Связка с сайтом будет удалена у этого поставщика.",
                    okText: "Удалить",
                    cancelText: "Отмена",
                    onOk: resolve,
                    onCancel: () => reject(new Error("cancel")),
                });
            });
            await deleteProviderExternalReference(providerId, referenceId);
            message.success("Внешняя связка удалена");
            await refreshProviderData();
        } catch (err) {
            if (err?.message === "cancel") return;
            console.error(err);
            message.error(
                err?.response?.data?.detail || "Ошибка удаления внешней связки"
            );
        }
    };

    const openMergeModal = async () => {
        if (!providerId) return;
        setMergeModalVisible(true);
        mergeForm.resetFields();
        setMergeCandidatesLoading(true);
        try {
            const providers = await getAllProviders({ page_size: 100 });
            const candidates = (providers || []).filter(
                (item) => Number(item.id) !== Number(providerId)
            );
            setMergeCandidates(candidates);
        } catch (err) {
            console.error(err);
            setMergeCandidates([]);
            message.error("Не удалось загрузить список поставщиков для объединения");
        } finally {
            setMergeCandidatesLoading(false);
        }
    };

    const handleMergeSubmit = async (values) => {
        if (!providerId) return;
        setMergeSaving(true);
        try {
            await mergeProviderInto(providerId, Number(values.source_provider_id));
            message.success("Дубль поставщика объединен с текущим");
            setMergeModalVisible(false);
            mergeForm.resetFields();
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error(
                err?.response?.data?.detail || "Не удалось объединить поставщиков"
            );
        } finally {
            setMergeSaving(false);
        }
    };

    // --------- Загрузка прайс-листа по конфигу ----------
    const handleDownloadPricelist = async (configId) => {
        if (!providerId) return;

        setDownloading(prev => ({ ...prev, [configId]: true }));

        try {
            const { data: downloadData } = await downloadProviderPricelist(providerId, configId);
            if (downloadData?.stats) {
                reportPricelistStats(
                    downloadData.stats,
                    "Прайс-лист загружен из email."
                );
            } else {
                message.success("Прайс-лист успешно загружен из email и обработан");
            }

            // обновляем данные после загрузки
            await refreshProviderData();
            await loadIntakeProblems();
        } catch (err) {
            console.error(err);
            message.error(err?.response?.data?.detail || "Ошибка загрузки прайс-листа из email");
        } finally {
            setDownloading(prev => ({ ...prev, [configId]: false }));
        }
    };

    const handleDownloadPricelistReview = async (review) => {
        setPricelistReviewActionId(review.id);
        try {
            const { data } = await downloadProviderPricelistReview(
                providerId,
                review.id
            );
            const objectUrl = URL.createObjectURL(data);
            const anchor = document.createElement('a');
            anchor.href = objectUrl;
            anchor.download = review.source_filename || 'pricelist';
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            URL.revokeObjectURL(objectUrl);
            message.success('Исходный файл скачан без публикации');
        } catch (err) {
            message.error(
                err?.response?.data?.detail
                || 'Не удалось скачать проверяемый прайс'
            );
        } finally {
            setPricelistReviewActionId(null);
        }
    };

    const handleApprovePricelistReview = async (review) => {
        setPricelistReviewActionId(review.id);
        try {
            await approveProviderPricelistReview(providerId, review.id);
            message.success(
                'Прайс поставлен в очередь публикации. Можно продолжать работу'
            );
            await loadPricelistReviews();
        } catch (err) {
            message.error(
                err?.response?.data?.detail
                || 'Не удалось принять и опубликовать прайс'
            );
            await loadPricelistReviews();
        } finally {
            setPricelistReviewActionId(null);
        }
    };

    const openRejectPricelistReview = (review) => {
        setRejectReview(review);
        setRejectReason('');
    };

    const handleRejectPricelistReview = async () => {
        const reason = rejectReason.trim();
        if (!rejectReview || reason.length < 3) {
            message.warning('Укажите причину отклонения');
            return;
        }
        setPricelistReviewActionId(rejectReview.id);
        try {
            await rejectProviderPricelistReview(
                providerId,
                rejectReview.id,
                reason
            );
            message.success('Прайс отклонён, действующий прайс не изменён');
            setRejectReview(null);
            setRejectReason('');
            await loadPricelistReviews();
        } catch (err) {
            message.error(
                err?.response?.data?.detail
                || 'Не удалось отклонить прайс'
            );
        } finally {
            setPricelistReviewActionId(null);
        }
    };

    // ===== Upload pricelist from local file =====
    const openUploadModal = (configId) => {
        const config = providerData.pricelist_configs.find(c => c.id === configId);
        setUploadingForConfigId(configId);
        setUploadNumberingFromOne(true);

        // Предзаполняем форму данными из конфигурации
        uploadForm.setFieldsValue({
            use_stored_params: true,
            start_row: adjustForDisplay(config?.start_row ?? 0, true),
            oem_col: adjustForDisplay(config?.oem_col ?? 0, true),
            brand_col: adjustForDisplay(config?.brand_col, true),
            name_col: adjustForDisplay(config?.name_col, true),
            multiplicity_col: adjustForDisplay(
                config?.multiplicity_col,
                true
            ),
            qty_col: adjustForDisplay(config?.qty_col ?? 0, true),
            price_col: adjustForDisplay(config?.price_col ?? 0, true),
        });

        setUploadModalVisible(true);
    };

    const handleUploadPricelist = async () => {
        if (!providerId || !uploadingForConfigId) return;

        try {
            const values = await uploadForm.validateFields();

            const fileList = values.file?.fileList || [];
            if (!fileList.length) {
                message.error("Выберите файл прайс-листа");
                return;
            }
            const fileObj = fileList[0].originFileObj;

            setUploading(true);
            const { data: uploadData } = await uploadProviderPricelist(providerId, uploadingForConfigId, {
                file: fileObj,
                use_stored_params: values.use_stored_params ?? true,
                start_row: adjustForPayload(values.start_row, uploadNumberingFromOne),
                oem_col: adjustForPayload(values.oem_col, uploadNumberingFromOne),
                brand_col: adjustForPayload(values.brand_col, uploadNumberingFromOne),
                name_col: adjustForPayload(values.name_col, uploadNumberingFromOne),
                multiplicity_col: adjustForPayload(
                    values.multiplicity_col,
                    uploadNumberingFromOne
                ),
                qty_col: adjustForPayload(values.qty_col, uploadNumberingFromOne),
                price_col: adjustForPayload(values.price_col, uploadNumberingFromOne),
            });

            if (uploadData?.stats) {
                reportPricelistStats(uploadData.stats, "Прайс-лист загружен.");
            } else {
                message.success("Прайс-лист успешно загружен и обработан");
            }
            setUploadModalVisible(false);
            setUploadingForConfigId(null);
            uploadForm.resetFields();

            // обновляем данные после загрузки
            await refreshProviderData();
            await loadIntakeProblems();
        } catch (err) {
            console.error(err);
            message.error(err?.response?.data?.detail || "Ошибка загрузки прайс-листа");
        } finally {
            setUploading(false);
        }
    };

    const parseIntListFromText = (value) =>
        String(value || "")
            .split(",")
            .map((item) => Number.parseInt(item.trim(), 10))
            .filter((item) => Number.isFinite(item));

    const normalizeOptionalPositive = (value) => {
        if (value === null || value === undefined || value === "") return null;
        const numeric = Number(value);
        if (!Number.isFinite(numeric) || numeric <= 0) return null;
        return numeric;
    };

    const parseBrandMarkupsFromRows = (rows) => {
        const result = {};
        (rows || []).forEach((row) => {
            const brand = String(row?.brand || "").trim().toUpperCase();
            const numeric = Number(String(row?.markup ?? "").replace(",", "."));
            if (!brand || !Number.isFinite(numeric) || numeric <= 0) return;
            result[brand] = numeric;
        });
        return result;
    };

    const formatBrandMarkupsToRows = (value) => {
        return Object.entries(value || {})
            .map(([brand, markup]) => {
                const numeric = Number(markup);
                if (!Number.isFinite(numeric) || numeric <= 0) return null;
                return {
                    brand: String(brand || "").trim().toUpperCase(),
                    markup: numeric,
                };
            })
            .filter((item) => item?.brand);
    };

    const mapMarkupBrandOptions = (brands = []) => {
        return (brands || [])
            .filter((brand) => brand?.name)
            .map((brand) => ({
                value: String(brand.name).toUpperCase(),
                label: brand.name,
            }))
            .sort((a, b) => a.label.localeCompare(b.label, "ru"));
    };

    const formatSourceUsageFilters = (row) => {
        const lines = [];
        const brandFilter = row?.brand_filters || {};
        const brandType = brandFilter?.type;
        const brandIds = brandFilter?.brands || [];
        if (brandType && brandIds.length) {
            lines.push(
                `Бренды: ${brandType === "include" ? "только" : "исключить"} `
                + `${brandIds.join(", ")}`
            );
        }
        const positionFilter = row?.position_filters || {};
        const positionType = positionFilter?.type;
        const positionIds = positionFilter?.autoparts || [];
        if (positionType && positionIds.length) {
            lines.push(
                `Позиции: ${positionType === "include" ? "только" : "исключить"} `
                + `${positionIds.join(", ")}`
            );
        }
        const minPrice = row?.min_price;
        const maxPrice = row?.max_price;
        if (minPrice !== null && minPrice !== undefined) {
            lines.push(`Мин. цена: ${minPrice}`);
        }
        if (maxPrice !== null && maxPrice !== undefined) {
            lines.push(`Макс. цена: ${maxPrice}`);
        }
        const minQty = row?.min_quantity;
        const maxQty = row?.max_quantity;
        if (minQty !== null && minQty !== undefined) {
            lines.push(`Мин. кол-во: ${minQty}`);
        }
        if (maxQty !== null && maxQty !== undefined) {
            lines.push(`Макс. кол-во: ${maxQty}`);
        }
        if (row?.mask_price_quantity) {
            lines.push("Маскировка цены/остатка: включена");
        }
        const brandMarkups = row?.brand_markups || {};
        const markupEntries = Object.entries(brandMarkups);
        if (markupEntries.length) {
            lines.push(
                (
                    "Наценка по брендам: "
                    + markupEntries
                        .map(([brand, markup]) => `${brand}=${markup}`)
                        .join(", ")
                )
            );
        }
        if (!lines.length) return <span style={{ color: "#999" }}>—</span>;
        return (
            <div>
                {lines.map((line) => (
                    <div key={line}>{line}</div>
                ))}
            </div>
        );
    };

    const openSourceUsageModal = (sourceUsage) => {
        setEditingSourceUsage(sourceUsage);
        const brandMarkupsRows = formatBrandMarkupsToRows(
            sourceUsage?.brand_markups || {}
        );
        setMarkupBrandOptions((prev) => {
            const merged = new Map(
                (prev || []).map((item) => [String(item.value), item])
            );
            brandMarkupsRows.forEach((item) => {
                merged.set(item.brand, { value: item.brand, label: item.brand });
            });
            return Array.from(merged.values()).sort((a, b) =>
                String(a.label).localeCompare(String(b.label), "ru")
            );
        });
        sourceUsageForm.setFieldsValue({
            enabled: sourceUsage?.enabled ?? true,
            markup: Number(sourceUsage?.markup || 1.0),
            mask_price_quantity: !!sourceUsage?.mask_price_quantity,
            brand_markups: brandMarkupsRows,
            brand_filter_type: sourceUsage?.brand_filters?.type || null,
            brand_ids_text: (sourceUsage?.brand_filters?.brands || []).join(", "),
            position_filter_type:
                sourceUsage?.position_filters?.type || null,
            position_ids_text:
                (sourceUsage?.position_filters?.autoparts || []).join(", "),
            min_price:
                sourceUsage?.min_price !== null
                && sourceUsage?.min_price !== undefined
                    ? Number(sourceUsage.min_price)
                    : null,
            max_price:
                sourceUsage?.max_price !== null
                && sourceUsage?.max_price !== undefined
                    ? Number(sourceUsage.max_price)
                    : null,
            min_quantity: sourceUsage?.min_quantity ?? null,
            max_quantity: sourceUsage?.max_quantity ?? null,
        });
        setSourceUsageModalVisible(true);
    };

    const handleSourceUsageSubmit = async (values) => {
        if (!editingSourceUsage) return;
        setSourceUsageSaving(true);
        try {
            const markupValue = Number(values.markup);
            const payload = {
                enabled: values.enabled ?? true,
                markup:
                    Number.isFinite(markupValue) && markupValue > 0
                        ? markupValue
                        : 1.0,
                mask_price_quantity: !!values.mask_price_quantity,
                brand_filters: values.brand_filter_type
                    ? {
                        type: values.brand_filter_type,
                        brands: parseIntListFromText(values.brand_ids_text),
                    }
                    : {},
                position_filters: values.position_filter_type
                    ? {
                        type: values.position_filter_type,
                        autoparts: parseIntListFromText(
                            values.position_ids_text
                        ),
                    }
                    : {},
                min_price: normalizeOptionalPositive(values.min_price),
                max_price: normalizeOptionalPositive(values.max_price),
                min_quantity: normalizeOptionalPositive(values.min_quantity),
                max_quantity: normalizeOptionalPositive(values.max_quantity),
                brand_markups: parseBrandMarkupsFromRows(values.brand_markups),
            };
            await updateCustomerPricelistSource(
                editingSourceUsage.customer_id,
                editingSourceUsage.customer_config_id,
                editingSourceUsage.source_id,
                payload
            );
            message.success("Источник в клиентском прайсе обновлен");
            setSourceUsageModalVisible(false);
            setEditingSourceUsage(null);
            sourceUsageForm.resetFields();
            await refreshProviderData();
        } catch (err) {
            console.error(err);
            message.error(
                err?.response?.data?.detail
                || "Не удалось обновить источник клиентского прайса"
            );
        } finally {
            setSourceUsageSaving(false);
        }
    };

    const pricelistReviewStatusMeta = {
        pending: { label: 'Ожидает решения', color: 'orange' },
        queued: { label: 'В очереди', color: 'blue' },
        processing: { label: 'Публикуется', color: 'processing' },
        approved: { label: 'Принят', color: 'green' },
        rejected: { label: 'Отклонён', color: 'red' },
        superseded: { label: 'Заменён новым', color: 'default' },
    };

    const formatReviewMoney = (value) => {
        const number = Number(value);
        if (!Number.isFinite(number)) return '—';
        return `${number.toLocaleString('ru-RU', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        })} руб.`;
    };

    const pricelistReviewExampleColumns = [
        {
            title: 'Бренд',
            dataIndex: 'brand',
            width: '14%',
        },
        {
            title: 'Артикул',
            dataIndex: 'oem_number',
            width: '16%',
        },
        {
            title: 'Наименование',
            dataIndex: 'name',
            ellipsis: true,
            render: (value) => value || '—',
        },
        {
            title: 'Остаток',
            dataIndex: 'quantity',
            width: '9%',
            align: 'right',
        },
        {
            title: 'Было',
            dataIndex: 'previous_price',
            width: '12%',
            align: 'right',
            render: formatReviewMoney,
        },
        {
            title: 'Стало',
            dataIndex: 'price',
            width: '12%',
            align: 'right',
            render: formatReviewMoney,
        },
        {
            title: 'Изменение',
            dataIndex: 'change_type',
            width: '12%',
            render: (value, row) => {
                if (value === 'new') return <Tag color="blue">Новая</Tag>;
                if (value === 'price_changed') {
                    const percent = Number(row.price_change_percent);
                    return (
                        <Tag color={percent > 0 ? 'red' : 'green'}>
                            {Number.isFinite(percent)
                                ? `${percent > 0 ? '+' : ''}${percent}%`
                                : 'Цена'}
                        </Tag>
                    );
                }
                return <Tag>Без изменения</Tag>;
            },
        },
    ];

    const pricelistReviewColumns = [
        {
            title: 'Обновление',
            key: 'source',
            render: (_, row) => (
                <Space direction="vertical" size={0}>
                    <Text strong>{row.config_name}</Text>
                    <Text type="secondary" style={{ wordBreak: 'break-all' }}>
                        {row.source_filename}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                        Получен: {formatMoscow(row.created_at)}
                    </Text>
                </Space>
            ),
        },
        {
            title: 'Статус и решение',
            key: 'status',
            width: '26%',
            render: (_, row) => {
                const meta = pricelistReviewStatusMeta[row.status] || {
                    label: row.status,
                    color: 'default',
                };
                return (
                    <Space direction="vertical" size={2}>
                        <Tag color={meta.color} style={{ margin: 0 }}>
                            {meta.label}
                        </Tag>
                        {row.decided_at ? (
                            <>
                                <Text style={{ fontSize: 12 }}>
                                    {row.decided_by_name || 'Пользователь удалён'}
                                    {', '}
                                    {formatMoscow(row.decided_at)}
                                </Text>
                                <Text type="secondary" style={{ fontSize: 12 }}>
                                    {row.decision_reason || '—'}
                                </Text>
                                {row.published_pricelist_id ? (
                                    <Text type="secondary" style={{ fontSize: 12 }}>
                                        Прайс #{row.published_pricelist_id}
                                    </Text>
                                ) : null}
                            </>
                        ) : (
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                Решение не принято
                            </Text>
                        )}
                    </Space>
                );
            },
        },
        {
            title: 'Объём',
            key: 'volume',
            width: '16%',
            render: (_, row) => (
                <Space direction="vertical" size={0}>
                    <Text>
                        Было: {Number(row.metrics?.previous_positions || 0)
                            .toLocaleString('ru-RU')}
                    </Text>
                    <Text>
                        Стало: {Number(row.metrics?.candidate_positions || 0)
                            .toLocaleString('ru-RU')}
                    </Text>
                    <Text type="secondary">
                        {Number(row.metrics?.positions_change_percent || 0) > 0
                            ? '+'
                            : ''}
                        {row.metrics?.positions_change_percent ?? 0}%
                    </Text>
                </Space>
            ),
        },
        {
            title: 'Действия',
            key: 'actions',
            width: '12%',
            render: (_, row) => (
                <Space size={4}>
                    <Tooltip title="Скачать и проверить">
                        <Button
                            size="small"
                            icon={<DownloadOutlined />}
                            loading={pricelistReviewActionId === row.id}
                            onClick={() => handleDownloadPricelistReview(row)}
                        />
                    </Tooltip>
                    {row.status === 'pending' ? (
                        <>
                            <Popconfirm
                                title="Принять и опубликовать этот файл?"
                                description="Именно сохранённый файл станет новым действующим прайсом."
                                okText="Принять"
                                cancelText="Отмена"
                                onConfirm={() => handleApprovePricelistReview(row)}
                            >
                                <Tooltip title="Принять и опубликовать">
                                    <Button
                                        size="small"
                                        type="primary"
                                        icon={<CheckCircleOutlined />}
                                        loading={pricelistReviewActionId === row.id}
                                    />
                                </Tooltip>
                            </Popconfirm>
                            <Tooltip title="Отклонить">
                                <Button
                                    size="small"
                                    danger
                                    icon={<CloseCircleOutlined />}
                                    onClick={() => openRejectPricelistReview(row)}
                                />
                            </Tooltip>
                        </>
                    ) : null}
                </Space>
            ),
        },
    ];

    const renderPricelistReviewDetails = (row) => (
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Alert
                type={row.status === 'pending' ? 'warning' : 'info'}
                showIcon
                message="Почему прайс остановлен"
                description={(row.reasons || []).map((reason) => (
                    <div key={reason}>• {reason}</div>
                ))}
            />
            {row.processing_error ? (
                <Alert
                    type="error"
                    showIcon
                    message="Последняя попытка публикации завершилась ошибкой"
                    description={row.processing_error}
                />
            ) : null}
            <Text strong>
                Примеры позиций для проверки
            </Text>
            <Table
                className="compact-table"
                rowKey={(item) => `${item.brand}-${item.oem_number}`}
                size="small"
                pagination={false}
                columns={pricelistReviewExampleColumns}
                dataSource={row.examples || []}
                locale={{ emptyText: 'Примеры не сформированы' }}
                tableLayout="fixed"
            />
        </Space>
    );

    // ===== Table columns for configs =====
    const intakeProblemByConfig = useMemo(() => {
        const карта = new Map();
        (intakeProblems || []).forEach((строка) => {
            карта.set(строка.provider_config_id, строка);
        });
        return карта;
    }, [intakeProblems]);

    const configColumns = [
        {
            title: "Прайс",
            key: "name_price",
            width: 340,
            render: (_, record) => {
                const проблема = intakeProblemByConfig.get(record.id);
                return (
                    <div>
                        <Text strong>
                            {record.name_price || <span style={{ color: "#ccc" }}>—</span>}
                        </Text>
                        {проблема && (
                            <Tooltip title={проблема.message}>
                                <Tag color="warning" style={{ marginLeft: 8 }}>
                                    {проблема.outcome === "quantity_rounded"
                                        ? "остатки округлены"
                                        : "прайс не загружен"}
                                </Tag>
                            </Tooltip>
                        )}
                        <div style={{ fontSize: 12, color: "#666" }}>
                            {record.name_mail
                                ? `Письмо: ${record.name_mail}`
                                : "Письмо: —"}
                        </div>
                        <div style={{ fontSize: 12, color: "#666" }}>
                            {getPriceInMailboxLabel(record.incoming_email_account_id)}
                        </div>
                    </div>
                );
            },
        },
        {
            title: "Статус",
            key: "status",
            width: 190,
            render: (_, record) => (
                <Space direction="vertical" size={4}>
                    <Space size={8}>
                        <Switch
                            size="small"
                            checked={Boolean(record.is_active)}
                            onChange={(checked) =>
                                handleToggleConfigActive(record.id, checked)
                            }
                        />
                        <span>Активна</span>
                    </Space>
                    <Space size={8}>
                        <Switch
                            size="small"
                            checked={!record.autopurchase_blocked}
                            onChange={(checked) =>
                                handleToggleConfigAutopurchaseBlocked(
                                    record.id,
                                    !checked
                                )
                            }
                        />
                        <span>Автозаказ</span>
                    </Space>
                    {providerData?.provider?.is_own_price && (
                        <Space size={8}>
                            <Switch
                                size="small"
                                checked={Boolean(record.use_for_order_insights)}
                                disabled={!record.is_active}
                                onChange={(checked) =>
                                    handleToggleConfigUseForOrderInsights(
                                        record.id,
                                        checked
                                    )
                                }
                            />
                            <span>Для сводки заказа</span>
                        </Space>
                    )}
                </Space>
            ),
        },
        {
            title: "Последний прайс",
            key: "latest_pricelist",
            width: 150,
            render: (_, record) => {
                if (!record.latest_pricelist) {
                    return <Tag color="default">Нет прайсов</Tag>;
                }
                return (
                    <div>
                        <Tag color={record.latest_pricelist.is_active ? "green" : "orange"}>
                            ID: {record.latest_pricelist.id}
                        </Tag>
                        <div style={{ fontSize: "12px", color: "#666" }}>
                            {record.latest_pricelist.date}
                        </div>
                    </div>
                );
            },
        },
        {
            title: "Действия",
            key: "actions",
            width: 150,
            fixed: "right",
            render: (_, record) => (
                <Space size={4} className="table-actions">
                    <Tooltip title="Загрузить файл">
                        <Button
                            icon={<UploadOutlined />}
                            size="small"
                            onClick={() => openUploadModal(record.id)}
                        />
                    </Tooltip>
                    <Tooltip title="Скачать прайс-лист из почты">
                        <Button
                            size="small"
                            icon={<CloudDownloadOutlined />}
                            loading={downloading[record.id]}
                            onClick={() => handleDownloadPricelist(record.id)}
                        />
                    </Tooltip>
                    <Tooltip title="Изменить">
                        <Button
                            type="primary"
                            size="small"
                            icon={<EditOutlined />}
                            onClick={() => openConfigModal(record)}
                        />
                    </Tooltip>
                    <Popconfirm
                        title="Удалить конфигурацию?"
                        description="Удалить конфигурацию и связанные прайс-листы? Действие необратимо"
                        onConfirm={() => handleDeleteConfig(record.id)}
                        okText="Да"
                        cancelText="Нет"
                    >
                        <Button type="primary" danger size="small" icon={<DeleteOutlined />} />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    const renderConfigDetails = (record) => {
        const cols = [
            ["OEM", record.oem_col],
            ["Кол-во", record.qty_col],
            ["Цена", record.price_col],
            ["Кратность", record.multiplicity_col],
            ["Название", record.name_col],
            ["Бренд", record.brand_col],
        ].filter(([, value]) => value !== null && value !== undefined);
        const mailingBrands = (record.mailing_included_brands || []).length;
        return (
            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: "8px 24px",
                }}
            >
                <div>
                    <Text type="secondary">Строка начала: </Text>
                    {record.start_row ?? "—"}
                </div>
                <div>
                    <Text type="secondary">Колонки: </Text>
                    {cols.map(([label, value]) => `${label} ${value}`).join(", ") || "—"}
                </div>
                <div>
                    <Text type="secondary">Доставка (дни): </Text>
                    {record.min_delivery_day ?? 1} – {record.max_delivery_day ?? 3}
                </div>
                <div>
                    <Text type="secondary">Исключения: </Text>
                    бренды {(record.excluded_brands || []).length}, позиции{" "}
                    {(record.exclude_positions || []).length}
                </div>
                <div>
                    <Text type="secondary">В рассылку: </Text>
                    {mailingBrands ? `${mailingBrands} брендов` : "все бренды"}
                </div>
                <div style={{ wordBreak: "break-all" }}>
                    <Text type="secondary">URL файла: </Text>
                    {record.file_url || "—"}
                </div>
            </div>
        );
    };

    const renderResponseMailbox = (record) => {
        const accountName = record?.inbox_email_account_name;
        const accountEmail = record?.inbox_email_account_email;
        if (accountName || accountEmail) {
            if (accountName && accountEmail) {
                return `${accountName} (${accountEmail})`;
            }
            return accountName || accountEmail;
        }
        const value = record?.inbox_email_account_id;
        if (!value) return <span style={{ color: "#999" }}>По умолчанию (orders_out)</span>;
        const account = responseEmailAccounts.find((item) => item.id === value);
        return account ? `${account.name} (${account.email})` : `ID ${value}`;
    };

    const responseConfigColumns = [
        {
            title: "Конфигурация",
            key: "name",
            width: 200,
            render: (_, record) => (
                <div>
                    <Text strong>{record.name}</Text>
                    <div style={{ fontSize: 12, color: "#666" }}>
                        {record.response_type === "file" ? "Файл" : "Текст письма"}
                    </div>
                </div>
            ),
        },
        {
            title: "Откуда",
            key: "source",
            width: 380,
            render: (_, record) => {
                const senders = record.sender_emails || [];
                return (
                    <div>
                        <div>{renderResponseMailbox(record)}</div>
                        <div style={{ fontSize: 12, color: "#666" }}>
                            Отправители:{" "}
                            {senders.length ? senders.map((email, index) => (
                                <span key={email} style={{ whiteSpace: "nowrap" }}>
                                    {email}{index < senders.length - 1 ? ", " : ""}
                                </span>
                            )) : <span style={{ color: "#999" }}>любой</span>}
                        </div>
                    </div>
                );
            },
        },
        {
            title: "Статус",
            dataIndex: "is_active",
            key: "is_active",
            width: 110,
            render: (value) => (
                <Tag color={value ? "green" : "default"}>
                    {value ? "Включена" : "Отключена"}
                </Tag>
            ),
        },
        {
            title: "Действия",
            key: "actions",
            width: 100,
            fixed: "right",
            render: (_, record) => (
                <Space size={4} className="table-actions">
                    <Tooltip title="Изменить">
                        <Button
                            type="primary"
                            size="small"
                            icon={<EditOutlined />}
                            onClick={() => openResponseConfigModal(record)}
                        />
                    </Tooltip>
                    <Popconfirm
                        title="Удалить конфигурацию ответа?"
                        description="Действие необратимо"
                        onConfirm={() => handleDeleteResponseConfig(record.id)}
                        okText="Да"
                        cancelText="Нет"
                    >
                        <Button type="primary" danger size="small" icon={<DeleteOutlined />} />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    const renderResponseConfigDetails = (record) => {
        const afterArticle = {
            number: "Число",
            text: "Текст",
        }[record.value_after_article_type] || "Число или текст";
        return (
            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                    gap: "8px 24px",
                }}
            >
                <div style={{ wordBreak: "break-all" }}>
                    <Text type="secondary">Тема (regex): </Text>
                    {record.subject_pattern || "любая"}
                </div>
                <div>
                    <Text type="secondary">Режим исключений: </Text>
                    {record.auto_confirm_unmentioned_items ? "включен" : "выключен"}
                </div>
                <div>
                    <Text type="secondary">Таймер без ответа: </Text>
                    {record.auto_confirm_after_minutes
                        ? `${record.auto_confirm_after_minutes} + ${record.auto_confirm_grace_minutes ?? 0} мин`
                        : "—"}
                </div>
                <div>
                    <Text type="secondary">Режим файла: </Text>
                    {record.response_type !== "file"
                        ? "—"
                        : (record.file_payload_type === "document" ? "документ" : "ответ")}
                </div>
                <div>
                    <Text type="secondary">Логика после артикула: </Text>
                    {afterArticle}
                </div>
            </div>
        );
    };

    const sourceUsageColumns = [
        {
            title: "Клиент",
            key: "customer",
            render: (_, record) => (
                <div>
                    <Text strong>
                        {record.customer_name || `Клиент #${record.customer_id}`}
                    </Text>
                    <div style={{ fontSize: 12, color: "#666" }}>
                        Конфиг клиента:{" "}
                        {record.customer_config_name
                            || `#${record.customer_config_id}`}
                    </div>
                </div>
            ),
        },
        {
            title: "Конфиг поставщика",
            key: "provider_config",
            render: (_, record) => (
                record.provider_config_name
                || `Конфиг #${record.provider_config_id}`
            ),
        },
        {
            title: "Включено",
            dataIndex: "enabled",
            key: "enabled",
            width: 100,
            render: (value) => (
                <Tag color={value ? "green" : "default"}>
                    {value ? "Да" : "Нет"}
                </Tag>
            ),
        },
        {
            title: "Действия",
            key: "actions",
            width: 100,
            fixed: "right",
            render: (_, record) => (
                <Tooltip title="Изменить">
                    <Button
                        type="primary"
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => openSourceUsageModal(record)}
                    />
                </Tooltip>
            ),
        },
    ];

    const renderSourceUsageDetails = (record) => (
        <div
            style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "8px 24px",
            }}
        >
            <div>
                <Text type="secondary">Наценка: </Text>
                {Number(record.markup || 1).toFixed(3)}
            </div>
            <div>
                <Text type="secondary">Маскировка: </Text>
                {record.mask_price_quantity ? "цена/остаток" : "нет"}
            </div>
            <div>
                <Text type="secondary">Фильтры: </Text>
                {formatSourceUsageFilters(record)}
            </div>
        </div>
    );

    const externalReferenceColumns = [
        {
            title: "Источник",
            dataIndex: "source_system",
            key: "source_system",
            width: '14%',
            render: (value) => <Tag color="geekblue">{value || "—"}</Tag>,
        },
        {
            title: "External supplier_id",
            dataIndex: "external_supplier_id",
            key: "external_supplier_id",
            width: '18%',
            render: (value) => value ?? <Text type="secondary">Не задан</Text>,
        },
        {
            title: "Имя / линия качества",
            dataIndex: "external_supplier_name",
            key: "external_supplier_name",
            render: (value) => value || <Text type="secondary">Не задано</Text>,
        },
        {
            title: "Статус",
            dataIndex: "is_active",
            key: "is_active",
            width: '10%',
            render: (value) => (
                <Tag color={value ? "green" : "default"}>
                    {value ? "Активна" : "Отключена"}
                </Tag>
            ),
        },
        {
            title: "Действия",
            key: "actions",
            width: '14%',
            render: (_, record) => (
                <Space size="small">
                    <Button
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => openExternalRefModal(record)}
                    />
                    <Button
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        onClick={() => handleDeleteExternalRef(record.id)}
                    />
                </Space>
            ),
        },
    ];

    if (loading) {
        return (
            <div style={{ display: "flex", justifyContent: "center", padding: 50 }}>
                <Spin size="large" />
            </div>
        );
    }

    return (
        <div className="page-shell">
            <div className="page-header-actions">
                {!embedded && (
                    <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/providers')}>
                        Назад к списку
                    </Button>
                )}

                {!isNew && !embedded && (
                    <Popconfirm
                        title="Удалить поставщика?"
                        description="Это действие необратимо"
                        onConfirm={handleDeleteProvider}
                        okText="Да"
                        cancelText="Нет"
                    >
                        <Button danger>Удалить поставщика</Button>
                    </Popconfirm>
                )}
            </div>

            <Title level={2}>
                {isNew
                    ? "Создание поставщика"
                    : `Поставщик: ${providerData?.provider?.name ?? "..."}`}
            </Title>

            <Tabs
                activeKey={isNew ? "main" : pageTab}
                onChange={handlePageTabChange}
                tabBarStyle={isNew ? { display: "none" } : undefined}
                items={[
                    {
                        key: "main",
                        label: "Поставщик",
                        forceRender: true,
                        children: (
                            <>
            {/* Форма поставщика */}
            <Card title="Основная информация" style={{ marginBottom: 20 }}>
                <Form
                    form={providerForm}
                    layout="vertical"
                    onFinish={handleProviderSubmit}
                    onFinishFailed={({ errorFields }) => {
                        message.error('Не отправлено: проверьте обязательные поля');
                        if (errorFields?.length) {
                            Modal.error({
                                title: 'Ошибки формы',
                                content: (
                                    <ul style={{ paddingLeft: 18, margin: 0 }}>
                                        {errorFields.map((field) => (
                                            <li key={field.name.join('.')}>
                                                {field.errors?.[0] || field.name.join('.')}
                                            </li>
                                        ))}
                                    </ul>
                                ),
                            });
                            const failedField = String(errorFields[0].name?.[0] ?? "");
            const requisiteFields = [
                "legal_name", "label_name", "company_type", "legal_address",
                "postal_address", "phone", "additional_phone", "vat_rate",
                "credit_limit", "bank_bik", "bank_name", "bank_city",
                "bank_account", "correspondent_account",
                "one_c_contract_name", "one_c_contract_number",
                "one_c_contract_date", "one_c_contract_guid",
            ];
            const orderFields = [
                "split_orders_by_pricelist", "order_schedule_enabled",
                "order_stub_enabled", "order_stub_email",
                "order_schedule_days", "order_schedule_times",
                "return_allowed", "return_window_days",
                "return_blocked_brands", "return_request_email",
            ];
            if (requisiteFields.includes(failedField)) {
                setProviderFormTab("requisites");
            } else if (orderFields.includes(failedField)) {
                setProviderFormTab("orders");
            } else {
                setProviderFormTab("main");
            }
            window.setTimeout(
                () => providerForm.scrollToField(errorFields[0].name),
                100
            );
                        }
                    }}
                    scrollToFirstError
                >
                    <Tabs
                        activeKey={providerFormTab}
                        onChange={setProviderFormTab}
                        items={[
                            {
                                key: "main",
                                label: "Основное",
                                forceRender: true,
                                children: (
                                    <>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", columnGap: 16 }}>
                    <Form.Item
                        name="name"
                        label="Название"
                        rules={[
                            { required: true, whitespace: true, message: 'Введите название поставщика' },
                            { validator: (_, v) => {
                                    const val = (v ?? '').trim();
                                    if (!val) return Promise.reject('Название не может быть пустым');
                                    return Promise.resolve();
                                }
                            }
                        ]}
                        normalize={(v) => (v ?? '').trim()}
                    >
                        <Input placeholder="Название поставщика" />
                    </Form.Item>

                    <Form.Item
                        name="type_prices"
                        label="Тип цены поставщика"
                        rules={[{ required: true, message: "Выберите тип цен" }]}
                    >
                        <Select
                            options={providerPriceTypeOptions}
                            placeholder="Выберите тип цен"
                            onChange={(value) => {
                                // Опт по умолчанию с НДС 22%, остальные типы цен
                                // без НДС; явно выбранную ставку не трогаем.
                                const currentRate = Number(
                                    providerForm.getFieldValue("vat_rate") || 0
                                );
                                const nextRate = deriveVatPayerFromPriceType(value)
                                    ? (currentRate > 0 ? currentRate : 22)
                                    : 0;
                                providerForm.setFieldsValue({
                                    vat_rate: nextRate,
                                    is_vat_payer: nextRate > 0,
                                });
                            }}
                        />
                    </Form.Item>

                    <Form.Item
                        name="default_delivery_method"
                        label="Способ доставки по умолчанию"
                        rules={[{
                            required: true,
                            message: "Выберите способ доставки",
                        }]}
                        extra="Используется как базовый вариант для этого поставщика."
                    >
                        <Select
                            options={deliveryMethodOptions}
                            placeholder="Выберите способ доставки"
                        />
                    </Form.Item>

                    <Form.Item
                        name="default_warehouse_id"
                        label="Склад по умолчанию"
                        rules={[{ required: true, message: "Выберите склад по умолчанию" }]}
                        extra="Используется для входящих документов и первичного размещения товара."
                    >
                        <Select
                            placeholder="Выберите склад"
                            options={warehouseOptions.map((warehouse) => ({
                                value: warehouse.id,
                                label: warehouse.name,
                            }))}
                        />
                    </Form.Item>

                    </div>
                    <Divider orientation="left">
                        Роль товара при поступлении
                    </Divider>

                    <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 16 }}
                        message="Правило применяется при проведении нового поступления"
                        description={(
                            "Уже проведённые партии не изменяются. "
                            + "Для смешанного поставщика позиция без точного "
                            + "правила останется обычным товаром."
                        )}
                    />

                    <Form.Item
                        name="inventory_policy"
                        label="Правило поставщика"
                        rules={[{
                            required: true,
                            message: "Выберите правило поступления",
                        }]}
                    >
                        <Select
                            options={inventoryPolicyOptions}
                            disabled={user?.role !== "admin"}
                        />
                    </Form.Item>

                    <Form.Item
                        name="inventory_policy_note"
                        label="Пояснение к правилу"
                        extra="Например: материалом считаются только позиции из списка исключений."
                    >
                        <Input.TextArea
                            rows={2}
                            maxLength={1000}
                            disabled={user?.role !== "admin"}
                        />
                    </Form.Item>

                    <Divider orientation="left">Контакты и реквизиты</Divider>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", columnGap: 16 }}>
                    <Form.Item
                        name="email_contact"
                        label="Контактный Email"
                        rules={[{ type: "email", message: "Введите корректный email" }]}
                    >
                        <Input placeholder="contact@provider.com" />
                    </Form.Item>

                    <Form.Item
                        name="email_incoming_price"
                        label="Email входящих прайсов"
                        rules={[{ type: "email", message: "Введите корректный email" }]}
                    >
                        <Input placeholder="prices@provider.com" />
                    </Form.Item>

                    <Form.Item
                        name="inn"
                        label="ИНН"
                        extra="Используется для автопривязки контрагента Диадока по ИНН"
                    >
                        <Input placeholder="7701234567" maxLength={32} />
                    </Form.Item>

                    <Form.Item name="kpp" label="КПП">
                        <Input placeholder="770101001" maxLength={32} />
                    </Form.Item>

                    </div>
                    <Divider orientation="left">Описание</Divider>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", columnGap: 16 }}>

                    <Form.Item name="description" label="Описание">
                        <Input.TextArea rows={3} placeholder="Описание поставщика" />
                    </Form.Item>

                    <Form.Item name="comment" label="Комментарий">
                        <Input.TextArea rows={2} placeholder="Дополнительные комментарии" />
                    </Form.Item>

                    </div>
                    <Divider orientation="left">Флаги</Divider>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", columnGap: 16 }}>
                    <Form.Item
                        name="is_own_price"
                        label="Наш прайс"
                        valuePropName="checked"
                    >
                        <Switch />
                    </Form.Item>

                    <Form.Item
                        name="is_vat_payer"
                        label="Плательщик НДС"
                        valuePropName="checked"
                        extra="Заполняется автоматически по выбранной ставке НДС."
                    >
                        <Switch disabled />
                    </Form.Item>

                    <Form.Item
                        name="autopurchase_blocked"
                        label="Исключить поставщика из автозаказа"
                        valuePropName="checked"
                        extra={
                            "Если включено, автозаказ не будет выбирать этого " +
                            "поставщика среди site-предложений и конфигов."
                        }
                    >
                        <Switch checkedChildren="Блок" unCheckedChildren="Можно" />
                    </Form.Item>

                    <Form.Item
                        name="autopurchase_block_reason"
                        label="Причина исключения из автозаказа"
                    >
                        <Input.TextArea
                            rows={2}
                            placeholder="Например: временно не заказываем, плохое исполнение, ручная проверка"
                        />
                    </Form.Item>

                    </div>
                                    </>
                                ),
                            },
                            {
                                key: "requisites",
                                label: "Реквизиты",
                                forceRender: true,
                                children: (
                                    <>
                    {user?.role === "admin" && <>
                    <Divider orientation="left">Договор для обмена с 1С:УНФ</Divider>
                    <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 16 }}
                        message="Основной договор этого поставщика"
                        description="Для передачи поступления в УНФ укажите название договора. Если договор уже есть в УНФ, добавьте его идентификатор 1С: тогда обмен свяжет документ с существующим договором. Без идентификатора договор будет создан в УНФ при первом обмене."
                    />
                    <Form.Item name="one_c_contract_name" label="Название договора в 1С">
                        <Input maxLength={255} placeholder="Основной договор поставки" />
                    </Form.Item>
                    <Space wrap size="middle" style={{ width: "100%" }}>
                        <Form.Item name="one_c_contract_number" label="Номер договора" style={{ minWidth: 220 }}>
                            <Input maxLength={100} />
                        </Form.Item>
                        <Form.Item name="one_c_contract_date" label="Дата договора" style={{ minWidth: 220 }}>
                            <Input type="date" />
                        </Form.Item>
                    </Space>
                    <Form.Item
                        name="one_c_contract_guid"
                        label="Идентификатор существующего договора в 1С (UUID)"
                        extra="Оставьте пустым, если договор должен быть создан обменом."
                        rules={[{
                            pattern: /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
                            message: "Введите UUID договора 1С",
                        }]}
                    >
                        <Input placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" maxLength={36} />
                    </Form.Item>
                    </>}

                    {providerId ? (
                        <>
                            <Divider orientation="left">Договоры с поставщиком</Divider>
                            <ClientContractsSection
                                clientId={providerId}
                                role="supplier"
                                onMainLoaded={syncMainContractToForm}
                            />
                        </>
                    ) : null}

                    <Divider orientation="left">
                        Юридические и банковские реквизиты
                    </Divider>

                    <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 16 }}
                        message="Синхронизация с Parts-Soft дополняет только пустые поля"
                        description="Название поставщика используется внутри системы. Юридическое название и реквизиты можно использовать в документах. Уже заполненные здесь значения Parts-Soft не перезаписывает."
                    />

                    <Form.Item name="legal_name" label="Юридическое название">
                        <Input placeholder='Например: ООО «ФРОЗА МСК»' maxLength={512} />
                    </Form.Item>

                    <Form.Item name="label_name" label="Название на этикетках"
                        extra="Если не указано, на этикетках печатается название поставщика.">
                        <Input maxLength={255} allowClear />
                    </Form.Item>

                    <Form.Item name="company_type" label="Тип организации">
                        <Input placeholder="ООО, АО, ИП" maxLength={128} />
                    </Form.Item>

                    <Form.Item name="legal_address" label="Юридический адрес">
                        <Input.TextArea rows={2} />
                    </Form.Item>

                    <Form.Item name="postal_address" label="Адрес доставки / почтовый адрес">
                        <Input.TextArea rows={2} />
                    </Form.Item>

                    <Space wrap size="middle" style={{ width: "100%" }}>
                        <Form.Item name="phone" label="Телефон" style={{ minWidth: 280 }}>
                            <Input maxLength={64} />
                        </Form.Item>
                        <Form.Item
                            name="additional_phone"
                            label="Дополнительный телефон"
                            style={{ minWidth: 280 }}
                        >
                            <Input maxLength={64} />
                        </Form.Item>
                        <Form.Item
                            name="vat_rate"
                            label="НДС поставщика"
                            style={{ minWidth: 180 }}
                            extra="Ставка, по которой поставщик продаёт нам."
                        >
                            <Select
                                options={providerVatRateOptions(watchedVatRate)}
                                onChange={(value) =>
                                    providerForm.setFieldsValue({
                                        is_vat_payer: Number(value) > 0,
                                    })
                                }
                            />
                        </Form.Item>
                        <Form.Item
                            name="credit_limit"
                            label="Кредитный лимит"
                            style={{ minWidth: 220 }}
                        >
                            <InputNumber min={0} precision={2} style={{ width: "100%" }} />
                        </Form.Item>
                    </Space>

                    <Space wrap size="middle" style={{ width: "100%" }}>
                        <Form.Item name="bank_bik" label="БИК" style={{ minWidth: 220 }}>
                            <Input maxLength={32} />
                        </Form.Item>
                        <Form.Item name="bank_name" label="Банк" style={{ minWidth: 360 }}>
                            <Input maxLength={255} />
                        </Form.Item>
                        <Form.Item name="bank_city" label="Город банка" style={{ minWidth: 240 }}>
                            <Input maxLength={255} />
                        </Form.Item>
                    </Space>

                    <Space wrap size="middle" style={{ width: "100%" }}>
                        <Form.Item
                            name="bank_account"
                            label="Расчётный счёт"
                            style={{ minWidth: 320 }}
                        >
                            <Input maxLength={64} />
                        </Form.Item>
                        <Form.Item
                            name="correspondent_account"
                            label="Корреспондентский счёт"
                            style={{ minWidth: 320 }}
                        >
                            <Input maxLength={64} />
                        </Form.Item>
                    </Space>

                                    </>
                                ),
                            },
                            {
                                key: "orders",
                                label: "Заказы и возвраты",
                                forceRender: true,
                                children: (
                                    <>
                    <Divider orientation="left">Формирование и отправка заказов</Divider>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", columnGap: 16 }}>
                    <Form.Item
                        name="split_orders_by_pricelist"
                        label="Отдельный заказ по каждому прайсу"
                        valuePropName="checked"
                        extra={
                            "Если включено, позиции из разных прайсов этого " +
                            "поставщика попадут в разные заказы и будут " +
                            "отправлены отдельными файлами."
                        }
                    >
                        <Switch checkedChildren="Раздельно" unCheckedChildren="Общий" />
                    </Form.Item>
                    <Form.Item
                        name="order_schedule_enabled"
                        label="Индивидуальное время отправки заказов"
                        valuePropName="checked"
                        extra="Если включено, это расписание заменяет общее для данного поставщика. Укажите хотя бы одно время по Москве."
                    >
                        <Switch />
                    </Form.Item>
                    <Form.Item
                        name="order_stub_enabled"
                        label="Заглушка отправки заказов"
                        valuePropName="checked"
                        extra={
                            "Включено: автоматические заказы этому поставщику " +
                            "уходят не ему, а на адрес заглушки (тестовый режим). " +
                            "Выключите, когда готовы отправлять заказы поставщику " +
                            "по-настоящему. Ручные заказы из поиска предложений " +
                            "заглушка не затрагивает."
                        }
                    >
                        <Switch
                            checkedChildren="Заглушка"
                            unCheckedChildren="Боевой"
                            disabled={user?.role !== "admin"}
                        />
                    </Form.Item>
                    <Form.Item
                        name="order_stub_email"
                        label="Email заглушки для этого поставщика"
                        extra="Пусто — используется общий адрес заглушки из настроек."
                    >
                        <Input
                            placeholder="Общий адрес из настроек"
                            disabled={user?.role !== "admin"}
                        />
                    </Form.Item>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", columnGap: 16 }}>
                    <Form.Item name="order_schedule_days" label="Дни недели">
                        <Select
                            mode="multiple"
                            options={dayOptions}
                            placeholder="Выберите дни"
                        />
                    </Form.Item>
                    <Form.Item name="order_schedule_times" label="Время отсечки и отправки (МСК, HH:MM)">
                        <Select
                            mode="multiple"
                            options={timeOptions}
                            placeholder="Выберите время"
                        />
                    </Form.Item>

                    </div>
                    <Divider orientation="left">Возвраты (рекламации)</Divider>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", columnGap: 16 }}>
                    <Form.Item
                        name="return_allowed"
                        label="Принимает возвраты"
                        valuePropName="checked"
                        extra="Если выключено — система не будет предлагать оформлять возврат этому поставщику."
                    >
                        <Switch />
                    </Form.Item>

                    <Form.Item
                        name="return_window_days"
                        label="Срок возврата поставщику, дней"
                        extra="Сколько дней от нашего поступления поставщик принимает возврат. Пусто — ограничение по сроку не проверяется."
                    >
                        <InputNumber min={0} step={1} style={{ width: "100%" }} placeholder="напр. 30" />
                    </Form.Item>

                    <Form.Item
                        name="return_blocked_brands"
                        label="Бренды без возврата"
                        extra="Бренды, которые этот поставщик не принимает обратно. Введите и нажмите Enter."
                    >
                        <Select
                            mode="tags"
                            tokenSeparators={[",", " "]}
                            placeholder="напр. LUK, SACHS"
                            style={{ width: "100%" }}
                        />
                    </Form.Item>

                    <Form.Item
                        name="return_request_email"
                        label="Email для запросов возврата"
                        extra="На этот адрес уйдёт письмо с просьбой согласовать возврат."
                    >
                        <Input placeholder="returns@supplier.ru" />
                    </Form.Item>

                    </div>
                                    </>
                                ),
                            },
                        ]}
                    />

                    <Form.Item
                        style={{ position: "sticky", bottom: 0, zIndex: 5, background: "var(--ant-color-bg-container, #fff)", padding: "12px 0", margin: 0, borderTop: "1px solid #f0f0f0" }}
                    >
                        {isNew ? (
                            <Button
                                type="primary"
                                htmlType="submit"
                                loading={saving}
                                icon={<SaveOutlined />}
                            >
                                Создать поставщика
                            </Button>
                        ) : (
                            <Popconfirm
                                title="Сохранить изменения поставщика?"
                                description="Проверьте данные перед сохранением."
                                okText="Сохранить"
                                cancelText="Отмена"
                                onConfirm={() => providerForm.submit()}
                            >
                                <Button
                                    type="primary"
                                    loading={saving}
                                    icon={<SaveOutlined />}
                                >
                                    Сохранить изменения
                                </Button>
                            </Popconfirm>
                        )}
                    </Form.Item>
                </Form>
            </Card>

                            </>
                        ),
                    },
                    ...(!isNew && providerData ? [
                    {
                        key: "prices",
                        label: `Прайс-листы (${(providerData.pricelist_configs || []).length})`,
                        children: (
                            <>
                    {/* Конфигурации прайс-листов */}
                    <Card
                        title="Конфигурации прайс-листов"
                        extra={
                            <Button type="primary" icon={<PlusOutlined />} onClick={() => openConfigModal()}>
                                Добавить конфигурацию
                            </Button>
                        }
                    >
                        {intakeProblems.length > 0 && (
                            <Alert
                                showIcon
                                type="warning"
                                style={{ marginBottom: 16 }}
                                message={
                                    intakeProblems.length === 1
                                        ? "Одна конфигурация требует внимания"
                                        : `Конфигураций требует внимания: ${intakeProblems.length}`
                                }
                                description={
                                    <div>
                                        {intakeProblems.map((проблема) => (
                                            <div
                                                key={проблема.provider_config_id}
                                                style={{ marginBottom: 8 }}
                                            >
                                                <Text strong>
                                                    {проблема.config_name
                                                        || `конфигурация ${проблема.provider_config_id}`}
                                                </Text>
                                                {проблема.detected_at && (
                                                    <Text type="secondary">
                                                        {" · "}
                                                        {new Date(проблема.detected_at)
                                                            .toLocaleString("ru-RU")}
                                                    </Text>
                                                )}
                                                <div>{проблема.message}</div>
                                                {проблема.outcome === "no_matching_email" && (
                                                    <Text type="secondary">
                                                        Писем от поставщика просмотрено:{" "}
                                                        {проблема.emails_seen}, подошло:{" "}
                                                        {проблема.emails_matched}. Шаблон имени
                                                        файла: {проблема.filename_pattern || "не задан"}
                                                        {проблема.subject_pattern
                                                            ? `, тема письма: ${проблема.subject_pattern}`
                                                            : ", тема письма не задана"}
                                                        .
                                                    </Text>
                                                )}
                                                {проблема.outcome === "only_already_loaded_emails" && (
                                                    <Text type="secondary">
                                                        Уже загружавшихся писем пропущено:{" "}
                                                        {проблема.skipped_old_uid}.
                                                    </Text>
                                                )}
                                                {проблема.rounding_warning
                                                    && проблема.outcome !== "quantity_rounded" && (
                                                    <div>
                                                        <Text type="secondary">
                                                            {проблема.rounding_warning}
                                                        </Text>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                }
                            />
                        )}
                        <Table
                            className="compact-table"
                            rowKey="id"
                            columns={configColumns}
                            dataSource={providerData.pricelist_configs || []}
                            pagination={false}
                            size="middle"
                            locale={{ emptyText: "Конфигурации не настроены" }}
                            expandable={{
                                expandedRowRender: renderConfigDetails,
                                expandRowByClick: false,
                            }}
                        />
                    </Card>

                    {user?.role === 'admin' ? (
                        <div ref={pricelistReviewsCardRef}>
                            <Card
                                title={(
                                    <Space>
                                        <span>Проверка обновлений прайса</span>
                                        {pricelistReviews.some(
                                            (row) => row.status === 'pending'
                                        ) ? (
                                                <Tag color="orange">
                                                    Ожидают решения:{' '}
                                                    {pricelistReviews.filter(
                                                        (row) => (
                                                            row.status
                                                            === 'pending'
                                                        )
                                                    ).length}
                                                </Tag>
                                            ) : null}
                                        {hasRunningPricelistReview ? (
                                            <Tag color="processing">
                                                Фоновая публикация выполняется
                                            </Tag>
                                        ) : null}
                                    </Space>
                                )}
                                style={{ marginBottom: 20 }}
                                extra={(
                                    <Button
                                        size="small"
                                        onClick={loadPricelistReviews}
                                        loading={pricelistReviewsLoading}
                                    >
                                        Обновить
                                    </Button>
                                )}
                            >
                                <Alert
                                    type="info"
                                    showIcon
                                    style={{ marginBottom: 16 }}
                                    message="Скачать и проверить не изменяет действующий прайс"
                                    description="Файл скачивается в исходном виде. После сверки выберите «Принять и опубликовать» либо «Отклонить» и укажите причину."
                                />
                                <Table
                                    className="compact-table"
                                    rowKey="id"
                                    loading={pricelistReviewsLoading}
                                    columns={pricelistReviewColumns}
                                    tableLayout="fixed"
                                    dataSource={pricelistReviews}
                                    pagination={{ pageSize: 10 }}
                                    expandable={{
                                        expandedRowKeys:
                                            expandedPricelistReviewIds,
                                        onExpandedRowsChange:
                                            setExpandedPricelistReviewIds,
                                        expandedRowRender:
                                            renderPricelistReviewDetails,
                                        rowExpandable: (row) => (
                                            (row.reasons || []).length > 0
                                            || (row.examples || []).length > 0
                                        ),
                                    }}
                                    locale={{
                                        emptyText: (
                                            'Заблокированных обновлений пока нет'
                                        ),
                                    }}
                                />
                            </Card>
                        </div>
                    ) : null}

                    <Card
                        title="Использование в прайсах клиентов"
                        style={{ marginTop: 16 }}
                    >
                        <Table
                            className="compact-table"
                            rowKey="source_id"
                            columns={sourceUsageColumns}
                            dataSource={
                                providerData.customer_pricelist_sources_usage
                                || []
                            }
                            pagination={{ pageSize: 10 }}
                            size="middle"
                            locale={{
                                emptyText: (
                                    "Этот поставщик пока не добавлен "
                                    + "в источники клиентских прайсов"
                                ),
                            }}
                            expandable={{
                                expandedRowRender: renderSourceUsageDetails,
                            }}
                        />
                    </Card>

                    <ProviderPricelistAnalyticsSection
                        providerId={providerId}
                        refreshKey={analyticsRefreshKey}
                    />

                    <ProviderPricelistExplorer
                        providerId={providerId}
                        configs={providerData.pricelist_configs || []}
                    />

                    <Card title="История оповещений о просрочке" style={{ marginTop: 16 }}>
                        <Table
                            className="compact-table"
                            rowKey="id"
                            loading={alertsLoading}
                            dataSource={staleAlerts}
                            pagination={{ pageSize: 10 }}
                            columns={[
                                {
                                    title: "Дата",
                                    dataIndex: "created_at",
                                    key: "created_at",
                                    render: (value) => formatMoscow(value),
                                },
                                {
                                    title: "Прайс",
                                    dataIndex: "provider_config_id",
                                    key: "provider_config_id",
                                    render: (value) => {
                                        const cfg = providerData?.pricelist_configs?.find(
                                            (c) => c.id === value
                                        );
                                        return cfg?.name_price || `#${value}`;
                                    },
                                },
                                {
                                    title: "Дней без обновления",
                                    dataIndex: "days_diff",
                                    key: "days_diff",
                                },
                                {
                                    title: "Последний прайс",
                                    dataIndex: "last_price_date",
                                    key: "last_price_date",
                                },
                            ]}
                        />
                    </Card>

                    {/* Информация о последнем письме */}
                    {providerData.provider?.last_email_uid && (
                        <Card title="Последний Email UID" style={{ marginTop: 20 }}>
                            <div>
                                <Text strong>UID: </Text>
                                <Text>{providerData.provider.last_email_uid.uid}</Text>
                            </div>
                            {providerData.provider.last_email_uid.updated_at && (
                                <div>
                                    <Text strong>Обновлен: </Text>
                                    <Text>
                                        {formatMoscow(
                                            providerData.provider.last_email_uid.updated_at
                                        )}
                                    </Text>
                                </div>
                            )}
                        </Card>
                    )}
                            </>
                        ),
                    },
                    {
                        key: "responses",
                        label: `Ответы поставщика (${(providerData.supplier_response_configs || []).length})`,
                        children: (
                            <>
                    <Card
                        title="Конфигурации ответов поставщиков"
                        style={{ marginTop: 16 }}
                        extra={
                            <Button
                                type="primary"
                                icon={<PlusOutlined />}
                                onClick={() => openResponseConfigModal()}
                            >
                                Добавить конфигурацию
                            </Button>
                        }
                    >
                        <Table
                            className="compact-table"
                            rowKey="id"
                            columns={responseConfigColumns}
                            dataSource={providerData.supplier_response_configs || []}
                            pagination={false}
                            size="middle"
                            locale={{ emptyText: "Конфигурации ответов не настроены" }}
                            expandable={{
                                expandedRowRender: renderResponseConfigDetails,
                            }}
                        />
                    </Card>

                            </>
                        ),
                    },
                    {
                        key: "rules",
                        label: "Правила и связи",
                        children: (
                            <>
                    <Card
                        title="Точные правила по номенклатуре"
                        style={{ marginBottom: 20 }}
                        extra={user?.role === "admin" ? (
                            <Button
                                type="primary"
                                icon={<PlusOutlined />}
                                onClick={() => openInventoryRuleModal()}
                            >
                                Добавить правило
                            </Button>
                        ) : null}
                    >
                        <Text type="secondary">
                            Точное правило имеет приоритет над общим правилом
                            поставщика. Готовая продукция DragonZap здесь не
                            назначается: она появляется только после выпуска.
                        </Text>
                        <Table
                            className="compact-table"
                            style={{ marginTop: 16 }}
                            rowKey="id"
                            loading={inventoryRulesLoading}
                            dataSource={inventoryRules}
                            pagination={{ pageSize: 10, hideOnSinglePage: true }}
                            tableLayout="fixed"
                            columns={[
                                {
                                    title: "Номенклатура",
                                    key: "autopart",
                                    render: (_, rule) => (
                                        <Space direction="vertical" size={0}>
                                            <Text strong>
                                                {rule.autopart_brand || "Без бренда"}
                                                {" · "}
                                                {rule.autopart_oem}
                                            </Text>
                                            <Text type="secondary">
                                                {rule.autopart_name || "Без названия"}
                                            </Text>
                                        </Space>
                                    ),
                                },
                                {
                                    title: "Роль",
                                    dataIndex: "inventory_role",
                                    width: '16%',
                                    render: (value) => (
                                        <Tag color={
                                            value === "dragonzap_material"
                                                ? "gold"
                                                : "blue"
                                        }>
                                            {inventoryRoleOptions.find(
                                                (option) => option.value === value
                                            )?.label || value}
                                        </Tag>
                                    ),
                                },
                                {
                                    title: "Причина",
                                    dataIndex: "reason",
                                    render: (value) => value || "—",
                                },
                                {
                                    title: "Изменено",
                                    key: "updated",
                                    width: '14%',
                                    render: (_, rule) => (
                                        <Space direction="vertical" size={0}>
                                            <Text>
                                                {rule.updated_by_name || "Система"}
                                            </Text>
                                            <Text type="secondary">
                                                {formatMoscow(rule.updated_at)}
                                            </Text>
                                        </Space>
                                    ),
                                },
                                {
                                    title: "Статус",
                                    dataIndex: "is_active",
                                    width: '10%',
                                    render: (value) => (
                                        <Tag color={value ? "green" : "default"}>
                                            {value ? "Активно" : "Выключено"}
                                        </Tag>
                                    ),
                                },
                                {
                                    title: "Действия",
                                    key: "actions",
                                    width: '10%',
                                    render: (_, rule) => user?.role === "admin" ? (
                                        <Space>
                                            <Button
                                                type="text"
                                                icon={<EditOutlined />}
                                                onClick={() => (
                                                    openInventoryRuleModal(rule)
                                                )}
                                            />
                                            <Popconfirm
                                                title="Удалить правило?"
                                                okText="Удалить"
                                                cancelText="Отмена"
                                                onConfirm={() => (
                                                    removeInventoryRule(rule.id)
                                                )}
                                            >
                                                <Button
                                                    type="text"
                                                    danger
                                                    icon={<DeleteOutlined />}
                                                />
                                            </Popconfirm>
                                        </Space>
                                    ) : "—",
                                },
                            ]}
                        />
                    </Card>

                    {/* Аббревиатуры */}
                    <Card
                        title="Аббревиатуры"
                        extra={
                            <Button type="primary" icon={<PlusOutlined />} onClick={() => openAbbrModal()}>
                                Добавить
                            </Button>
                        }
                        style={{ marginBottom: 20 }}
                    >
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                            {providerData.abbreviations?.length ? (
                                providerData.abbreviations.map((abbr) => (
                                    <Tag
                                        key={abbr.id}
                                        color="blue"
                                        closable
                                        onClose={(e) => {
                                            e.preventDefault();
                                            handleDeleteAbbr(abbr.id);
                                        }}
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: 6,
                                            cursor: "pointer",
                                            paddingInline: 10,
                                            height: 28,
                                        }}
                                        onClick={() => openAbbrModal(abbr)}
                                    >
                                        {abbr.abbreviation}
                                        <EditOutlined style={{ fontSize: 12 }} />
                                    </Tag>
                                ))
                            ) : (
                                <Text type="secondary">Аббревиатуры не добавлены</Text>
                            )}
                        </div>
                    </Card>

                    {user?.role === 'admin' && (
                        <Card
                            title="Диадок"
                            style={{ marginBottom: 20 }}
                        >
                            <DiadocBindingCard
                                title="Диадок поставщика"
                                targetType="provider"
                                targetId={providerId}
                                entityName={providerData.provider?.name || providerData.provider?.provider || 'Поставщик'}
                                bindings={providerData.external_references || []}
                                onBound={refreshProviderData}
                            />
                        </Card>
                    )}

                    <Card
                        title="Внешние связки сайта"
                        extra={
                            <Space wrap>
                                <Button
                                    icon={<SwapOutlined />}
                                    onClick={openMergeModal}
                                >
                                    Объединить дубль
                                </Button>
                                <Button
                                    type="primary"
                                    icon={<LinkOutlined />}
                                    onClick={() => openExternalRefModal()}
                                >
                                    Добавить связку
                                </Button>
                            </Space>
                        }
                        style={{ marginBottom: 20 }}
                    >
                        <Alert
                            type="info"
                            showIcon
                            style={{ marginBottom: 16 }}
                            message="Здесь связывается локальный поставщик с внешним supplier_id/линией с сайта."
                            description="Используйте этот блок, когда заказы с сайта и ручной поставщик по факту один и тот же контрагент. Это помогает автосопоставлять tracking, приходы и документы."
                        />
                        <Table
                            className="compact-table"
                            rowKey="id"
                            columns={externalReferenceColumns}
                            dataSource={providerData.external_references || []}
                            pagination={false}
                            size="middle"
                            locale={{ emptyText: "Внешние связки не настроены" }}
                            tableLayout="fixed"
                        />
                    </Card>

                            </>
                        ),
                    },
                    ] : []),
                ]}
            />

            <Modal
                title={
                    editingInventoryRule
                        ? "Редактирование точного правила"
                        : "Новое точное правило"
                }
                open={inventoryRuleModalOpen}
                confirmLoading={inventoryRuleSaving}
                okText="Сохранить"
                cancelText="Отмена"
                onOk={saveInventoryRule}
                onCancel={() => {
                    setInventoryRuleModalOpen(false);
                    setEditingInventoryRule(null);
                    inventoryRuleForm.resetFields();
                }}
                destroyOnHidden
            >
                <Form form={inventoryRuleForm} layout="vertical">
                    <Form.Item
                        name="autopart_id"
                        label="Номенклатура"
                        rules={[{
                            required: true,
                            message: "Выберите номенклатуру",
                        }]}
                    >
                        <Select
                            showSearch
                            filterOption={false}
                            options={autopartOptions}
                            loading={autopartSearching}
                            onSearch={handleInventoryRuleSearch}
                            placeholder="Введите артикул"
                            disabled={Boolean(editingInventoryRule)}
                            notFoundContent={
                                autopartSearching
                                    ? <Spin size="small" />
                                    : "Введите не менее двух символов"
                            }
                        />
                    </Form.Item>

                    <Form.Item
                        name="inventory_role"
                        label="Роль при поступлении"
                        rules={[{ required: true }]}
                    >
                        <Select options={inventoryRoleOptions} />
                    </Form.Item>

                    <Form.Item
                        name="reason"
                        label="Причина"
                        extra="Пояснение сохранится в истории каждой созданной партии."
                    >
                        <Input.TextArea rows={3} maxLength={1000} />
                    </Form.Item>

                    <Form.Item
                        name="is_active"
                        label="Правило активно"
                        valuePropName="checked"
                    >
                        <Switch />
                    </Form.Item>
                </Form>
            </Modal>

            {/* Модалка конфигурации */}
            <Modal
                title={editingConfig ? "Редактирование конфигурации" : "Создание конфигурации"}
                open={configModalVisible}
                onCancel={() => {
                    setConfigModalVisible(false);
                    setEditingConfig(null);
                    setPendingOrderEmail("");
                    configForm.resetFields();
                }}
                footer={null}
                width={800}
                destroyOnClose
            >
                <Form
                    form={configForm}
                    layout="vertical"
                    onFinish={handleConfigSubmit}
                    onFinishFailed={() =>
                        message.error("Не отправлено: проверьте обязательные поля")
                    }
                >
                    <Form.Item
                        name="name_price"
                        label="Название прайса"
                        extra="Можно оставить пустым"
                    >
                        <Input placeholder="Например: Основной прайс" />
                    </Form.Item>

                    <Form.Item
                        name="name_mail"
                        label="Название письма"
                        extra="Можно оставить пустым"
                    >
                        <Input placeholder="Шаблон темы письма для поиска" />
                    </Form.Item>

                    <Form.Item
                        name="filename_pattern"
                        label="Паттерн имени файла"
                        extra={
                            "Обычный текст ищется как часть имени. Для точного " +
                            "совпадения полного имени поставьте знак = в начале, " +
                            "например: =Cosmo.xlsx"
                        }
                    >
                        <Input placeholder="price или =Cosmo.xlsx" />
                    </Form.Item>

                    <Form.Item
                        name="incoming_email_account_id"
                        label="Почтовый ящик для входящих прайсов"
                        extra="Для принудительной загрузки из почты. Если не выбран — используется ящик из .env."
                    >
                        <Select
                            allowClear
                            placeholder="По умолчанию (.env)"
                            options={priceInEmailAccounts.map((account) => ({
                                value: account.id,
                                label: `${account.name} (${account.email})`,
                            }))}
                            showSearch
                            optionFilterProp="label"
                        />
                    </Form.Item>

                    <Form.Item name="file_url" label="URL файла">
                        <Input placeholder="http://example.com/pricelist.xlsx" />
                    </Form.Item>

                    <Form.Item
                        name="is_active"
                        label="Конфигурация активна"
                        valuePropName="checked"
                        initialValue={true}
                        extra={
                            "Если отключено: автообновление из email " +
                            "и уведомления о просрочке не выполняются."
                        }
                    >
                        <Switch checkedChildren="Вкл" unCheckedChildren="Выкл" />
                    </Form.Item>

                    {providerData?.provider?.is_own_price ? (
                        <Form.Item
                            name="use_for_order_insights"
                            label="Использовать для сводки заказа"
                            valuePropName="checked"
                            extra={
                                "Можно выбрать только один такой конфиг. " +
                                "Именно он будет использоваться на странице " +
                                "поиска по артикулу для блока по нашему прайсу."
                            }
                        >
                            <Switch checkedChildren="Да" unCheckedChildren="Нет" />
                        </Form.Item>
                    ) : null}

                    <Form.Item
                        name="autopurchase_blocked"
                        label="Исключить эту конфигурацию из автозаказа"
                        valuePropName="checked"
                        extra={
                            "Полезно, если у поставщика несколько прайсов, " +
                            "но автозаказу нельзя использовать именно этот."
                        }
                    >
                        <Switch checkedChildren="Блок" unCheckedChildren="Можно" />
                    </Form.Item>

                    <Form.Item
                        name="autopurchase_block_reason"
                        label="Причина исключения конфигурации"
                    >
                        <Input.TextArea
                            rows={2}
                            placeholder="Например: старый прайс, нестабильные остатки, только для ручной проверки"
                        />
                    </Form.Item>

                    <Divider>Отправка заказов поставщику</Divider>

                    <Form.Item
                        name="order_emails"
                        label="Адреса получателей заказа"
                        extra="Можно указать несколько адресов. Одно письмо с заказом будет отправлено всем выбранным получателям."
                        rules={[
                            {
                                validator: (_, values) => {
                                    const invalid = (values || []).find(
                                        (value) => !EMAIL_PATTERN.test(
                                            String(value || "").trim()
                                        )
                                    );
                                    return invalid
                                        ? Promise.reject(new Error(`Некорректный email: ${invalid}`))
                                        : Promise.resolve();
                                },
                            },
                        ]}
                    >
                        <Select
                            mode="tags"
                            allowClear
                            tokenSeparators={[",", ";", " "]}
                            placeholder="orders@supplier.ru"
                            options={[]}
                            searchValue={pendingOrderEmail}
                            onSearch={setPendingOrderEmail}
                            onBlur={commitPendingOrderEmail}
                        />
                    </Form.Item>

                    <Form.Item
                        name="order_email_subject"
                        label="Тема письма с заказом"
                        extra="Если поставщик принимает заказ роботом, укажите требуемый код или шаблон темы."
                    >
                        <Input placeholder="По умолчанию: Заказ поставщику № …" />
                    </Form.Item>

                    <Divider>Настройки парсинга</Divider>

                    <Form.Item label="Нумерация колонок и строк">
                        <Switch
                            checked={configNumberingFromOne}
                            onChange={setConfigNumberingFromOne}
                        />
                        <span style={{ marginLeft: 8 }}>
                            С 1 (1 = первая колонка)
                        </span>
                    </Form.Item>

                    <Form.Item
                        name="start_row"
                        label="Строка начала данных"
                        rules={[{ required: true, message: "Укажите строку начала" }]}
                    >
                        <InputNumber
                            min={configNumberingFromOne ? 1 : 0}
                            placeholder="Номер строки"
                            style={{ width: "100%" }}
                        />
                    </Form.Item>

                    <div className="responsive-form-grid-2">
                        <Form.Item
                            name="oem_col"
                            label="Колонка OEM номера"
                            rules={[{ required: true, message: "Укажите колонку OEM" }]}
                        >
                            <InputNumber
                                min={configNumberingFromOne ? 1 : 0}
                                placeholder="Номер колонки"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>

                        <Form.Item name="name_col" label="Колонка названия">
                            <InputNumber
                                min={configNumberingFromOne ? 1 : 0}
                                placeholder="Номер колонки"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>

                        <Form.Item name="brand_col" label="Колонка бренда">
                            <InputNumber
                                min={configNumberingFromOne ? 1 : 0}
                                placeholder="Номер колонки"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>

                        <Form.Item name="multiplicity_col" label="Колонка кратности">
                            <InputNumber
                                min={configNumberingFromOne ? 1 : 0}
                                placeholder="Номер колонки"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>

                        <Form.Item
                            name="qty_col"
                            label="Колонка количества"
                            rules={[{ required: true, message: "Укажите колонку количества" }]}
                        >
                            <InputNumber
                                min={configNumberingFromOne ? 1 : 0}
                                placeholder="Номер колонки"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>

                        <Form.Item
                            name="price_col"
                            label="Колонка цены"
                            rules={[{ required: true, message: "Укажите колонку цены" }]}
                        >
                            <InputNumber
                                min={configNumberingFromOne ? 1 : 0}
                                placeholder="Номер колонки"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>
                    </div>

                    <Divider>Обязательные реквизиты прайса</Divider>
                    <div style={{ marginBottom: 12, opacity: 0.65, fontSize: 12 }}>
                        Заполняйте, если поставщик передаёт их в том же файле.
                        Без колонки бренда реквизиты не читаются: позицию не с
                        чем сопоставить. Ручной ввод в карточке не перетирается.
                    </div>
                    <div className="responsive-form-grid-2">
                        <Form.Item name="tnved_col" label="Колонка ТН ВЭД">
                            <InputNumber
                                min={configNumberingFromOne ? 1 : 0}
                                placeholder="Номер колонки"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>
                        <Form.Item name="okpd2_col" label="Колонка ОКПД 2">
                            <InputNumber
                                min={configNumberingFromOne ? 1 : 0}
                                placeholder="Номер колонки"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>
                        <Form.Item name="honest_sign_col" label="Колонка Честный знак">
                            <InputNumber
                                min={configNumberingFromOne ? 1 : 0}
                                placeholder="Номер колонки"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>
                        <Form.Item name="eac_cert_col" label="Колонка сертификата ЕАС">
                            <InputNumber
                                min={configNumberingFromOne ? 1 : 0}
                                placeholder="Номер колонки"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>
                        <Form.Item name="eac_cert_url_col" label="Колонка ссылки ФГИС">
                            <InputNumber
                                min={configNumberingFromOne ? 1 : 0}
                                placeholder="Номер колонки"
                                style={{ width: "100%" }}
                            />
                        </Form.Item>
                    </div>

                    <Divider>Фильтры прайс-листа</Divider>

                    <div className="responsive-form-grid-2">
                        <Form.Item name="min_price" label="Минимальная цена">
                            <InputNumber min={0} style={{ width: "100%" }} />
                        </Form.Item>
                        <Form.Item name="max_price" label="Максимальная цена">
                            <InputNumber min={0} style={{ width: "100%" }} />
                        </Form.Item>
                        <Form.Item name="min_quantity" label="Минимальный остаток">
                            <InputNumber min={0} style={{ width: "100%" }} />
                        </Form.Item>
                        <Form.Item name="max_quantity" label="Максимальный остаток">
                            <InputNumber min={0} style={{ width: "100%" }} />
                        </Form.Item>
                        <Form.Item
                            name="max_days_without_update"
                            label="Дней без обновления"
                            extra="Если превышено — уведомление администраторам в программе"
                            initialValue={3}
                        >
                            <InputNumber min={0} style={{ width: "100%" }} />
                        </Form.Item>
                    </div>

                    <Form.Item
                        label="Загрузить список исключений"
                        extra="Excel: столбец 1 — бренд, столбец 2 — артикул"
                    >
                        <Upload
                            beforeUpload={() => false}
                            maxCount={1}
                            showUploadList={false}
                            onChange={({ file }) =>
                                handleExcludeUpload(file?.originFileObj || file)
                            }
                        >
                            <Button icon={<UploadOutlined />} loading={excludeUploading}>
                                Загрузить файл
                            </Button>
                        </Upload>
                    </Form.Item>

                    <Form.Item
                        name="excluded_brands"
                        label="Не загружать бренды"
                        extra="Выберите бренды из справочника. Правило применяется ко всей группе синонимов бренда."
                    >
                        <Select
                            mode="multiple"
                            allowClear
                            showSearch
                            optionFilterProp="label"
                            placeholder="Выберите бренды"
                            options={markupBrandOptions}
                            loading={markupBrandLoading}
                        />
                    </Form.Item>

                    <Form.Item
                        name="mailing_included_brands"
                        label="В рассылку только бренды"
                        extra="Белый список действует только при формировании клиентских прайсов. Прайс поставщика загружается и хранится полностью. Если список пустой, в рассылку доступны все бренды."
                    >
                        <Select
                            mode="multiple"
                            allowClear
                            showSearch
                            optionFilterProp="label"
                            placeholder="Все бренды"
                            options={markupBrandOptions}
                            loading={markupBrandLoading}
                        />
                    </Form.Item>

                    <Form.List name="exclude_positions">
                        {(fields, { add, remove }) => (
                            <>
                                {fields.map((field) => (
                                    <Space
                                        key={field.key}
                                        style={{ display: "flex", marginBottom: 8 }}
                                        align="baseline"
                                        wrap
                                    >
                                        <Form.Item
                                            {...field}
                                            name={[field.name, "autopart_id"]}
                                            rules={[
                                                {
                                                    required: true,
                                                    message: "Выберите позицию из справочника",
                                                },
                                            ]}
                                            style={{ minWidth: 560, marginBottom: 0 }}
                                        >
                                            <Select
                                                showSearch
                                                filterOption={false}
                                                onSearch={handleExcludeAutopartSearch}
                                                loading={excludeAutopartSearching}
                                                options={excludeAutopartOptions}
                                                placeholder="Начните вводить артикул"
                                                notFoundContent={
                                                    excludeAutopartSearching
                                                        ? <Spin size="small" />
                                                        : "Введите не менее двух символов артикула"
                                                }
                                                onChange={(_, option) => {
                                                    const part = option?.part || {};
                                                    configForm.setFieldValue(
                                                        ["exclude_positions", field.name, "brand"],
                                                        part.brand
                                                    );
                                                    configForm.setFieldValue(
                                                        ["exclude_positions", field.name, "oem"],
                                                        part.oem
                                                    );
                                                    configForm.setFieldValue(
                                                        ["exclude_positions", field.name, "name"],
                                                        part.name
                                                    );
                                                }}
                                            />
                                        </Form.Item>
                                        <Form.Item
                                            {...field}
                                            name={[field.name, "brand"]}
                                            hidden
                                        ><Input /></Form.Item>
                                        <Form.Item
                                            {...field}
                                            name={[field.name, "oem"]}
                                            hidden
                                        ><Input /></Form.Item>
                                        <Form.Item
                                            {...field}
                                            name={[field.name, "name"]}
                                            hidden
                                        ><Input /></Form.Item>
                                        <Button
                                            icon={<DeleteOutlined />}
                                            onClick={() => remove(field.name)}
                                        />
                                    </Space>
                                ))}
                                <Button
                                    type="dashed"
                                    onClick={() => add({})}
                                    icon={<PlusOutlined />}
                                >
                                    Добавить исключение
                                </Button>
                            </>
                        )}
                    </Form.List>

                    <Divider>Настройки доставки</Divider>

                    <div className="responsive-form-grid-2">
                        <Form.Item name="min_delivery_day" label="Минимум дней доставки" initialValue={1}>
                            <InputNumber min={0} style={{ width: "100%" }} />
                        </Form.Item>

                        <Form.Item name="max_delivery_day" label="Максимум дней доставки" initialValue={3}>
                            <InputNumber min={0} style={{ width: "100%" }} />
                        </Form.Item>
                    </div>

                    <Form.Item>
                        <Space wrap>
                            <Button
                                type="primary"
                                htmlType="submit"
                                icon={<SaveOutlined />}
                                loading={configSaving}
                            >
                                {editingConfig ? "Обновить" : "Создать"}
                            </Button>
                            <Button
                                onClick={() => {
                                    setConfigModalVisible(false);
                                    setEditingConfig(null);
                                    setPendingOrderEmail("");
                                    configForm.resetFields();
                                }}
                            >
                                Отмена
                            </Button>
                        </Space>
                    </Form.Item>
                </Form>
            </Modal>

            <Modal
                title={
                    editingResponseConfig
                        ? "Редактирование конфигурации ответа"
                        : "Создание конфигурации ответа"
                }
                open={responseConfigModalVisible}
                onCancel={() => {
                    setResponseConfigModalVisible(false);
                    setEditingResponseConfig(null);
                    responseConfigForm.resetFields();
                    setResponseImportErrors([]);
                    setResponseMessages([]);
                    setResponseMessageActionLoadingById({});
                }}
                footer={null}
                width={820}
                destroyOnClose
            >
                <Form
                    form={responseConfigForm}
                    layout="vertical"
                    onFinish={handleResponseConfigSubmit}
                >
                    <Form.Item
                        name="name"
                        label="Название конфигурации"
                        rules={[{ required: true, message: "Введите название" }]}
                    >
                        <Input placeholder="Например: Основной ответ по email" />
                    </Form.Item>

                    <Divider>Почтовые настройки</Divider>

                    <Form.Item
                        name="inbox_email_account_id"
                        label="inbox_email (какой ящик читаем: название + email)"
                        extra="Если не выбран, используется набор ящиков purpose=orders_out."
                    >
                        <Select
                            allowClear
                            placeholder="Выберите почтовый ящик"
                            options={responseEmailAccounts.map((account) => ({
                                value: account.id,
                                label: `${account.name} (${account.email})`,
                            }))}
                            showSearch
                            optionFilterProp="label"
                        />
                    </Form.Item>

                    <Form.Item
                        name="sender_emails_text"
                        label="sender_email (через запятую)"
                        extra="Допустимо несколько адресов: supplier@a.ru, orders@a.ru"
                    >
                        <Input placeholder="supplier@example.com, orders@example.com" />
                    </Form.Item>

                    <Form.Item
                        name="subject_pattern"
                        label="subject_pattern (regex, опционально)"
                        extra="Если задано, тема письма должна соответствовать шаблону."
                    >
                        <Input placeholder="Например: Заказ\\s+поставщику\\s+#?\\d+" />
                    </Form.Item>

                    <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 16 }}
                        message="Как избежать ошибок при тестовой проверке"
                        description={(
                            <div>
                                <div>1. sender_email должен точно совпадать с адресом в поле From.</div>
                                <div>2. Для типа «Файл» шаблон имени проверяется по части имени (regex, без учета регистра) и с учетом декодирования MIME-имен.</div>
                                <div>3. Кнопка «Проверить почту сейчас» использует уже сохраненную конфигурацию.</div>
                            </div>
                        )}
                    />

                    <Divider>Тип ответа</Divider>

                    <Form.Item
                        name="response_type"
                        label="Тип ответа"
                        rules={[{ required: true, message: "Выберите тип ответа" }]}
                    >
                        <Radio.Group>
                            <Radio.Button value="file">Файл</Radio.Button>
                            <Radio.Button value="text">Текст письма</Radio.Button>
                        </Radio.Group>
                    </Form.Item>

                    <Form.Item
                        name="auto_confirm_unmentioned_items"
                        label="Неупомянутые позиции считать подтверждёнными"
                        valuePropName="checked"
                        extra="Применяется после распознанного ответа: поставщик перечислил отдельные позиции, остальные позиции этого заказа считаются подтверждёнными. Отдельно от таймера 30 + 15."
                    >
                        <Switch />
                    </Form.Item>

                    <Form.Item
                        name="auto_confirm_after_minutes"
                        label="Ожидание ответа (мин)"
                        extra="Через это время ответ считается просроченным. Пусто = автоподтверждение выключено."
                    >
                        <InputNumber min={1} style={{ width: "100%" }} placeholder="Например: 30" />
                    </Form.Item>

                    <Form.Item
                        name="auto_confirm_grace_minutes"
                        label="Дополнительное ожидание (мин)"
                        extra="После просрочки ждём ещё столько минут, затем подтверждаем заказ при отсутствии ответа. Например, 30 + 15."
                    >
                        <InputNumber min={0} style={{ width: "100%" }} placeholder="Например: 15" />
                    </Form.Item>

                    <Form.Item
                        name="process_shipping_docs"
                        label="Обрабатывать документы УПД/накладные"
                        valuePropName="checked"
                    >
                        <Switch />
                    </Form.Item>

                    <Form.Item noStyle shouldUpdate>
                        {({ getFieldValue }) => {
                            const responseType = getFieldValue("response_type");
                            if (responseType !== "file") return null;
                            return (
                                <>
                                    <Divider>Настройки файла ответа</Divider>
                                    <Form.Item
                                        name="file_format"
                                        label="Формат файла"
                                        extra="Оставьте «Авто» — программа примет Excel и CSV автоматически."
                                    >
                                        <Radio.Group>
                                            <Radio.Button value={null}>Авто</Radio.Button>
                                            <Radio.Button value="excel">Excel</Radio.Button>
                                            <Radio.Button value="csv">CSV</Radio.Button>
                                        </Radio.Group>
                                    </Form.Item>
                                    <Form.Item
                                        name="file_payload_type"
                                        label="Что приходит в файле"
                                        rules={[{ required: true, message: "Выберите тип файла" }]}
                                    >
                                        <Radio.Group>
                                            <Radio.Button value="response">Ответ</Radio.Button>
                                            <Radio.Button value="document">Документ (УПД/накладная)</Radio.Button>
                                        </Radio.Group>
                                    </Form.Item>
                                    <Form.Item
                                        name="filename_pattern"
                                        label="Шаблон имени файла (regex)"
                                    >
                                        <Input placeholder="Например: ^answer_\\d+\\.(xlsx|csv)$" />
                                    </Form.Item>
                                    <div className="responsive-form-grid-compact">
                                        <Form.Item
                                            name="start_row"
                                            label="Начальная строка данных"
                                            rules={[{ required: true, message: "Укажите строку начала" }]}
                                        >
                                            <InputNumber min={1} style={{ width: "100%" }} />
                                        </Form.Item>
                                        <Form.Item
                                            name="oem_col"
                                            label="Колонка OEM"
                                            rules={[{ required: true, message: "Укажите колонку OEM" }]}
                                        >
                                            <InputNumber min={1} style={{ width: "100%" }} />
                                        </Form.Item>
                                        <Form.Item
                                            name="oem_col_regex"
                                            label="Regex для артикула (опционально)"
                                            extra="Если артикул нужно извлечь из ячейки по шаблону. Группа 1 = артикул. Пример: ^(\S+) — берёт первое слово."
                                        >
                                            <Input placeholder="^(\S+)" />
                                        </Form.Item>
                                        <Form.Item name="brand_col" label="Бренд (опционально)">
                                            <InputNumber min={1} style={{ width: "100%" }} />
                                        </Form.Item>
                                        <Form.Item
                                            name="name_col"
                                            label="Наименование (опционально)"
                                            extra="Используется для извлечения бренда, если колонка бренда не заполнена."
                                        >
                                            <InputNumber min={1} style={{ width: "100%" }} />
                                        </Form.Item>
                                        <Form.Item
                                            name="qty_col"
                                            label="Количество"
                                            rules={[{ required: true, message: "Укажите колонку количества" }]}
                                        >
                                            <InputNumber min={1} style={{ width: "100%" }} />
                                        </Form.Item>
                                        <Form.Item name="status_col" label="Статус (опционально)">
                                            <InputNumber min={1} style={{ width: "100%" }} />
                                        </Form.Item>
                                        <Form.Item name="comment_col" label="Комментарий (опционально)">
                                            <InputNumber min={1} style={{ width: "100%" }} />
                                        </Form.Item>
                                        <Form.Item name="price_col" label="Цена (опционально)">
                                            <InputNumber min={1} style={{ width: "100%" }} />
                                        </Form.Item>
                                    </div>
                                    <Divider>Правила бренда</Divider>
                                    <div className="responsive-form-grid-compact">
                                        <Form.Item
                                            name="fixed_brand_name"
                                            label="Фиксированный бренд (опционально)"
                                            extra="Если задан, применяется ко всем строкам документа."
                                        >
                                            <Input placeholder="Например: Dragonzap" />
                                        </Form.Item>
                                        <Form.Item
                                            name="brand_priority_list_text"
                                            label="Приоритет брендов (через запятую)"
                                            extra="Если один OEM есть под несколькими брендами, берется первый подходящий."
                                        >
                                            <Input placeholder="Dragonzap, Hot-parts" />
                                        </Form.Item>
                                        <Form.Item
                                            name="brand_from_name_regex"
                                            label="Regex бренда из наименования (опционально)"
                                            extra="Используется с колонкой «Наименование». Группа 1 = бренд."
                                        >
                                            <Input placeholder="^[^ ]+\\s+([^ ]+)" />
                                        </Form.Item>
                                    </div>
                                    <Form.Item noStyle shouldUpdate>
                                        {({ getFieldValue }) => {
                                            const payloadType = getFieldValue("file_payload_type");
                                            if (payloadType !== "document") return null;
                                            return (
                                                <>
                                                    <Divider>Поля документа (опционально)</Divider>
                                                    <div className="responsive-form-grid-compact">
                                                        <Form.Item
                                                            name="document_number_col"
                                                            label="Номер документа"
                                                        >
                                                            <InputNumber min={1} style={{ width: "100%" }} />
                                                        </Form.Item>
                                                        <Form.Item
                                                            name="document_date_col"
                                                            label="Дата документа"
                                                        >
                                                            <InputNumber min={1} style={{ width: "100%" }} />
                                                        </Form.Item>
                                                        <Form.Item
                                                            name="document_number_cell"
                                                            label="Ячейка номера документа"
                                                            extra="Формат A1, например B2."
                                                        >
                                                            <Input placeholder="B2" />
                                                        </Form.Item>
                                                        <Form.Item
                                                            name="document_date_cell"
                                                            label="Ячейка даты документа"
                                                            extra="Формат A1, например C2."
                                                        >
                                                            <Input placeholder="C2" />
                                                        </Form.Item>
                                                        <Form.Item
                                                            name="document_meta_cell"
                                                            label="Ячейка «№ и дата» (общая)"
                                                            extra="Если № и дата в одной ячейке: «УПД №1679 от 20 апреля 2026 г.»"
                                                        >
                                                            <Input placeholder="A2" />
                                                        </Form.Item>
                                                        <Form.Item
                                                            name="gtd_col"
                                                            label="ГТД"
                                                        >
                                                            <InputNumber min={1} style={{ width: "100%" }} />
                                                        </Form.Item>
                                                        <Form.Item
                                                            name="country_code_col"
                                                            label="Код страны"
                                                        >
                                                            <InputNumber min={1} style={{ width: "100%" }} />
                                                        </Form.Item>
                                                        <Form.Item
                                                            name="country_name_col"
                                                            label="Название страны"
                                                        >
                                                            <InputNumber min={1} style={{ width: "100%" }} />
                                                        </Form.Item>
                                                        <Form.Item
                                                            name="total_price_with_vat_col"
                                                            label="Сумма с НДС"
                                                            extra="Если цена не заполнена, она вычисляется как (Сумма с НДС / Количество)."
                                                        >
                                                            <InputNumber min={1} style={{ width: "100%" }} />
                                                        </Form.Item>
                                                    </div>
                                                </>
                                            );
                                        }}
                                    </Form.Item>
                                </>
                            );
                        }}
                    </Form.Item>

                    <Form.Item noStyle shouldUpdate>
                        {({ getFieldValue }) => {
                            const responseType = getFieldValue("response_type");
                            if (responseType !== "text") return null;
                            return (
                                <>
                                    <Divider>Словари статусов</Divider>

                                    <Form.Item
                                        name="confirm_keywords_text"
                                        label="Подтверждение (через запятую)"
                                    >
                                        <Input.TextArea
                                            rows={2}
                                            placeholder="в наличии, есть, отгружаем, собрали, да"
                                        />
                                    </Form.Item>

                                    <Form.Item
                                        name="reject_keywords_text"
                                        label="Отказ (через запятую)"
                                    >
                                        <Input.TextArea
                                            rows={2}
                                            placeholder="нет, 0, отсутствует, не можем, снято с производства"
                                        />
                                    </Form.Item>

                                    <Divider>Разбор текста письма</Divider>
                                    <Text type="secondary">
                                        Универсальное правило: артикул в тексте определяется по признаку
                                        «латинские буквы + цифры в одном токене».
                                    </Text>

                                    <Form.Item
                                        name="value_after_article_type"
                                        label="Что ожидаем после артикула"
                                        style={{ marginTop: 10 }}
                                    >
                                        <Radio.Group>
                                            <Radio.Button value="number">Число</Radio.Button>
                                            <Radio.Button value="text">Текст</Radio.Button>
                                            <Radio.Button value="both">Число или текст</Radio.Button>
                                        </Radio.Group>
                                    </Form.Item>
                                </>
                            );
                        }}
                    </Form.Item>

                    <Form.Item
                        name="shipping_doc_filename_pattern"
                        label="Шаблон имени УПД/накладной (regex)"
                    >
                        <Input placeholder="Например: (упд|накладн|invoice)" />
                    </Form.Item>

                    <Form.Item
                        name="is_active"
                        label="Конфигурация активна"
                        valuePropName="checked"
                    >
                        <Switch />
                    </Form.Item>

                    {editingResponseConfig?.id && (
                        <>
                            <Divider>Ошибки импорта ответов</Divider>
                            <Space style={{ marginBottom: 10 }} wrap>
                                <Button
                                    onClick={() => loadResponseImportErrors(editingResponseConfig.id)}
                                    loading={responseImportErrorsLoading}
                                >
                                    Обновить список ошибок
                                </Button>
                                <Button
                                    type="default"
                                    onClick={handleRetryResponseImportErrors}
                                    loading={responseImportErrorsRetrying}
                                >
                                    Повторить загрузку ошибок
                                </Button>
                            </Space>
                            <Table
                                className="compact-table"
                                size="small"
                                rowKey="id"
                                loading={responseImportErrorsLoading}
                                dataSource={responseImportErrors}
                                pagination={false}
                                locale={{
                                    emptyText: "Ошибок импорта не найдено",
                                }}
                                columns={[
                                    {
                                        title: "Письмо / Ошибка",
                                        dataIndex: "id",
                                        render: (_, row) => (
                                            <div>
                                                <div
                                                    style={{
                                                        display: "flex",
                                                        flexWrap: "wrap",
                                                        gap: "8px 16px",
                                                        marginBottom: 8,
                                                    }}
                                                >
                                                    <div style={{ minWidth: 160, flex: "1 1 160px" }}>
                                                        <Text type="secondary">Дата</Text>
                                                        <div>{formatMoscow(row?.received_at)}</div>
                                                    </div>
                                                    <div style={{ minWidth: 220, flex: "1 1 220px" }}>
                                                        <Text type="secondary">Отправитель</Text>
                                                        <div>{row?.sender_email || "—"}</div>
                                                        {(row?.account_email || row?.account_name) && (
                                                            <div>
                                                                <Text type="secondary">
                                                                    Ящик: {
                                                                        row?.account_name
                                                                            ? `${row.account_name} (${row.account_email || "—"})`
                                                                            : row?.account_email
                                                                    }
                                                                </Text>
                                                            </div>
                                                        )}
                                                        {(row?.source_folder || row?.source_message_uid) && (
                                                            <div>
                                                                <Text type="secondary">
                                                                    {[
                                                                        row?.source_folder
                                                                            ? `папка: ${row.source_folder}`
                                                                            : null,
                                                                        row?.source_message_uid
                                                                            ? `UID: ${row.source_message_uid}`
                                                                            : null,
                                                                    ].filter(Boolean).join(", ")}
                                                                </Text>
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div style={{ minWidth: 280, flex: "2 1 320px" }}>
                                                        <Text type="secondary">Тема (как прочитана)</Text>
                                                        <div>{row?.subject || "—"}</div>
                                                        {row?.subject_raw && row?.subject_raw !== row?.subject && (
                                                            <div>
                                                                <Text type="secondary">
                                                                    raw: {row.subject_raw}
                                                                </Text>
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div style={{ minWidth: 220, flex: "1 1 220px" }}>
                                                        <Text type="secondary">Вложения</Text>
                                                        {(() => {
                                                            const details = row?.attachment_details || [];
                                                            if (details.length > 0) {
                                                                return (
                                                                    <div>
                                                                        {details.map((item, idx) => (
                                                                            <div key={`${row.id}_att_${idx}`}>
                                                                                {item}
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                );
                                                            }
                                                            const names = row?.attachment_filenames || [];
                                                            return names.length > 0
                                                                ? names.join(", ")
                                                                : "—";
                                                        })()}
                                                    </div>
                                                </div>
                                                <div
                                                    style={{
                                                        borderTop: "1px solid #f0f0f0",
                                                        paddingTop: 8,
                                                    }}
                                                >
                                                    <div>
                                                        <b>Ошибка:</b>{" "}
                                                        {row?.import_error_details
                                                            || "Не удалось обработать по текущим настройкам"}
                                                    </div>
                                                    {(row?.import_error_reasons || []).length > 0 && (
                                                        <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                                                            {(row.import_error_reasons || []).map((item, idx) => (
                                                                <li key={`${row.id}_reason_${idx}`}>{item}</li>
                                                            ))}
                                                        </ul>
                                                    )}
                                                    {(row?.config_expectations || []).length > 0 && (
                                                        <div style={{ marginTop: 6 }}>
                                                            <Text type="secondary">Ожидалось по конфигу:</Text>
                                                            <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                                                                {(row.config_expectations || []).map((item, idx) => (
                                                                    <li key={`${row.id}_expect_${idx}`}>
                                                                        <Text type="secondary">{item}</Text>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </div>
                                                    )}
                                                    {(row?.manager_hints || []).length > 0 && (
                                                        <div style={{ marginTop: 6 }}>
                                                            <Text type="secondary">Что проверить:</Text>
                                                            <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                                                                {(row.manager_hints || []).map((item, idx) => (
                                                                    <li key={`${row.id}_hint_${idx}`}>
                                                                        <Text type="secondary">{item}</Text>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </div>
                                                    )}
                                                    {row?.body_preview && (
                                                        <div style={{ marginTop: 6 }}>
                                                            <Text type="secondary">
                                                                Текст письма (фрагмент): {row.body_preview}
                                                            </Text>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        ),
                                    },
                                ]}
                            />
                        </>
                    )}

                    {editingResponseConfig?.id && (
                        <>
                            <Divider>Реестр обработанных писем</Divider>
                            <Alert
                                type="info"
                                showIcon
                                style={{ marginBottom: 10 }}
                                message={(
                                    "Здесь видны все письма, которые уже "
                                    + "обрабатывались по этой конфигурации. "
                                    + "Можно вручную поправить тип письма "
                                    + "и запустить повторную обработку."
                                )}
                            />
                            <Space style={{ marginBottom: 10 }} wrap>
                                <Button
                                    onClick={() => loadResponseMessages(editingResponseConfig.id)}
                                    loading={responseMessagesLoading}
                                >
                                    Обновить реестр писем
                                </Button>
                            </Space>
                            <Table
                                className="compact-table"
                                size="small"
                                rowKey="id"
                                loading={responseMessagesLoading}
                                dataSource={responseMessages}
                                pagination={{ pageSize: 8 }}
                                locale={{
                                    emptyText: "Писем в реестре пока нет",
                                }}
                                columns={[
                                    {
                                        title: "Письмо / Обработка",
                                        dataIndex: "id",
                                        render: (_, row) => (
                                            <div>
                                                <div
                                                    style={{
                                                        display: "flex",
                                                        flexWrap: "wrap",
                                                        gap: "8px 16px",
                                                        marginBottom: 8,
                                                    }}
                                                >
                                                    <div style={{ minWidth: 160, flex: "1 1 160px" }}>
                                                        <Text type="secondary">Дата</Text>
                                                        <div>{formatMoscow(row?.received_at)}</div>
                                                    </div>
                                                    <div style={{ minWidth: 320, flex: "2 1 320px" }}>
                                                        <Text type="secondary">Адрес письма</Text>
                                                        <div><b>{row?.sender_email || "—"}</b></div>
                                                        {(row?.account_email || row?.account_name) && (
                                                            <div>
                                                                <Text type="secondary">
                                                                    Ящик: {
                                                                        row?.account_name
                                                                            ? `${row.account_name} (${row.account_email || "—"})`
                                                                            : row?.account_email
                                                                    }
                                                                </Text>
                                                            </div>
                                                        )}
                                                        {row?.subject && (
                                                            <div>
                                                                <Text type="secondary">
                                                                    Тема: {row.subject}
                                                                </Text>
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div style={{ minWidth: 260, flex: "1 1 260px" }}>
                                                        <Text type="secondary">Вложения</Text>
                                                        {(row?.attachment_details || []).length > 0
                                                            ? (
                                                                <div>
                                                                    {(row.attachment_details || []).map((item, idx) => (
                                                                        <div key={`${row.id}_msg_att_${idx}`}>{item}</div>
                                                                    ))}
                                                                </div>
                                                            )
                                                            : "—"}
                                                    </div>
                                                </div>

                                                <div
                                                    style={{
                                                        borderTop: "1px solid #f0f0f0",
                                                        paddingTop: 8,
                                                        display: "flex",
                                                        flexWrap: "wrap",
                                                        gap: "10px 16px",
                                                        alignItems: "flex-start",
                                                    }}
                                                >
                                                    <div style={{ minWidth: 320, flex: "2 1 320px" }}>
                                                        <Text type="secondary">Классификация</Text>
                                                        <div style={{ marginTop: 4 }}>
                                                            <Tag color={supplierResponseMessageTypeColor(row?.message_type)}>
                                                                {supplierResponseMessageTypeLabel(row?.message_type)}
                                                            </Tag>
                                                        </div>
                                                        {row?.suggested_message_type && (
                                                            <div>
                                                                <Text type="secondary">
                                                                    Подсказка: {supplierResponseMessageTypeLabel(row.suggested_message_type)}
                                                                </Text>
                                                            </div>
                                                        )}
                                                        {row?.suggested_source && (
                                                            <div>
                                                                <Text type="secondary">
                                                                    Источник подсказки: {
                                                                        row.suggested_source === "ai"
                                                                            ? "AI"
                                                                            : "Правила"
                                                                    }
                                                                </Text>
                                                            </div>
                                                        )}
                                                        {formatSuggestionConfidence(row?.suggested_confidence) && (
                                                            <div>
                                                                <Text type="secondary">
                                                                    Уверенность: {formatSuggestionConfidence(row?.suggested_confidence)}
                                                                </Text>
                                                            </div>
                                                        )}
                                                        {row?.suggested_explanation && (
                                                            <div>
                                                                <Text type="secondary">
                                                                    Почему: {row.suggested_explanation}
                                                                </Text>
                                                            </div>
                                                        )}
                                                        {row?.import_error_details && (
                                                            <div>
                                                                <Text type="secondary">
                                                                    Ошибка: {row.import_error_details}
                                                                </Text>
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div style={{ minWidth: 280, flex: "1 1 280px" }}>
                                                        <Text type="secondary">Действия</Text>
                                                        <Space
                                                            direction="vertical"
                                                            size={6}
                                                            style={{ marginTop: 4 }}
                                                        >
                                                            <Select
                                                                size="small"
                                                                style={{ width: 260 }}
                                                                value={row?.message_type || "UNKNOWN"}
                                                                options={supplierResponseMessageTypeOptions}
                                                                loading={!!responseMessageActionLoadingById[row.id]}
                                                                onChange={(value) => (
                                                                    handleClassifyResponseMessage(row.id, value)
                                                                )}
                                                            />
                                                            <Button
                                                                size="small"
                                                                loading={!!responseMessageActionLoadingById[row.id]}
                                                                onClick={() => handleRetryResponseMessage(row.id)}
                                                                disabled={!row?.can_retry}
                                                            >
                                                                Перепроверить это письмо
                                                            </Button>
                                                        </Space>
                                                    </div>
                                                </div>
                                            </div>
                                        ),
                                    },
                                ]}
                            />
                        </>
                    )}

                    <Form.Item>
                        <Space wrap>
                            <Button
                                onClick={() => (
                                    editingResponseConfig?.id
                                        ? handleCheckResponseConfigNow(
                                            editingResponseConfig.id
                                        )
                                        : message.info(
                                            "Сначала сохраните конфигурацию, затем выполните проверку."
                                        )
                                )}
                                loading={
                                    checkingResponseConfigId
                                    === editingResponseConfig?.id
                                }
                            >
                                Проверить почту сейчас
                            </Button>
                            <Button
                                type="primary"
                                htmlType="submit"
                                icon={<SaveOutlined />}
                                loading={responseConfigSaving}
                            >
                                {editingResponseConfig ? "Сохранить" : "Создать"}
                            </Button>
                            <Button
                                onClick={() => {
                                    setResponseConfigModalVisible(false);
                                    setEditingResponseConfig(null);
                                    responseConfigForm.resetFields();
                                    setResponseImportErrors([]);
                                    setResponseMessages([]);
                                    setResponseMessageActionLoadingById({});
                                }}
                            >
                                Отмена
                            </Button>
                        </Space>
                    </Form.Item>
                </Form>
            </Modal>

            <Modal
                title="Редактирование источника клиентского прайса"
                open={sourceUsageModalVisible}
                onCancel={() => {
                    setSourceUsageModalVisible(false);
                    setEditingSourceUsage(null);
                    sourceUsageForm.resetFields();
                }}
                footer={null}
                destroyOnClose
                width={760}
            >
                <Form
                    form={sourceUsageForm}
                    layout="vertical"
                    onFinish={handleSourceUsageSubmit}
                >
                    <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 16 }}
                        message={
                            editingSourceUsage
                                ? (
                                    `${
                                        editingSourceUsage.customer_name
                                        || `Клиент #${editingSourceUsage.customer_id}`
                                    } / ${
                                        editingSourceUsage.customer_config_name
                                        || (
                                            `Конфиг клиента `
                                            + `#${editingSourceUsage.customer_config_id}`
                                        )
                                    } / ${
                                        editingSourceUsage.provider_config_name
                                        || (
                                            `Конфиг поставщика `
                                            + `#${editingSourceUsage.provider_config_id}`
                                        )
                                    }`
                                )
                                : "Редактирование источника"
                        }
                    />

                    <div className="responsive-form-grid-2">
                        <Form.Item
                            name="markup"
                            label="Наценка"
                            rules={[
                                {
                                    required: true,
                                    message: "Укажите наценку",
                                },
                            ]}
                        >
                            <InputNumber
                                min={0.001}
                                step={0.001}
                                style={{ width: "100%" }}
                            />
                        </Form.Item>
                        <Form.Item
                            name="enabled"
                            label="Включено"
                            valuePropName="checked"
                        >
                            <Switch />
                        </Form.Item>
                        <Form.Item
                            name="mask_price_quantity"
                            label="Маскировать цену и остаток"
                            valuePropName="checked"
                            tooltip="Применяется только при трансляции этого поставщика в клиентский прайс. Исходный прайс поставщика не меняется."
                            extra="Стабильно в рамках недели: цена округляется до рублей, остаток уменьшается/сжимается."
                        >
                            <Switch />
                        </Form.Item>
                        <Form.Item name="min_price" label="Мин. цена">
                            <InputNumber min={0} step={1} style={{ width: "100%" }} />
                        </Form.Item>
                        <Form.Item name="max_price" label="Макс. цена">
                            <InputNumber min={0} step={1} style={{ width: "100%" }} />
                        </Form.Item>
                        <Form.Item name="min_quantity" label="Мин. количество">
                            <InputNumber min={0} step={1} style={{ width: "100%" }} />
                        </Form.Item>
                        <Form.Item name="max_quantity" label="Макс. количество">
                            <InputNumber min={0} step={1} style={{ width: "100%" }} />
                        </Form.Item>
                    </div>

                    <Divider>Фильтр брендов</Divider>
                    <div className="responsive-form-grid-2">
                        <Form.Item name="brand_filter_type" label="Тип">
                            <Select
                                allowClear
                                options={[
                                    { value: "include", label: "Только" },
                                    { value: "exclude", label: "Исключить" },
                                ]}
                            />
                        </Form.Item>
                        <Form.Item
                            name="brand_ids_text"
                            label="ID брендов (через запятую)"
                        >
                            <Input placeholder="Например: 12, 45, 90" />
                        </Form.Item>
                    </div>

                    <Divider>Фильтр позиций</Divider>
                    <div className="responsive-form-grid-2">
                        <Form.Item name="position_filter_type" label="Тип">
                            <Select
                                allowClear
                                options={[
                                    { value: "include", label: "Только" },
                                    { value: "exclude", label: "Исключить" },
                                ]}
                            />
                        </Form.Item>
                        <Form.Item
                            name="position_ids_text"
                            label="ID позиций (через запятую)"
                        >
                            <Input placeholder="Например: 101, 102, 103" />
                        </Form.Item>
                    </div>

                    <Divider>Наценка по брендам</Divider>
                    <Form.List name="brand_markups">
                        {(fields, { add, remove }) => (
                            <>
                                {fields.map((field) => (
                                    <div
                                        key={field.key}
                                        style={{
                                            marginBottom: 10,
                                            display: "flex",
                                            gap: 8,
                                            alignItems: "flex-end",
                                            flexWrap: "wrap",
                                        }}
                                    >
                                        <Form.Item
                                            name={[field.name, "brand"]}
                                            label="Бренд"
                                            rules={[
                                                {
                                                    required: true,
                                                    message: "Выберите бренд",
                                                },
                                            ]}
                                            style={{
                                                marginBottom: 0,
                                                flex: "1 1 260px",
                                                minWidth: 220,
                                            }}
                                        >
                                            <Select
                                                showSearch
                                                optionFilterProp="label"
                                                placeholder="Бренд"
                                                options={markupBrandOptions}
                                                loading={markupBrandLoading}
                                                style={{ width: "100%" }}
                                            />
                                        </Form.Item>
                                        <Form.Item
                                            name={[field.name, "markup"]}
                                            label="Нац."
                                            rules={[
                                                {
                                                    required: true,
                                                    message: "Укажите наценку",
                                                },
                                            ]}
                                            style={{ marginBottom: 0, width: 140 }}
                                        >
                                            <InputNumber
                                                min={0.01}
                                                step={0.1}
                                                style={{ width: "100%" }}
                                                placeholder="10 / 1.1"
                                            />
                                        </Form.Item>
                                        <Button
                                            danger
                                            size="small"
                                            icon={<DeleteOutlined />}
                                            onClick={() => remove(field.name)}
                                        >
                                            Удал.
                                        </Button>
                                    </div>
                                ))}
                                <Button type="dashed" onClick={() => add()}>
                                    + Бренд
                                </Button>
                            </>
                        )}
                    </Form.List>

                    <Form.Item>
                        <Space wrap>
                            <Button
                                type="primary"
                                htmlType="submit"
                                icon={<SaveOutlined />}
                                loading={sourceUsageSaving}
                            >
                                Сохранить
                            </Button>
                            <Button
                                onClick={() => {
                                    setSourceUsageModalVisible(false);
                                    setEditingSourceUsage(null);
                                    sourceUsageForm.resetFields();
                                }}
                            >
                                Отмена
                            </Button>
                        </Space>
                    </Form.Item>
                </Form>
            </Modal>

            <Modal
                title={
                    editingExternalRef
                        ? "Редактирование внешней связки"
                        : "Добавление внешней связки"
                }
                open={externalRefModalVisible}
                onCancel={() => {
                    setExternalRefModalVisible(false);
                    setEditingExternalRef(null);
                    externalRefForm.resetFields();
                }}
                footer={null}
                destroyOnClose
            >
                <Form
                    form={externalRefForm}
                    layout="vertical"
                    onFinish={handleExternalRefSubmit}
                    scrollToFirstError
                >
                    <Form.Item
                        name="source_system"
                        label="Источник"
                        rules={[{ required: true, message: "Выберите источник" }]}
                    >
                        <Select
                            options={externalSourceOptions}
                            placeholder="Например: DRAGONZAP"
                        />
                    </Form.Item>

                    <Form.Item
                        name="external_supplier_id"
                        label="External supplier_id"
                        tooltip="Если сайт передает стабильный supplier_id, лучше хранить именно его."
                    >
                        <InputNumber min={1} style={{ width: "100%" }} />
                    </Form.Item>

                    <Form.Item
                        name="external_supplier_name"
                        label="Имя / линия качества"
                        tooltip="Например supplier_name или понятное имя линии качества."
                        rules={[
                            ({ getFieldValue }) => ({
                                validator(_, value) {
                                    const hasId = getFieldValue("external_supplier_id");
                                    const hasName = String(value || "").trim();
                                    if (hasId || hasName) {
                                        return Promise.resolve();
                                    }
                                    return Promise.reject(
                                        new Error("Нужно указать supplier_id или имя линии")
                                    );
                                },
                            }),
                        ]}
                    >
                        <Input placeholder='Например: Ivers Premium / "Максимум"' />
                    </Form.Item>

                    <Form.Item
                        name="is_active"
                        label="Связка активна"
                        valuePropName="checked"
                    >
                        <Switch />
                    </Form.Item>

                    <Form.Item>
                        <Space wrap>
                            <Button
                                type="primary"
                                htmlType="submit"
                                icon={<SaveOutlined />}
                                loading={externalRefSaving}
                            >
                                {editingExternalRef ? "Сохранить" : "Добавить"}
                            </Button>
                            <Button
                                onClick={() => {
                                    setExternalRefModalVisible(false);
                                    setEditingExternalRef(null);
                                    externalRefForm.resetFields();
                                }}
                            >
                                Отмена
                            </Button>
                        </Space>
                    </Form.Item>
                </Form>
            </Modal>

            <Modal
                title="Объединить дубль поставщика"
                open={mergeModalVisible}
                onCancel={() => {
                    setMergeModalVisible(false);
                    mergeForm.resetFields();
                }}
                footer={null}
                destroyOnClose
            >
                <Alert
                    type="warning"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="Будьте внимательны"
                    description="Все заказы, документы, поступления и внешние связки будут перенесены с выбранного дубля в текущего поставщика. Исходный дубль после объединения будет удален."
                />
                <Form
                    form={mergeForm}
                    layout="vertical"
                    onFinish={handleMergeSubmit}
                    scrollToFirstError
                >
                    <Form.Item
                        name="source_provider_id"
                        label="Какого поставщика объединяем в текущего"
                        rules={[
                            {
                                required: true,
                                message: "Выберите дубль поставщика",
                            },
                        ]}
                    >
                        <Select
                            showSearch
                            loading={mergeCandidatesLoading}
                            placeholder="Выберите дубль поставщика"
                            optionFilterProp="label"
                            options={mergeCandidates.map((item) => ({
                                value: item.id,
                                label: `${item.name} · ID ${item.id}${item.is_virtual ? " · virtual" : ""}`,
                            }))}
                        />
                    </Form.Item>

                    <Form.Item>
                        <Space wrap>
                            <Button
                                type="primary"
                                danger
                                htmlType="submit"
                                icon={<SwapOutlined />}
                                loading={mergeSaving}
                            >
                                Объединить
                            </Button>
                            <Button
                                onClick={() => {
                                    setMergeModalVisible(false);
                                    mergeForm.resetFields();
                                }}
                            >
                                Отмена
                            </Button>
                        </Space>
                    </Form.Item>
                </Form>
            </Modal>

            <Modal
                title="Отклонить обновление прайса"
                open={Boolean(rejectReview)}
                okText="Отклонить"
                okButtonProps={{
                    danger: true,
                    disabled: rejectReason.trim().length < 3,
                    loading: (
                        pricelistReviewActionId === rejectReview?.id
                    ),
                }}
                cancelText="Отмена"
                onOk={handleRejectPricelistReview}
                onCancel={() => {
                    setRejectReview(null);
                    setRejectReason('');
                }}
                destroyOnClose
            >
                <Alert
                    type="warning"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="Действующий прайс останется без изменений"
                    description={
                        rejectReview?.source_filename
                            ? `Файл: ${rejectReview.source_filename}`
                            : null
                    }
                />
                <Text strong>Причина отклонения</Text>
                <Input.TextArea
                    value={rejectReason}
                    onChange={(event) => setRejectReason(event.target.value)}
                    rows={4}
                    maxLength={4000}
                    showCount
                    placeholder="Например: поставщик прислал объединённый файл вместо прайса Cosmo CS"
                />
            </Modal>

            {/* Модалка аббревиатуры */}
            <Modal
                title={editingAbbr ? "Редактирование аббревиатуры" : "Добавление аббревиатуры"}
                open={abbrModalVisible}
                onCancel={() => {
                    setAbbrModalVisible(false);
                    setEditingAbbr(null);
                    abbrForm.resetFields();
                }}
                footer={null}
                destroyOnClose
            >
                <Form
                    form={abbrForm}
                    layout="vertical"
                    onFinish={handleAbbrSubmit}
                    onFinishFailed={({ errorFields }) => {
                        message.error('Не отправлено: проверьте обязательные поля');
                        if (errorFields?.length) {
                            Modal.error({
                                title: 'Ошибки формы',
                                content: (
                                    <ul style={{ paddingLeft: 18, margin: 0 }}>
                                        {errorFields.map((field) => (
                                            <li key={field.name.join('.')}>
                                                {field.errors?.[0] || field.name.join('.')}
                                            </li>
                                        ))}
                                    </ul>
                                ),
                            });
                            abbrForm.scrollToField(errorFields[0].name);
                        }
                    }}
                    scrollToFirstError
                >
                    <Form.Item
                        name="abbreviation"
                        label="Аббревиатура"
                        rules={[
                            { required: true, message: "Введите аббревиатуру" },
                            { max: 20, message: "Максимум 20 символов" },
                        ]}
                    >
                        <Input placeholder="Например: ABC" maxLength={20} />
                    </Form.Item>

                    <Form.Item>
                        <Space wrap>
                            <Button type="primary" htmlType="submit" icon={<SaveOutlined />}>
                                {editingAbbr ? "Обновить" : "Добавить"}
                            </Button>
                            <Button
                                onClick={() => {
                                    setAbbrModalVisible(false);
                                    setEditingAbbr(null);
                                    abbrForm.resetFields();
                                }}
                            >
                                Отмена
                            </Button>
                        </Space>
                    </Form.Item>
                </Form>
            </Modal>
            {/* Модал: загрузка прайс-листа */}
            <Modal
                title="Загрузка прайс-листа"
                open={uploadModalVisible}
                onCancel={() => {
                    setUploadModalVisible(false);
                    setUploadingForConfigId(null);
                    uploadForm.resetFields();
                }}
                footer={null}
                width={600}
                destroyOnClose
            >
                <Form
                    form={uploadForm}
                    layout="vertical"
                    onFinish={handleUploadPricelist}
                    onFinishFailed={({ errorFields }) => {
                        message.error('Не отправлено: проверьте обязательные поля');
                        if (errorFields?.length) {
                            Modal.error({
                                title: 'Ошибки формы',
                                content: (
                                    <ul style={{ paddingLeft: 18, margin: 0 }}>
                                        {errorFields.map((field) => (
                                            <li key={field.name.join('.')}>
                                                {field.errors?.[0] || field.name.join('.')}
                                            </li>
                                        ))}
                                    </ul>
                                ),
                            });
                            uploadForm.scrollToField(errorFields[0].name);
                        }
                    }}
                    scrollToFirstError
                >
                    <Form.Item
                        name="file"
                        label="Файл прайс-листа"
                        rules={[{ required: true, message: "Выберите файл" }]}
                    >
                        <Upload
                            accept=".xlsx,.xls,.csv"
                            maxCount={1}
                            beforeUpload={() => false}
                        >
                            <Button icon={<UploadOutlined />}>Выбрать файл</Button>
                        </Upload>
                    </Form.Item>

                    <Form.Item
                        name="use_stored_params"
                        label="Использовать параметры из конфигурации"
                        valuePropName="checked"
                        initialValue={true}
                    >
                        <input type="checkbox" />
                        <span style={{ marginLeft: 8 }}>Использовать сохраненные параметры парсинга</span>
                    </Form.Item>

                    <Form.Item label="Нумерация колонок и строк">
                        <Switch
                            checked={uploadNumberingFromOne}
                            onChange={setUploadNumberingFromOne}
                        />
                        <span style={{ marginLeft: 8 }}>
                            С 1 (1 = первая колонка)
                        </span>
                    </Form.Item>

                    <Form.Item noStyle shouldUpdate>
                        {({ getFieldValue }) => {
                            const useStoredParams = getFieldValue('use_stored_params');
                            if (useStoredParams) return null;

                            return (
                                <>
                                    <Divider>Параметры парсинга</Divider>

                                    <Form.Item
                                        name="start_row"
                                        label="Строка начала данных"
                                        rules={[{ required: true, message: "Укажите строку начала" }]}
                                    >
                                        <InputNumber
                                            min={uploadNumberingFromOne ? 1 : 0}
                                            style={{ width: "100%" }}
                                        />
                                    </Form.Item>

                                    <div className="responsive-form-grid-2">
                                        <Form.Item
                                            name="oem_col"
                                            label="Колонка OEM"
                                            rules={[{ required: true, message: "Укажите колонку OEM" }]}
                                        >
                                            <InputNumber
                                                min={uploadNumberingFromOne ? 1 : 0}
                                                style={{ width: "100%" }}
                                            />
                                        </Form.Item>

                                        <Form.Item name="name_col" label="Колонка названия">
                                            <InputNumber
                                                min={uploadNumberingFromOne ? 1 : 0}
                                                style={{ width: "100%" }}
                                            />
                                        </Form.Item>

                                        <Form.Item name="brand_col" label="Колонка бренда">
                                            <InputNumber
                                                min={uploadNumberingFromOne ? 1 : 0}
                                                style={{ width: "100%" }}
                                            />
                                        </Form.Item>

                                        <Form.Item
                                            name="multiplicity_col"
                                            label="Колонка кратности"
                                        >
                                            <InputNumber
                                                min={uploadNumberingFromOne ? 1 : 0}
                                                style={{ width: "100%" }}
                                            />
                                        </Form.Item>

                                        <Form.Item
                                            name="qty_col"
                                            label="Колонка количества"
                                            rules={[{ required: true, message: "Укажите колонку количества" }]}
                                        >
                                            <InputNumber
                                                min={uploadNumberingFromOne ? 1 : 0}
                                                style={{ width: "100%" }}
                                            />
                                        </Form.Item>

                                        <Form.Item
                                            name="price_col"
                                            label="Колонка цены"
                                            rules={[{ required: true, message: "Укажите колонку цены" }]}
                                        >
                                            <InputNumber
                                                min={uploadNumberingFromOne ? 1 : 0}
                                                style={{ width: "100%" }}
                                            />
                                        </Form.Item>
                                    </div>
                                </>
                            );
                        }}
                    </Form.Item>

                    <Form.Item>
                        <Space wrap>
                            <Button type="primary" htmlType="submit" loading={uploading} icon={<SaveOutlined />}>
                                Загрузить и обработать
                            </Button>
                            <Button
                                onClick={() => {
                                    setUploadModalVisible(false);
                                    setUploadingForConfigId(null);
                                    uploadForm.resetFields();
                                }}
                            >
                                Отмена
                            </Button>
                        </Space>
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
};

export default ProviderPage;
