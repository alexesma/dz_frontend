import { getPrintDevices } from '../api/printJobs';
import DispatchCalendar from './DispatchCalendar';
import { validateCalendar } from '../utils/dispatchCalendar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CustomerPricelistProgressModal from './CustomerPricelistProgressModal';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
    Alert,
    Card,
    Collapse,
    Form,
    Input,
    Button,
    message,
    Spin,
    Space,
    Select,
    Table,
    Modal,
    InputNumber,
    Popconfirm,
    Divider,
    Descriptions,
    Tag,
    Switch,
    Tabs,
    Tooltip,
    Typography,
} from 'antd';
import {
    SaveOutlined, ArrowLeftOutlined, PlusOutlined,
    EditOutlined, DeleteOutlined, SendOutlined, SettingOutlined,
    DownloadOutlined, SwapOutlined, CopyOutlined
} from '@ant-design/icons';

const { Text } = Typography;

const ConfigSection = ({ title, children, forceRender = false }) => (
    <Collapse
        defaultActiveKey={[]}
        style={{ marginBottom: 16, background: '#fff' }}
        items={[
            {
                key: title,
                label: <Text strong>{title}</Text>,
                forceRender,
                children,
            },
        ]}
    />
);

const hasFilterValue = (value) => value !== undefined
    && value !== null
    && value !== '';

const FILTER_FIELD_LABELS = {
    brand: 'бренд',
    position: 'позиция',
    applicability: 'применимость',
    honest_sign: 'Честный знак',
};

const FILTER_MODE_LABELS = {
    include: 'оставить только',
    only: 'оставить только',
    exclude: 'исключить',
};

const describeFilterBlock = (scope, filters = {}) => {
    const details = [];
    (filters.rules || []).forEach((rule) => {
        const valuesCount = (rule.values || []).length;
        if (rule.field && rule.mode && valuesCount) {
            details.push(
                `${scope}: ${FILTER_FIELD_LABELS[rule.field] || rule.field}, ${FILTER_MODE_LABELS[rule.mode] || rule.mode} (${valuesCount})`
            );
        }
    });
    const limits = [
        ['min_price', 'цена от'],
        ['max_price', 'цена до'],
        ['min_quantity', 'количество от'],
        ['max_quantity', 'количество до'],
    ];
    limits.forEach(([field, label]) => {
        if (hasFilterValue(filters[field])) details.push(`${scope}: ${label} ${filters[field]}`);
    });
    (filters.price_intervals || []).forEach((interval) => {
        details.push(
            `${scope}: цена ${interval.min_price}–${interval.max_price}, коэффициент ${interval.coefficient}`
        );
    });
    (filters.supplier_quantity_filters || []).forEach((filter) => {
        details.push(
            `${scope}: поставщик #${filter.provider_id}, количество ${filter.min_quantity}–${filter.max_quantity}`
        );
    });
    const brandCount = (filters.brand_filters?.brands || []).length;
    if (brandCount) {
        details.push(
            `${scope}: бренды ${filters.brand_filters.type || 'exclude'} (${brandCount})`
        );
    }
    const positionCount = (filters.position_filters?.autoparts || []).length;
    if (positionCount) {
        details.push(
            `${scope}: позиции ${filters.position_filters.type || 'exclude'} (${positionCount})`
        );
    }
    return details;
};

const hasEffectiveFilterBlock = (filters = {}) => Object.values(filters || {}).some(
    (value) => value !== undefined
        && value !== null
        && value !== ''
        && (!Array.isArray(value) || value.length > 0)
        && (typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length > 0)
);

const describeConfigFilters = (config = {}) => {
    const usesStructuredDefaults = hasEffectiveFilterBlock(config.default_filters);
    const details = [
        ...describeFilterBlock('Общие', config.default_filters),
        ...describeFilterBlock('Наш прайс', config.own_filters),
        ...describeFilterBlock('Остальные прайсы', config.other_filters),
        ...(
            usesStructuredDefaults
                ? []
                : describeFilterBlock('Конфигурация', {
                    price_intervals: config.price_intervals,
                    supplier_quantity_filters: config.supplier_quantity_filters,
                })
        ),
    ];
    if (!usesStructuredDefaults && (config.brand_filters || []).length) {
        details.push(`Бренды старого формата (${config.brand_filters.length})`);
    }
    if ((config.category_filter || []).length) {
        details.push(`Категории (${config.category_filter.length})`);
    }
    if (!usesStructuredDefaults && (config.position_filters || []).length) {
        details.push(`Позиции старого формата (${config.position_filters.length})`);
    }
    Object.entries(config.supplier_filters || {}).forEach(([providerId, filters]) => {
        const source = (config.sources || []).find(
            (item) => Number(item.provider_id) === Number(providerId)
        );
        details.push(...describeFilterBlock(
            `Поставщик ${source?.provider_name || `#${providerId}`}`,
            filters
        ));
    });
    (config.sources || []).forEach((source) => {
        const sourceName = source.provider_name || source.provider_config_name || `#${source.id}`;
        details.push(...describeFilterBlock(`Источник ${sourceName}`, source));
        if ((source.provider_mailing_included_brands || []).length) {
            details.push(
                `Источник ${sourceName}: глобальный белый список поставщика (${source.provider_mailing_included_brands.length} брендов)`
            );
        }
        (source.additional_filters?.BRAND_FILTER_RULES || []).forEach((rule) => {
            details.push(
                `Источник ${sourceName}: правило бренда ${rule.mode || rule.action || ''}`.trim()
            );
        });
        if (['exclude', 'transform_only'].includes(source.additional_filters?.DRAGONZAP_MODE)) {
            details.push(`Источник ${sourceName}: режим ${source.additional_filters.DRAGONZAP_MODE}`);
        }
    });
    const extra = config.additional_filters || {};
    (extra.FINAL_FILTER_RULES || []).filter((rule) => rule.enabled !== false).forEach((rule) => {
        details.push(`Финальный фильтр: ${rule.field || 'правило'} ${rule.action || ''}`.trim());
    });
    if (extra.FINAL_FILTER_ENABLED) {
        const policy = extra.FINAL_FILTER_POLICY || {};
        if (policy.brand_mode && policy.brand_mode !== 'all') {
            details.push(`Финальный фильтр брендов: ${policy.brand_mode}`);
        }
        if (policy.position_mode && policy.position_mode !== 'all') {
            details.push(`Финальный фильтр позиций: ${policy.position_mode}`);
        }
        if (hasFilterValue(policy.min_quantity)) {
            details.push(`Финальный фильтр: количество от ${policy.min_quantity}`);
        }
    }
    return details;
};

import {
    getCustomerById,
    getCustomersSummary,
    fetchAllCustomersBrief,
    mergeCustomerInto,
    createCustomer,
    updateCustomer,
    deleteCustomer,
    getCustomerPricelistConfigs,
    createCustomerPricelistConfig,
    updateCustomerPricelistConfig,
    deleteCustomerPricelistConfig,
    copyCustomerPricelistConfig,
    getCustomerPricelistSources,
    createCustomerPricelistSource,
    updateCustomerPricelistSource,
    deleteCustomerPricelistSource,
    getCustomerOrderConfigs,
    createCustomerOrderConfig,
    updateCustomerOrderConfig,
    deleteCustomerOrderConfig,
    listCustomerReclamationEmails,
    addCustomerReclamationEmail,
    deleteCustomerReclamationEmail,
} from '../api/customers';
import { getProviderConfigOptions } from '../api/providers';
import { getEmailAccounts } from '../api/emailAccounts';
import { testEmailAccount } from '../api/emailAccounts';
import { getCanonicalBrands, lookupBrands } from '../api/brands';
import {
    getAllApplicabilityNodes,
    getHonestSignCategories,
    searchAutopartsByOem,
} from '../api/autoparts';
import {
    forwardLatestCustomerOrderForConfig,
    processCustomerOrderConfigNow,
    retryCustomerOrderErrorsForConfig,
} from '../api/customerOrders';
import DiadocBindingCard from './DiadocBindingCard';
import ClientContractsSection from './ClientContractsSection';
import useAuth from '../context/useAuth';
import api from '../api';

// Form.Item подсовывает дочернему элементу value и onChange — через них
// значение и попадает в форму. Раньше компонент их не принимал и не
// передавал дальше: Select оставался неуправляемым, значение виднелось
// на экране, но в форму не шло. Проверка читала пустоту и писала
// «Выберите значения» поверх выбранного, а правило отбора нельзя было
// сохранить вовсе — ни по применимости, ни по бренду, ни по позиции.
// Отсюда и пустые фильтры у клиентов, которым их заводили.
const FilterRuleValueSelect = ({
    form,
    watchPath,
    brandOptions,
    positionOptions,
    applicabilityOptions,
    honestSignOptions,
    positionLoading,
    onPositionSearch,
    ...formProps
}) => {
    const fieldType = Form.useWatch(watchPath, form);
    const settings = {
        brand: { options: brandOptions, placeholder: 'Выберите бренды' },
        position: { options: positionOptions, placeholder: 'Введите артикул OEM' },
        applicability: {
            options: applicabilityOptions,
            placeholder: 'Выберите узлы применимости',
        },
        honest_sign: {
            options: honestSignOptions,
            placeholder: 'Выберите категории ЧЗ',
        },
    }[fieldType];
    return (
        <Select
            {...formProps}
            mode="multiple"
            showSearch
            disabled={!settings}
            optionFilterProp="label"
            filterOption={fieldType === 'position' ? false : undefined}
            onSearch={fieldType === 'position' ? onPositionSearch : undefined}
            notFoundContent={
                fieldType === 'position' && positionLoading
                    ? <Spin size="small" />
                    : null
            }
            options={settings?.options || []}
            placeholder={settings?.placeholder || 'Сначала выберите тип фильтра'}
        />
    );
};

const CustomerPage = () => {
    const { user } = useAuth();
    const { customerId: customerIdParam } = useParams();
    const [searchParams, setSearchParams] = useSearchParams();
    const [customerFormTab, setCustomerFormTab] = useState('main');
    const pageTab = ['main', 'prices', 'links'].includes(searchParams.get('tab'))
        ? searchParams.get('tab')
        : 'main';
    const handlePageTabChange = (key) => {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            next.set('tab', key);
            return next;
        }, { replace: true });
    };
    const navigate = useNavigate();

    const isNew = !customerIdParam || customerIdParam.toLowerCase() === 'create';
    const customerId = !isNew ? Number(customerIdParam) : null;

    const [loading, setLoading] = useState(!isNew);
    // Окно читает состояние фоновой задачи; закрытие не прерывает сборку.
    const [pricelistTask, setPricelistTask] = useState(null);
    const [saving, setSaving] = useState(false);
    const [customerData, setCustomerData] = useState(null);
    const [sellerCompanies, setSellerCompanies] = useState([]);
    const [loadError, setLoadError] = useState('');
    const [loadVersion, setLoadVersion] = useState(0);
    // Рекламации: почты клиента
    const [reclamationEmails, setReclamationEmails] = useState([]);
    const [newReclamationEmail, setNewReclamationEmail] = useState('');
    const [reclamationEmailSaving, setReclamationEmailSaving] = useState(false);

    const [emexPrinters, setEmexPrinters] = useState([]);
    useEffect(() => {
        api.get('/settings/seller-companies')
            .then(({ data }) => setSellerCompanies(data || []))
            .catch(() => setSellerCompanies([]));
    }, []);
    const [configModalVisible, setConfigModalVisible] = useState(false);
    const [editingConfig, setEditingConfig] = useState(null);
    const [copyConfigModalVisible, setCopyConfigModalVisible] = useState(false);
    const [copyingConfig, setCopyingConfig] = useState(null);
    const [copyCustomerOptions, setCopyCustomerOptions] = useState([]);
    const [copyCustomersLoading, setCopyCustomersLoading] = useState(false);
    const [copyConfigSaving, setCopyConfigSaving] = useState(false);
    const [sourcesModalVisible, setSourcesModalVisible] = useState(false);
    const [activeConfig, setActiveConfig] = useState(null);
    const [sources, setSources] = useState([]);
    const [sourcesLoading, setSourcesLoading] = useState(false);
    const [configSaving, setConfigSaving] = useState(false);
    // Объединение дублей: карточку заводят руками, и она же приезжает
    // с сайта — получаются два лица одного клиента.
    const [mergeModalVisible, setMergeModalVisible] = useState(false);
    const [mergeCandidates, setMergeCandidates] = useState([]);
    const [mergeCandidatesLoading, setMergeCandidatesLoading] = useState(false);
    const [mergeSaving, setMergeSaving] = useState(false);
    const [mergeForm] = Form.useForm();
    const [providerOptions, setProviderOptions] = useState([]);
    const [supplierFilterProviders, setSupplierFilterProviders] = useState([]);
    const [editingSource, setEditingSource] = useState(null);
    const [orderConfig, setOrderConfig] = useState(null);
    const [orderConfigs, setOrderConfigs] = useState([]);
    const [selectedPriceConfigId, setSelectedPriceConfigId] = useState(null);
    const [orderConfigLoading, setOrderConfigLoading] = useState(false);
    const [orderInboxAccounts, setOrderInboxAccounts] = useState([]);
    const [priceOutAccounts, setPriceOutAccounts] = useState([]);
    const [brandFilterOptions, setBrandFilterOptions] = useState([]);
    const [markupBrandOptions, setMarkupBrandOptions] = useState([]);
    const [markupBrandLoading, setMarkupBrandLoading] = useState(false);
    const [brandFilterLoading, setBrandFilterLoading] = useState(false);
    const [autopartFilterOptions, setAutopartFilterOptions] = useState([]);
    const [autopartFilterLoading, setAutopartFilterLoading] = useState(false);
    const [applicabilityFilterOptions, setApplicabilityFilterOptions] = useState([]);
    const [honestSignFilterOptions, setHonestSignFilterOptions] = useState([]);
    const [orderInboxLoading, setOrderInboxLoading] = useState(false);
    const [orderInboxTestLoading, setOrderInboxTestLoading] = useState(false);
    const [orderProcessNowLoading, setOrderProcessNowLoading] = useState(false);
    const [orderRetryErrorsLoading, setOrderRetryErrorsLoading] = useState(false);
    const [orderForwardLatestLoading, setOrderForwardLatestLoading] = useState(false);
    const [referencePriceCustomers, setReferencePriceCustomers] = useState([]);
    const [referencePriceCustomersLoading, setReferencePriceCustomersLoading] = useState(false);
    const [referencePriceConfigs, setReferencePriceConfigs] = useState([]);
    const [referencePriceConfigsLoading, setReferencePriceConfigsLoading] = useState(false);
    const autopartSearchRequestRef = useRef(0);
    const autopartSearchTimerRef = useRef(null);

    const [customerForm] = Form.useForm();
    const syncMainContractToForm = useCallback((contract) => {
        customerForm.setFieldsValue({
            one_c_contract_name: contract.name || null,
            one_c_contract_number: contract.number,
            one_c_contract_date: contract.contract_date || null,
            one_c_contract_guid: contract.one_c_guid || null,
        });
    }, [customerForm]);
    const [configForm] = Form.useForm();
    const [copyConfigForm] = Form.useForm();
    const [sourceForm] = Form.useForm();
    const [orderConfigForm] = Form.useForm();
    const useReferencePricelist = Form.useWatch(
        'use_reference_pricelist',
        orderConfigForm
    );
    const referencePricelistCustomerId = Form.useWatch(
        'reference_pricelist_customer_id',
        orderConfigForm
    );

    const extractApiError = useCallback((err, fallback) => {
        const detail = err?.response?.data?.detail;
        if (Array.isArray(detail)) {
            return detail
                .map((item) => {
                    const text = item?.msg || item?.message || JSON.stringify(item);
                    const location = Array.isArray(item?.loc)
                        ? item.loc.filter((part) => part !== 'body').join('.')
                        : '';
                    return location ? `${location}: ${text}` : text;
                })
                .filter(Boolean)
                .join('; ') || fallback;
        }
        if (typeof detail === 'string' && detail.trim()) {
            return detail;
        }
        if (detail && typeof detail === 'object') {
            if (typeof detail.message === 'string' && detail.message.trim()) {
                return detail.message;
            }
            if (typeof detail.error === 'string' && detail.error.trim()) {
                return detail.error;
            }
            try {
                return JSON.stringify(detail);
            } catch {
                return fallback;
            }
        }
        return err?.message || fallback;
    }, []);

    const normalizeSourceMarkup = useCallback((value) => {
        const numeric = Number(value);
        if (!Number.isFinite(numeric) || numeric <= 0) {
            return 1.0;
        }
        return numeric;
    }, []);

    const formatSourceMarkup = useCallback((value) => {
        const numeric = Number(value);
        if (!Number.isFinite(numeric) || numeric <= 0) {
            return '1.0 (без изменения)';
        }
        if (numeric === 1) {
            return '1.0 (без изменения)';
        }
        return String(value);
    }, []);

    const parseBrandMarkupsFromRows = useCallback((rows) => {
        const result = {};
        (rows || []).forEach((row) => {
            const brand = String(row?.brand || '').trim().toUpperCase();
            const numeric = Number(String(row?.markup ?? '').replace(',', '.'));
            if (!brand || !Number.isFinite(numeric) || numeric <= 0) return;
            result[brand] = numeric;
        });
        return result;
    }, []);

    const formatBrandMarkupsToRows = useCallback((value) => {
        return Object.entries(value || {})
            .map(([brand, markup]) => {
                const numeric = Number(markup);
                if (!Number.isFinite(numeric) || numeric <= 0) return null;
                return {
                    brand: String(brand || '').trim().toUpperCase(),
                    markup: numeric,
                };
            })
            .filter((item) => item?.brand);
    }, []);

    const mapBrandLookupOptions = useCallback((brands = []) => (
        (brands || []).map((brand) => ({
            value: String(brand.id),
            label: `${brand.name} (ID: ${brand.id})`,
        }))
    ), []);

    const mapMarkupBrandOptions = useCallback((brands = []) => {
        return (brands || [])
            .filter((brand) => brand?.name)
            .map((brand) => ({
                value: String(brand.name).toUpperCase(),
                label: brand.name,
            }))
            .sort((a, b) => a.label.localeCompare(b.label, 'ru'));
    }, []);

    const mergeOptionsByValue = useCallback((current = [], incoming = []) => {
        const merged = new Map();
        [...current, ...incoming].forEach((option) => {
            if (!option?.value) return;
            merged.set(String(option.value), {
                value: String(option.value),
                label: option.label,
            });
        });
        return Array.from(merged.values());
    }, []);

    const collectFilterBrandIds = useCallback((filters = {}) => (
        (filters?.brand_filters?.brands || []).map((value) => String(value))
    ), []);

    const collectConfigBrandIds = useCallback((config = {}) => {
        const ids = new Set();
        [
            config?.default_filters,
            config?.own_filters,
            config?.other_filters,
            ...Object.values(config?.supplier_filters || {}),
        ].forEach((filters) => {
            collectFilterBrandIds(filters).forEach((value) => ids.add(value));
        });
        return Array.from(ids);
    }, [collectFilterBrandIds]);

    const ensureBrandFilterOptionsByIds = useCallback(async (ids = []) => {
        const normalizedIds = Array.from(
            new Set((ids || []).map((value) => String(value || '').trim()).filter(Boolean))
        );
        if (!normalizedIds.length) return;
        try {
            const { data } = await lookupBrands('', normalizedIds.length, normalizedIds);
            const options = mapBrandLookupOptions(data || []);
            setBrandFilterOptions((prev) => mergeOptionsByValue(prev, options));
        } catch (err) {
            console.error('Load brand labels by ids failed:', err);
        }
    }, [mapBrandLookupOptions, mergeOptionsByValue]);

    const sourceProviderOptions = useMemo(() => {
        const usedProviderConfigIds = new Set(
            (sources || [])
                .filter((source) => !editingSource || source.id !== editingSource.id)
                .map((source) => Number(source.provider_config_id))
                .filter((value) => Number.isFinite(value))
        );
        return providerOptions.map((opt) => {
            const label = `${opt.provider_name} • ${opt.name_price || `Конфиг #${opt.id}`}${opt.is_own_price ? ' (Наш)' : ''}`;
            const isUsed = usedProviderConfigIds.has(Number(opt.id));
            return {
                value: opt.id,
                label: isUsed ? `${label} — уже добавлен` : label,
                disabled: isUsed,
            };
        });
    }, [editingSource, providerOptions, sources]);

    const applyOrderConfigToForm = useCallback((config) => {
        if (config) {
            const mergedOrderEmails = Array.from(
                new Set(
                    [...(config.order_emails || []), config.order_email]
                        .filter((value) => value)
                        .map((value) => String(value).trim())
                        .filter((value) => value)
                )
            );
            orderConfigForm.setFieldsValue({
                ...config,
                use_reference_pricelist: Boolean(config.reference_pricelist_config_id),
                order_emails: mergedOrderEmails.join(', '),
                order_reply_emails: (config.order_reply_emails || []).join(', '),
            });
        } else {
            orderConfigForm.resetFields();
            orderConfigForm.setFieldsValue({
                order_start_row: 1,
                ship_mode: 'REPLACE_QTY',
                price_tolerance_pct: 2,
                price_warning_pct: 5,
                forward_customer_order_enabled: false,
                forward_customer_order_email: null,
                forward_customer_order_email_account_id: null,
                use_reference_pricelist: false,
                reference_pricelist_customer_id: null,
                reference_pricelist_config_id: null,
                is_active: true,
            });
        }
    }, [orderConfigForm]);

    const loadReferencePriceCustomers = useCallback(async () => {
        if (referencePriceCustomers.length || referencePriceCustomersLoading) return;
        setReferencePriceCustomersLoading(true);
        try {
            setReferencePriceCustomers(await fetchAllCustomersBrief());
        } catch (error) {
            console.error(error);
            message.error('Не удалось загрузить клиентов с прайсами');
        } finally {
            setReferencePriceCustomersLoading(false);
        }
    }, [referencePriceCustomers.length, referencePriceCustomersLoading]);

    useEffect(() => {
        if (useReferencePricelist) loadReferencePriceCustomers();
    }, [loadReferencePriceCustomers, useReferencePricelist]);

    useEffect(() => {
        let active = true;
        if (!useReferencePricelist || !referencePricelistCustomerId) {
            setReferencePriceConfigs([]);
            return () => {
                active = false;
            };
        }
        setReferencePriceConfigsLoading(true);
        getCustomerPricelistConfigs(referencePricelistCustomerId)
            .then(({ data }) => {
                if (active) setReferencePriceConfigs(data || []);
            })
            .catch((error) => {
                console.error(error);
                if (active) {
                    setReferencePriceConfigs([]);
                    message.error('Не удалось загрузить прайсы выбранного клиента');
                }
            })
            .finally(() => {
                if (active) setReferencePriceConfigsLoading(false);
            });
        return () => {
            active = false;
        };
    }, [referencePricelistCustomerId, useReferencePricelist]);

    const refreshOrderConfigs = useCallback(async (priceConfigId = selectedPriceConfigId) => {
        if (!customerId) {
            setOrderConfigs([]);
            setOrderConfig(null);
            applyOrderConfigToForm(null);
            return [];
        }
        const orderResp = await getCustomerOrderConfigs(customerId);
        const configs = orderResp.data || [];
        setOrderConfigs(configs);
        const activeConfig = configs.find(
            (cfg) => cfg.pricelist_config_id === priceConfigId
        );
        setOrderConfig(activeConfig || null);
        applyOrderConfigToForm(activeConfig || null);
        return configs;
    }, [applyOrderConfigToForm, customerId, selectedPriceConfigId]);


    const dayOptions = [
        { label: 'Пн', value: 'mon' },
        { label: 'Вт', value: 'tue' },
        { label: 'Ср', value: 'wed' },
        { label: 'Чт', value: 'thu' },
        { label: 'Пт', value: 'fri' },
        { label: 'Сб', value: 'sat' },
        { label: 'Вс', value: 'sun' },
    ];
    const timeOptions = Array.from({ length: 24 }, (_, i) => {
        const hour = String(i).padStart(2, '0');
        return { label: `${hour}:00`, value: `${hour}:00` };
    });

    useEffect(() => {
        let mounted = true;
        const loadAccounts = async () => {
            setOrderInboxLoading(true);
            try {
                const { data } = await getEmailAccounts();
                const orderInFiltered = (data || []).filter((account) => {
                    if (!account?.is_active) return false;
                    return (account.purposes || []).includes('orders_in');
                });
                const priceOutFiltered = (data || []).filter(
                    (account) => account?.is_active
                );
                if (mounted) {
                    setOrderInboxAccounts(orderInFiltered);
                    setPriceOutAccounts(priceOutFiltered);
                }
            } catch (err) {
                console.error('Load email accounts failed:', err);
            } finally {
                if (mounted) {
                    setOrderInboxLoading(false);
                }
            }
        };
        loadAccounts();
        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        let mounted = true;
        const loadBrands = async () => {
            setMarkupBrandLoading(true);
            setBrandFilterLoading(true);
            try {
                const { data } = await getCanonicalBrands();
                if (!mounted) return;
                const brands = data || [];
                setMarkupBrandOptions(mapMarkupBrandOptions(brands));
                setBrandFilterOptions(mapBrandLookupOptions(brands));
            } catch (err) {
                console.error('Load brand options failed:', err);
            } finally {
                if (mounted) {
                    setMarkupBrandLoading(false);
                    setBrandFilterLoading(false);
                }
            }
        };
        loadBrands();
        return () => {
            mounted = false;
        };
    }, [mapBrandLookupOptions, mapMarkupBrandOptions]);

    useEffect(() => {
        let mounted = true;
        const loadCatalogFilterOptions = async () => {
            try {
                const [applicabilityResponse, honestSignResponse] = await Promise.all([
                    getAllApplicabilityNodes(),
                    getHonestSignCategories(),
                ]);
                if (!mounted) return;
                const nodes = applicabilityResponse.data || [];
                const nodesById = new Map(nodes.map((node) => [Number(node.id), node]));
                const labelForNode = (node) => {
                    const labels = [node.name];
                    const visited = new Set([Number(node.id)]);
                    let parentId = node.parent_id;
                    while (parentId && !visited.has(Number(parentId))) {
                        visited.add(Number(parentId));
                        const parent = nodesById.get(Number(parentId));
                        if (!parent) break;
                        labels.unshift(parent.name);
                        parentId = parent.parent_id;
                    }
                    return labels.join(' → ');
                };
                setApplicabilityFilterOptions(nodes.map((node) => ({
                    value: String(node.id),
                    label: labelForNode(node),
                })));
                setHonestSignFilterOptions((honestSignResponse.data || []).map((item) => ({
                    value: String(item.id),
                    label: item.code ? `${item.name} (${item.code})` : item.name,
                })));
            } catch (err) {
                console.error('Load catalog filter options failed:', err);
            }
        };
        loadCatalogFilterOptions();
        return () => {
            mounted = false;
        };
    }, []);

    const brandSelectFilterOption = useCallback((input, option) => {
        const normalizedInput = String(input || '').trim().toLowerCase();
        const normalizedLabel = String(option?.label || '').toLowerCase();
        return normalizedLabel.includes(normalizedInput);
    }, []);

    const handleAutopartFilterSearch = useCallback((rawValue) => {
        const value = String(rawValue || '').trim();
        if (autopartSearchTimerRef.current) {
            clearTimeout(autopartSearchTimerRef.current);
        }
        if (!value || value.length < 2) {
            setAutopartFilterOptions([]);
            setAutopartFilterLoading(false);
            return;
        }
        autopartSearchTimerRef.current = setTimeout(async () => {
            const requestId = autopartSearchRequestRef.current + 1;
            autopartSearchRequestRef.current = requestId;
            setAutopartFilterLoading(true);
            try {
                const { data } = await searchAutopartsByOem(value, 50);
                if (autopartSearchRequestRef.current !== requestId) return;
                const options = (data || []).map((item) => ({
                    value: String(item.id),
                    label: `${item.oem_number} • ${item.brand} • ${item.name || 'Без названия'}`,
                }));
                setAutopartFilterOptions(options);
            } catch (err) {
                if (autopartSearchRequestRef.current !== requestId) return;
                console.error('Autopart lookup failed:', err);
            } finally {
                if (autopartSearchRequestRef.current === requestId) {
                    setAutopartFilterLoading(false);
                }
            }
        }, 250);
    }, []);

    useEffect(() => {
        return () => {
            if (autopartSearchTimerRef.current) {
                clearTimeout(autopartSearchTimerRef.current);
            }
        };
    }, []);

    const formatSchedule = (cfg) => {
        const days = (cfg.schedule_days || [])
            .map((d) => dayOptions.find((opt) => opt.value === d)?.label || d)
            .join(', ');
        const times = (cfg.schedule_times || []).join(', ');
        if (!days && !times) return '—';
        if (days && times) return `${days} • ${times}`;
        return days || times;
    };

    const formatLastSentAt = (value) => {
        if (!value) return 'Ещё не отправлялся';
        const parsed = new Date(value);
        if (Number.isNaN(parsed.getTime())) return '—';
        return new Intl.DateTimeFormat('ru-RU', {
            dateStyle: 'short',
            timeStyle: 'medium',
        }).format(parsed);
    };

    const buildFilterPayload = (group = {}) => {
        const payload = {};
        const minPrice = group.min_price;
        const maxPrice = group.max_price;
        const minQty = group.min_quantity;
        const maxQty = group.max_quantity;

        if (minPrice !== undefined && minPrice !== null && minPrice !== '') {
            payload.min_price = Number(minPrice);
        }
        if (maxPrice !== undefined && maxPrice !== null && maxPrice !== '') {
            payload.max_price = Number(maxPrice);
        }
        if (minQty !== undefined && minQty !== null && minQty !== '') {
            payload.min_quantity = Number(minQty);
        }
        if (maxQty !== undefined && maxQty !== null && maxQty !== '') {
            payload.max_quantity = Number(maxQty);
        }

        payload.rules = (group.rules || [])
            .filter((rule) => rule?.field && rule?.mode && (rule.values || []).length)
            .map((rule) => ({
                field: rule.field,
                mode: rule.mode,
                values: toIntList(rule.values),
            }))
            .filter((rule) => rule.values.length);

        if (group.price_intervals && group.price_intervals.length) {
            payload.price_intervals = group.price_intervals
                .filter(
                    (item) =>
                        item &&
                        item.min_price !== undefined &&
                        item.max_price !== undefined &&
                        item.coefficient !== undefined
                )
                .map((item) => ({
                    min_price: Number(item.min_price),
                    max_price: Number(item.max_price),
                    coefficient: Number(item.coefficient),
                }));
        }

        if (group.supplier_quantity_filters && group.supplier_quantity_filters.length) {
            payload.supplier_quantity_filters = group.supplier_quantity_filters
                .filter(
                    (item) =>
                        item &&
                        item.provider_id &&
                        (
                            (item.min_quantity !== undefined && item.min_quantity !== null)
                            || (item.max_quantity !== undefined && item.max_quantity !== null)
                        )
                )
                .map((item) => ({
                    provider_id: Number(item.provider_id),
                    min_quantity:
                        item.min_quantity === undefined || item.min_quantity === null
                            ? null
                            : Number(item.min_quantity),
                    max_quantity:
                        item.max_quantity === undefined || item.max_quantity === null
                            ? null
                            : Number(item.max_quantity),
                }));
        }

        return payload;
    };

    const mapFilterToForm = (filters = {}) => {
        const brandFilters = filters.brand_filters || {};
        const positionFilters = filters.position_filters || {};
        const legacyRules = [];
        if (brandFilters.type && (brandFilters.brands || []).length) {
            legacyRules.push({
                field: 'brand',
                mode: brandFilters.type,
                values: brandFilters.brands,
            });
        }
        if (positionFilters.type && (positionFilters.autoparts || []).length) {
            legacyRules.push({
                field: 'position',
                mode: positionFilters.type,
                values: positionFilters.autoparts,
            });
        }
        return {
            min_price: filters.min_price ?? null,
            max_price: filters.max_price ?? null,
            min_quantity: filters.min_quantity ?? null,
            max_quantity: filters.max_quantity ?? null,
            rules: (filters.rules?.length ? filters.rules : legacyRules).map((rule) => ({
                ...rule,
                values: (rule.values || []).map((value) => String(value)),
            })),
            price_intervals: filters.price_intervals || [],
            supplier_quantity_filters: filters.supplier_quantity_filters || [],
        };
    };

    const buildSupplierFilters = (list = []) => {
        const mapping = {};
        (list || []).forEach((item) => {
            if (!item?.provider_id) return;
            const { provider_id, ...rest } = item;
            mapping[String(provider_id)] = buildFilterPayload(rest);
        });
        return mapping;
    };

    const renderFilterFields = (namePrefix, options = {}) => {
        const showSupplierQty = options.showSupplierQty ?? true;
        const absolutePrefix = options.absolutePrefix || namePrefix;
        return (
            <>
                <div className="responsive-form-grid-4">
                    <Form.Item name={[...namePrefix, 'min_price']} label="Мин. цена">
                        <InputNumber min={0} step={1} style={{ width: '100%' }} />
                    </Form.Item>
                    <Form.Item name={[...namePrefix, 'max_price']} label="Макс. цена">
                        <InputNumber min={0} step={1} style={{ width: '100%' }} />
                    </Form.Item>
                    <Form.Item name={[...namePrefix, 'min_quantity']} label="Мин. количество">
                        <InputNumber min={0} step={1} style={{ width: '100%' }} />
                    </Form.Item>
                    <Form.Item name={[...namePrefix, 'max_quantity']} label="Макс. количество">
                        <InputNumber min={0} step={1} style={{ width: '100%' }} />
                    </Form.Item>
                </div>

                <Divider>Правила отбора</Divider>
                <Text type="secondary">
                    Все правила применяются одновременно. В одном правиле можно выбрать несколько значений.
                </Text>
                <Form.List name={[...namePrefix, 'rules']}>
                    {(fields, { add, remove }) => (
                        <Space direction="vertical" style={{ width: '100%', marginTop: 12 }}>
                            {fields.map((field) => (
                                <Card key={field.key} size="small">
                                    <div className="responsive-form-grid-key">
                                        <Form.Item
                                            name={[field.name, 'field']}
                                            label="Что фильтровать"
                                            rules={[{ required: true, message: 'Выберите тип' }]}
                                        >
                                            <Select
                                                onChange={() => configForm.setFieldValue(
                                                    [...absolutePrefix, 'rules', field.name, 'values'],
                                                    []
                                                )}
                                                options={[
                                                    { value: 'brand', label: 'Бренд' },
                                                    { value: 'position', label: 'Позиция' },
                                                    { value: 'applicability', label: 'Применимость' },
                                                    { value: 'honest_sign', label: 'Честный знак' },
                                                ]}
                                            />
                                        </Form.Item>
                                        <Form.Item
                                            name={[field.name, 'mode']}
                                            label="Условие"
                                            rules={[{ required: true, message: 'Выберите условие' }]}
                                        >
                                            <Select options={[
                                                { value: 'include', label: 'Оставить только' },
                                                { value: 'exclude', label: 'Исключить' },
                                            ]} />
                                        </Form.Item>
                                        <Form.Item
                                            name={[field.name, 'values']}
                                            label="Значения"
                                            rules={[{ required: true, message: 'Выберите значения' }]}
                                        >
                                            <FilterRuleValueSelect
                                                form={configForm}
                                                watchPath={[
                                                    ...absolutePrefix,
                                                    'rules',
                                                    field.name,
                                                    'field',
                                                ]}
                                                brandOptions={brandFilterOptions}
                                                positionOptions={autopartFilterOptions}
                                                applicabilityOptions={applicabilityFilterOptions}
                                                honestSignOptions={honestSignFilterOptions}
                                                positionLoading={autopartFilterLoading}
                                                onPositionSearch={handleAutopartFilterSearch}
                                            />
                                        </Form.Item>
                                        <Button danger onClick={() => remove(field.name)}>
                                            Удалить правило
                                        </Button>
                                    </div>
                                </Card>
                            ))}
                            <Button
                                type="dashed"
                                icon={<PlusOutlined />}
                                onClick={() => add({ mode: 'exclude', values: [] })}
                            >
                                Добавить правило
                            </Button>
                        </Space>
                    )}
                </Form.List>

                <Divider>Интервалы цен</Divider>
                <Form.List name={[...namePrefix, 'price_intervals']}>
                    {(fields, { add, remove }) => (
                        <>
                            {fields.map((field) => (
                                <div
                                    key={field.key}
                                    className="responsive-inline-grid"
                                    style={{ marginBottom: 12 }}
                                >
                                    <Form.Item name={[field.name, 'min_price']} label="От">
                                        <InputNumber min={0} step={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item name={[field.name, 'max_price']} label="До">
                                        <InputNumber min={0} step={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item name={[field.name, 'coefficient']} label="Коэф.">
                                        <InputNumber
                                            min={0}
                                            step={0.1}
                                            style={{ width: '100%' }}
                                            placeholder="1.3 или 30"
                                        />
                                    </Form.Item>
                                    <Button danger onClick={() => remove(field.name)}>
                                        Удалить
                                    </Button>
                                </div>
                            ))}
                            <Button onClick={() => add()} type="dashed">
                                Добавить интервал
                            </Button>
                        </>
                    )}
                </Form.List>

                {showSupplierQty && (
                    <>
                        <Divider>Фильтры по количеству у поставщиков</Divider>
                        <Form.List name={[...namePrefix, 'supplier_quantity_filters']}>
                            {(fields, { add, remove }) => (
                                <>
                                    {fields.map((field) => (
                                        <div
                                            key={field.key}
                                            className="responsive-inline-grid"
                                            style={{ marginBottom: 12 }}
                                        >
                                            <Form.Item name={[field.name, 'provider_id']} label="Поставщик">
                                                <Select
                                                    showSearch
                                                    optionFilterProp="label"
                                                    options={supplierFilterProviders.map((provider) => ({
                                                        value: provider.id,
                                                        label: provider.name,
                                                    }))}
                                                />
                                            </Form.Item>
                                            <Form.Item name={[field.name, 'min_quantity']} label="Мин. кол-во">
                                                <InputNumber min={0} step={1} style={{ width: '100%' }} />
                                            </Form.Item>
                                            <Form.Item name={[field.name, 'max_quantity']} label="Макс. кол-во">
                                                <InputNumber min={0} step={1} style={{ width: '100%' }} />
                                            </Form.Item>
                                            <Button danger onClick={() => remove(field.name)}>
                                                Удалить
                                            </Button>
                                        </div>
                                    ))}
                                    <Button onClick={() => add()} type="dashed">
                                        Добавить фильтр поставщика
                                    </Button>
                                </>
                            )}
                        </Form.List>
                    </>
                )}
            </>
        );
    };

    const toIntList = (values) =>
        (values || [])
            .map((v) => Number.parseInt(v, 10))
            .filter((v) => Number.isFinite(v));

    // Загрузка данных клиента
    useEffect(() => {
        if (isNew) {
            customerForm.resetFields();
            customerForm.setFieldsValue({
                credit_control_mode: 'off',
                payment_terms_days: 0,
                credit_limit: null,
            });
            setCustomerData(null);
            setLoadError('');
            setLoading(false);
            return;
        }

        if (!customerId || Number.isNaN(customerId)) {
            message.error('Некорректный идентификатор клиента');
            navigate('/customers');
            return;
        }

        (async () => {
            setLoading(true);
            setLoadError('');
            try {
                const { data: customer } = await getCustomerById(customerId);
                const { data: configs } = await getCustomerPricelistConfigs(customerId);
                let orderCfgs = [];
                try {
                    const orderResp = await getCustomerOrderConfigs(customerId);
                    orderCfgs = orderResp.data || [];
                } catch {
                    orderCfgs = [];
                }

                setCustomerData({
                    customer,
                    pricelist_configs: configs,
                });
                setOrderConfigs(orderCfgs);
                customerForm.setFieldValue("dispatch_calendar", customer.dispatch_calendar ?? null);

                customerForm.setFieldsValue({
                    name: customer.name,
                    one_c_contract_name: customer.one_c_contract_name,
                    one_c_contract_number: customer.one_c_contract_number,
                    one_c_contract_date: customer.one_c_contract_date,
                    one_c_contract_guid: customer.one_c_contract_guid,
                    legal_name: customer.legal_name,
                    label_name: customer.label_name,
                    email_contact: customer.email_contact,
                    email_outgoing_price: customer.email_outgoing_price,
                    inn: customer.inn,
                    kpp: customer.kpp,
                    legal_address: customer.legal_address,
                    postal_address: customer.postal_address,
                    company_type: customer.company_type,
                    phone: customer.phone,
                    additional_phone: customer.additional_phone,
                    vat_rate: customer.vat_rate,
                    bank_bik: customer.bank_bik,
                    bank_name: customer.bank_name,
                    bank_city: customer.bank_city,
                    bank_account: customer.bank_account,
                    correspondent_account: customer.correspondent_account,
                    registration_source: customer.registration_source,
                    type_prices: customer.type_prices,
                    description: customer.description,
                    comment: customer.comment,
                    credit_control_mode: customer.credit_control_mode || 'off',
                    credit_limit: customer.credit_limit ?? null,
                    order_reply_mode: customer.order_reply_mode || 'standard',
                    payment_terms_days: customer.payment_terms_days ?? 0,
                    return_window_days: customer.return_window_days ?? null,
                    company_profile_id: customer.company_profile_id ?? null,
                });
            } catch (err) {
                const detail = extractApiError(
                    err,
                    'Не удалось загрузить клиента',
                );
                console.error(
                    `Failed to load customer ${customerId} edit page:`,
                    err,
                );
                setCustomerData(null);
                setOrderConfigs([]);
                setLoadError(detail);
                message.error(detail);
            } finally {
                setLoading(false);
            }
        })();
    }, [
        applyOrderConfigToForm,
        customerForm,
        customerId,
        extractApiError,
        isNew,
        loadVersion,
        navigate,
        orderConfigForm,
    ]);

    useEffect(() => {
        if (!selectedPriceConfigId) {
            setOrderConfig(null);
            applyOrderConfigToForm(null);
            return;
        }
        const activeConfig = orderConfigs.find(
            (cfg) => cfg.pricelist_config_id === selectedPriceConfigId
        );
        setOrderConfig(activeConfig || null);
        applyOrderConfigToForm(activeConfig || null);
    }, [selectedPriceConfigId, orderConfigs, applyOrderConfigToForm]);

    // Сохранение клиента
    const handleCustomerSubmit = async (values) => {
        setSaving(true);
        try {
            const payload = {
                ...values,
                // Очищенный выбор фирмы должен сохраниться как «основная».
                ...(sellerCompanies.length
                    ? { company_profile_id: values.company_profile_id ?? null }
                    : {}),
                credit_limit:
                    values.credit_limit === '' || values.credit_limit === undefined
                        ? null
                        : values.credit_limit,
                payment_terms_days: values.payment_terms_days || 0,
                credit_control_mode: values.credit_control_mode || 'off',
            };
            if (isNew) {
                const { data } = await createCustomer(payload);
                message.success('Клиент успешно создан');
                navigate(`/customers/${data.id}/edit`);
            } else {
                await updateCustomer(customerId, payload);
                message.success('Данные клиента обновлены');

                // Обновляем данные на странице
                const { data: customer } = await getCustomerById(customerId);
                const { data: configs } = await getCustomerPricelistConfigs(customerId);
                setCustomerData({ customer, pricelist_configs: configs });
            }
        } catch (err) {
            console.error(err);
            const apiDetail = err?.response?.data?.detail;
            const detail = extractApiError(err, 'Ошибка сохранения клиента');
            const field = apiDetail && typeof apiDetail === 'object'
                ? apiDetail.field
                : null;
            if (field) {
                customerForm.setFields([{ name: field, errors: [detail] }]);
                customerForm.scrollToField(field);
            }
            Modal.error({
                title: 'Не удалось сохранить клиента',
                content: detail,
                okText: 'Понятно',
            });
        } finally {
            setSaving(false);
        }
    };

    // ── Рекламации: почты клиента ────────────────────────────────────────
    const loadReclamationEmails = useCallback(async () => {
        if (isNew || !customerId) {
            return;
        }
        try {
            const { data } = await listCustomerReclamationEmails(customerId);
            setReclamationEmails(Array.isArray(data) ? data : []);
        } catch {
            setReclamationEmails([]);
        }
    }, [customerId, isNew]);

    useEffect(() => {
        void loadReclamationEmails();
    }, [loadReclamationEmails]);

    const handleAddReclamationEmail = async () => {
        const email = newReclamationEmail.trim();
        if (!email) {
            message.warning('Введите адрес');
            return;
        }
        setReclamationEmailSaving(true);
        try {
            await addCustomerReclamationEmail(customerId, { email });
            setNewReclamationEmail('');
            await loadReclamationEmails();
            message.success('Адрес добавлен');
        } catch (err) {
            message.error(
                err?.response?.data?.detail || 'Не удалось добавить адрес'
            );
        } finally {
            setReclamationEmailSaving(false);
        }
    };

    const handleDeleteReclamationEmail = async (emailId) => {
        try {
            await deleteCustomerReclamationEmail(customerId, emailId);
            await loadReclamationEmails();
        } catch (err) {
            message.error(
                err?.response?.data?.detail || 'Не удалось удалить адрес'
            );
        }
    };

    const openMergeModal = async () => {
        if (!customerId) return;
        setMergeModalVisible(true);
        mergeForm.resetFields();
        setMergeCandidatesLoading(true);
        try {
            // Именно summary: обычный список клиентов тянет все их
            // прайсы со всеми строками и карточками запчастей — сотни
            // тысяч объектов. Браузер отваливался по таймауту, список
            // оставался пустым, а сервер упирался в предел памяти.
            // Здесь нужны только имя и ИНН, страницами по 200.
            const страницы = [];
            let страница = 1;
            for (;;) {
                const { data } = await getCustomersSummary({
                    page: страница,
                    page_size: 200,
                });
                страницы.push(...(data?.items || []));
                if (страница >= (data?.pages || 1) || страница > 25) break;
                страница += 1;
            }
            setMergeCandidates(
                страницы.filter((item) => Number(item.id) !== Number(customerId))
            );
        } catch (err) {
            console.error(err);
            setMergeCandidates([]);
            message.error('Не удалось загрузить список клиентов для объединения');
        } finally {
            setMergeCandidatesLoading(false);
        }
    };

    const handleMergeSubmit = async (values) => {
        if (!customerId) return;
        setMergeSaving(true);
        try {
            await mergeCustomerInto(customerId, Number(values.source_customer_id));
            message.success('Дубль клиента объединён с текущим');
            setMergeModalVisible(false);
            mergeForm.resetFields();
            const { data: customer } = await getCustomerById(customerId);
            const { data: configs } = await getCustomerPricelistConfigs(customerId);
            setCustomerData({ customer, pricelist_configs: configs });
        } catch (err) {
            console.error(err);
            message.error(extractApiError(err, 'Не удалось объединить клиентов'));
        } finally {
            setMergeSaving(false);
        }
    };

    // Удаление клиента
    const handleDeleteCustomer = async () => {
        if (!customerId) return;

        try {
            await deleteCustomer(customerId);
            message.success('Клиент удалён');
            navigate('/customers');
        } catch (err) {
            message.error(err?.message || 'Ошибка удаления клиента');
        }
    };

    const handleOrderConfigSubmit = async (values) => {
        if (!customerId) return;
        if (!selectedPriceConfigId) {
            message.warning('Выберите конфигурацию прайса');
            return;
        }
        setOrderConfigLoading(true);
        try {
            const useSharedPrice = Boolean(values.use_reference_pricelist);
            const storedValues = { ...values };
            delete storedValues.use_reference_pricelist;
            delete storedValues.reference_pricelist_customer_id;
            const payload = {
                ...storedValues,
                customer_id: customerId,
                pricelist_config_id: selectedPriceConfigId,
                reference_pricelist_config_id: useSharedPrice
                    ? values.reference_pricelist_config_id
                    : null,
                order_email: null,
                order_emails: (values.order_emails || '')
                    .split(',')
                    .map((v) => v.trim())
                    .filter((v) => v),
                order_reply_emails: (values.order_reply_emails || '')
                    .split(',')
                    .map((v) => v.trim())
                    .filter((v) => v),
                forward_customer_order_enabled: Boolean(values.forward_customer_order_enabled),
                forward_customer_order_email: values.forward_customer_order_email?.trim() || null,
                forward_customer_order_email_account_id:
                    values.forward_customer_order_email_account_id || null,
            };
            if (orderConfig) {
                await updateCustomerOrderConfig(orderConfig.id, payload);
                message.success('Конфигурация заказов обновлена');
            } else {
                await createCustomerOrderConfig(payload);
                message.success('Конфигурация заказов создана');
            }
            await refreshOrderConfigs(selectedPriceConfigId);
        } catch (error) {
            console.error(error);
            const detail = error?.response?.data?.detail;
            message.error(
                Array.isArray(detail) ? detail.join('; ') : (
                    detail || 'Ошибка сохранения конфигурации заказов'
                )
            );
        } finally {
            setOrderConfigLoading(false);
        }
    };

    const handleOrderInboxTest = async () => {
        const accountId = orderConfigForm.getFieldValue('email_account_id');
        if (!accountId) {
            message.warning('Выберите почтовый ящик для проверки');
            return;
        }
        setOrderInboxTestLoading(true);
        try {
            const { data } = await testEmailAccount(accountId, {
                imap: true,
                smtp: false,
            });
            if (data.imap_ok) {
                message.success('IMAP доступ подтверждён');
            } else {
                Modal.error({
                    title: 'IMAP проверка не пройдена',
                    content: data.imap_error || 'Неизвестная ошибка',
                });
            }
        } catch (err) {
            console.error('IMAP test failed:', err);
            message.error('Не удалось проверить IMAP доступ');
        } finally {
            setOrderInboxTestLoading(false);
        }
    };

    const handleProcessOrderConfigNow = async () => {
        if (!orderConfig?.id) {
            message.warning('Сначала сохраните конфигурацию обработки заказов');
            return;
        }
        setOrderProcessNowLoading(true);
        try {
            await processCustomerOrderConfigNow(orderConfig.id);
            message.success('Проверка почты запущена');
            await refreshOrderConfigs(orderConfig.pricelist_config_id);
        } catch (err) {
            const detail = err?.response?.data?.detail;
            message.error(detail || 'Не удалось запустить проверку почты');
        } finally {
            setOrderProcessNowLoading(false);
        }
    };

    const handleRetryOrderErrors = async () => {
        if (!orderConfig?.id) {
            message.warning('Сначала сохраните конфигурацию обработки заказов');
            return;
        }
        setOrderRetryErrorsLoading(true);
        try {
            const { data } = await retryCustomerOrderErrorsForConfig(
                orderConfig.id
            );
            const succeeded = data?.succeeded ?? 0;
            const failed = data?.failed ?? 0;
            message.success(
                `Перепроверка завершена: успешно ${succeeded}, с ошибкой ${failed}`
            );
        } catch (err) {
            const detail = err?.response?.data?.detail;
            message.error(detail || 'Не удалось перепроверить ошибки');
        } finally {
            setOrderRetryErrorsLoading(false);
        }
    };

    const handleForwardLatestOrder = async () => {
        if (!orderConfig?.id) {
            message.warning('Сначала сохраните конфигурацию обработки заказов');
            return;
        }
        setOrderForwardLatestLoading(true);
        try {
            const { data } = await forwardLatestCustomerOrderForConfig(
                orderConfig.id
            );
            message.success(
                data?.order_id
                    ? `Последний заказ #${data.order_id} переотправлен`
                    : 'Последний заказ переотправлен'
            );
        } catch (err) {
            const detail = err?.response?.data?.detail;
            message.error(detail || 'Не удалось переотправить последний заказ');
        } finally {
            setOrderForwardLatestLoading(false);
        }
    };

    // Работа с конфигурациями
    const openConfigModal = async (config = null) => {
        if (user?.role === 'admin') {
            getPrintDevices().then(({ data }) => setEmexPrinters(data)).catch(() => {
                setEmexPrinters([]);
            });
        }
        setEditingConfig(config);
        const configId = config?.id || null;
        setSelectedPriceConfigId(configId);
        if (configId) {
            const linkedOrderConfig = orderConfigs.find(
                (cfg) => cfg.pricelist_config_id === configId
            );
            setOrderConfig(linkedOrderConfig || null);
            applyOrderConfigToForm(linkedOrderConfig || null);
        } else {
            setOrderConfig(null);
            applyOrderConfigToForm(null);
        }
        setSupplierFilterProviders([]);
        if (config) {
            try {
                const { data } = await getCustomerPricelistSources(
                    customerId,
                    config.id
                );
                const providerMap = new Map();
                (data || []).forEach((item) => {
                    if (item.provider_id) {
                        providerMap.set(
                            item.provider_id,
                            item.provider_name || `Поставщик ${item.provider_id}`
                        );
                    }
                });
                setSupplierFilterProviders(
                    Array.from(providerMap.entries()).map(([id, name]) => ({
                        id,
                        name,
                    }))
                );
            } catch {
                setSupplierFilterProviders([]);
            }

            const supplierFilters = config.supplier_filters || {};
            const supplierList = Object.entries(supplierFilters).map(
                ([providerId, filters]) => ({
                    provider_id: Number(providerId),
                    ...mapFilterToForm(filters || {}),
                })
            );
            await ensureBrandFilterOptionsByIds(collectConfigBrandIds(config));
            configForm.setFieldsValue({
                ...config,
                outgoing_email_account_ids:
                    config.outgoing_email_account_ids?.length
                        ? config.outgoing_email_account_ids
                        : config.outgoing_email_account_id
                            ? [config.outgoing_email_account_id]
                            : [],
                default_filters: mapFilterToForm(config.default_filters || {}),
                own_filters: mapFilterToForm(config.own_filters || {}),
                other_filters: mapFilterToForm(config.other_filters || {}),
                supplier_filters: supplierList,
            });
        } else {
            configForm.resetFields();
            configForm.setFieldsValue({
                export_file_format: 'xlsx',
                collapse_duplicates_by_min_price: true,
            });
        }
        setConfigModalVisible(true);
    };

    const handleConfigSubmit = async (values) => {
        if (!customerId) return;

        setConfigSaving(true);
        try {
            const keepOrBuildFilter = (field) => (
                values[field] === undefined && editingConfig
                    ? (editingConfig[field] || {})
                    : buildFilterPayload(values[field])
            );
            const payload = {
                ...values,
                outgoing_email_account_ids: values.outgoing_email_account_ids || [],
                default_filters: keepOrBuildFilter('default_filters'),
                own_filters: keepOrBuildFilter('own_filters'),
                other_filters: keepOrBuildFilter('other_filters'),
                supplier_filters: values.supplier_filters === undefined && editingConfig
                    ? (editingConfig.supplier_filters || {})
                    : buildSupplierFilters(values.supplier_filters),
            };

            if (editingConfig) {
                const { data: updatedConfig } = await updateCustomerPricelistConfig(
                    customerId,
                    editingConfig.id,
                    payload,
                );
                const filterRuleCount = [
                    payload.default_filters,
                    payload.own_filters,
                    payload.other_filters,
                    ...Object.values(payload.supplier_filters || {}),
                ].reduce((total, filters) => total + (filters?.rules?.length || 0), 0);
                message.success(
                    filterRuleCount
                        ? `Конфигурация обновлена. Применено правил: ${filterRuleCount}`
                        : 'Конфигурация обновлена'
                );
                setEditingConfig(updatedConfig || editingConfig);
                setSelectedPriceConfigId(updatedConfig?.id || editingConfig.id);
            } else {
                const { data: createdConfig } = await createCustomerPricelistConfig(
                    customerId,
                    payload,
                );
                message.success('Конфигурация создана. Настройте обработку заказов ниже.');
                setEditingConfig(createdConfig || null);
                setSelectedPriceConfigId(createdConfig?.id || null);
                if (createdConfig) {
                    await ensureBrandFilterOptionsByIds(collectConfigBrandIds(createdConfig));
                    configForm.setFieldsValue({
                        ...createdConfig,
                        outgoing_email_account_ids:
                            createdConfig.outgoing_email_account_ids?.length
                                ? createdConfig.outgoing_email_account_ids
                                : createdConfig.outgoing_email_account_id
                                    ? [createdConfig.outgoing_email_account_id]
                                    : [],
                        default_filters: mapFilterToForm(createdConfig.default_filters || {}),
                        own_filters: mapFilterToForm(createdConfig.own_filters || {}),
                        other_filters: mapFilterToForm(createdConfig.other_filters || {}),
                        supplier_filters: Object.entries(createdConfig.supplier_filters || {}).map(
                            ([providerId, filters]) => ({
                                provider_id: Number(providerId),
                                ...mapFilterToForm(filters || {}),
                            })
                        ),
                    });
                }
            }

            // Обновляем данные
            const { data: configs } = await getCustomerPricelistConfigs(customerId);
            setCustomerData(prev => ({ ...prev, pricelist_configs: configs }));
        } catch (err) {
            console.error(err);
            message.error(extractApiError(err, 'Ошибка сохранения конфигурации'));
        } finally {
            setConfigSaving(false);
        }
    };

    const handleDeleteConfig = async (configId) => {
        if (!customerId) return;

        try {
            await deleteCustomerPricelistConfig(customerId, configId);
            message.success('Конфигурация удалена');

            // Обновляем данные
            const { data: configs } = await getCustomerPricelistConfigs(customerId);
            setCustomerData(prev => ({ ...prev, pricelist_configs: configs }));
        } catch (err) {
            console.error(err);
            message.error('Ошибка удаления конфигурации');
        }
    };

    const closeCopyConfigModal = () => {
        setCopyConfigModalVisible(false);
        setCopyingConfig(null);
        setCopyCustomerOptions([]);
        copyConfigForm.resetFields();
    };

    const openCopyConfigModal = async (config) => {
        if (!customerId || !config) return;

        setCopyingConfig(config);
        setCopyConfigModalVisible(true);
        copyConfigForm.setFieldsValue({
            target_customer_id: customerId,
            name: `${config.name} — копия`,
            is_active: false,
        });

        const currentCustomer = customerData?.customer;
        setCopyCustomerOptions(currentCustomer ? [currentCustomer] : []);
        setCopyCustomersLoading(true);
        try {
            const customers = await fetchAllCustomersBrief({
                pageSize: 200,
                maxPages: 100,
            });
            setCopyCustomerOptions(customers);
        } catch (err) {
            console.error(err);
            message.error(
                extractApiError(
                    err,
                    'Не удалось загрузить список клиентов для копирования'
                )
            );
        } finally {
            setCopyCustomersLoading(false);
        }
    };

    const handleCopyConfig = async (values) => {
        if (!customerId || !copyingConfig) return;

        const targetCustomerId = Number(values.target_customer_id);
        setCopyConfigSaving(true);
        try {
            const { data } = await copyCustomerPricelistConfig(
                customerId,
                copyingConfig.id,
                {
                    target_customer_id: targetCustomerId,
                    name: values.name?.trim(),
                    is_active: Boolean(values.is_active),
                }
            );
            const copiedConfig = data?.config;
            const targetCustomer = copyCustomerOptions.find(
                (item) => Number(item.id) === targetCustomerId
            );

            if (targetCustomerId === customerId) {
                const { data: configs } = await getCustomerPricelistConfigs(customerId);
                setCustomerData((prev) => ({
                    ...prev,
                    pricelist_configs: configs,
                }));
            }
            closeCopyConfigModal();

            Modal.confirm({
                title: 'Конфигурация скопирована',
                content: (
                    <Space direction="vertical" size={4}>
                        <span>
                            Новая конфигурация «{copiedConfig?.name || values.name}»
                            {' '}привязана к клиенту «{targetCustomer?.name || targetCustomerId}».
                        </span>
                        <span>
                            Источников: {data?.copied_sources ?? 0}; правил публикации:
                            {' '}{data?.copied_publication_rules ?? 0}.
                        </span>
                        {!copiedConfig?.is_active && (
                            <Text type="secondary">
                                Копия выключена. Проверьте настройки и включите её перед первой рассылкой.
                            </Text>
                        )}
                    </Space>
                ),
                okText: targetCustomerId === customerId
                    ? 'Открыть копию'
                    : 'Перейти к клиенту',
                cancelText: 'Закрыть',
                onOk: () => {
                    if (targetCustomerId === customerId && copiedConfig) {
                        return openConfigModal(copiedConfig);
                    }
                    navigate(`/customers/${targetCustomerId}/edit`);
                    return undefined;
                },
            });
        } catch (err) {
            console.error(err);
            message.error(
                extractApiError(err, 'Не удалось скопировать конфигурацию')
            );
        } finally {
            setCopyConfigSaving(false);
        }
    };

    const openSourcesModal = async (config) => {
        if (!customerId) return;
        setActiveConfig(config);
        setSourcesModalVisible(true);
        setSourcesLoading(true);
        try {
            const [sourcesResp, providerResp] = await Promise.all([
                getCustomerPricelistSources(customerId, config.id),
                getProviderConfigOptions(),
            ]);
            setSources(sourcesResp.data || []);
            setProviderOptions(providerResp.data || []);
        } catch (err) {
            console.error(err);
            message.error('Ошибка загрузки источников');
        } finally {
            setSourcesLoading(false);
        }
    };

    const closeSourcesModal = () => {
        setSourcesModalVisible(false);
        setActiveConfig(null);
        setSources([]);
        setEditingSource(null);
        sourceForm.resetFields();
    };

    const handleSourceSubmit = async (values) => {
        if (!customerId || !activeConfig) return;

        const duplicate = (sources || []).find(
            (source) =>
                Number(source.provider_config_id) === Number(values.provider_config_id)
                && (!editingSource || source.id !== editingSource.id)
        );
        if (duplicate) {
            message.warning('Этот источник уже добавлен в прайс клиента');
            return;
        }

        const normalizeOptionalPositive = (value) => {
            if (value === null || value === undefined || value === '') return null;
            const numeric = Number(value);
            if (!Number.isFinite(numeric) || numeric <= 0) return null;
            return numeric;
        };

        const payload = {
            provider_config_id: values.provider_config_id,
            enabled: values.enabled ?? true,
            markup: normalizeSourceMarkup(values.markup),
            mask_price_quantity: !!values.mask_price_quantity,
            brand_markups: parseBrandMarkupsFromRows(values.brand_markups),
            brand_filters: values.brand_filter_type
                ? {
                    type: values.brand_filter_type,
                    brands: toIntList(values.brand_ids),
                }
                : {},
            position_filters: values.position_filter_type
                ? {
                    type: values.position_filter_type,
                    autoparts: toIntList(values.position_ids),
                }
                : {},
            min_price: normalizeOptionalPositive(values.min_price),
            max_price: normalizeOptionalPositive(values.max_price),
            min_quantity: normalizeOptionalPositive(values.min_quantity),
            max_quantity: normalizeOptionalPositive(values.max_quantity),
            additional_filters: {
                DZ_EXPAND_BRANDS: !!values.dz_expand_brands,
            },
        };

        try {
            if (editingSource) {
                await updateCustomerPricelistSource(
                    customerId,
                    activeConfig.id,
                    editingSource.id,
                    payload
                );
                message.success('Источник обновлён');
            } else {
                await createCustomerPricelistSource(
                    customerId,
                    activeConfig.id,
                    payload
                );
                message.success('Источник добавлен');
            }
            const { data } = await getCustomerPricelistSources(
                customerId,
                activeConfig.id
            );
            setSources(data || []);
            setEditingSource(null);
            sourceForm.resetFields();
        } catch (err) {
            console.error(err);
            const detail = err?.response?.data?.detail;
            message.error(
                detail === 'This source is already added to the customer pricelist'
                    ? 'Этот источник уже добавлен в прайс клиента'
                    : 'Ошибка сохранения источника'
            );
        }
    };

    const handleEditSource = async (source) => {
        setEditingSource(source);
        await ensureBrandFilterOptionsByIds(source.brand_filters?.brands || []);
        const brandMarkupsRows = formatBrandMarkupsToRows(source.brand_markups || {});
        setMarkupBrandOptions((prev) => mergeOptionsByValue(
            prev,
            brandMarkupsRows.map((item) => ({
                value: item.brand,
                label: item.brand,
            }))
        ));
        sourceForm.setFieldsValue({
            provider_config_id: source.provider_config_id,
            enabled: source.enabled,
            markup: normalizeSourceMarkup(source.markup),
            mask_price_quantity: !!source.mask_price_quantity,
            brand_markups: brandMarkupsRows,
            brand_filter_type: source.brand_filters?.type || null,
            brand_ids: (source.brand_filters?.brands || []).map((v) => String(v)),
            position_filter_type: source.position_filters?.type || null,
            position_ids: (source.position_filters?.autoparts || []).map((v) => String(v)),
            min_price: source.min_price !== null && source.min_price !== undefined
                ? Number(source.min_price)
                : null,
            max_price: source.max_price !== null && source.max_price !== undefined
                ? Number(source.max_price)
                : null,
            min_quantity: source.min_quantity ?? null,
            max_quantity: source.max_quantity ?? null,
            dz_expand_brands: !!(source.additional_filters?.DZ_EXPAND_BRANDS),
        });
    };

    const handleDeleteSource = async (sourceId) => {
        if (!customerId || !activeConfig) return;
        try {
            await deleteCustomerPricelistSource(
                customerId,
                activeConfig.id,
                sourceId
            );
            message.success('Источник удалён');
            const { data } = await getCustomerPricelistSources(
                customerId,
                activeConfig.id
            );
            setSources(data || []);
        } catch (err) {
            console.error(err);
            message.error('Ошибка удаления источника');
        }
    };

    // Колонки таблицы конфигураций
    const configColumns = [
        {
            title: 'Конфигурация',
            key: 'name',
            width: 240,
            render: (_, record) => {
                const exists = orderConfigs.some(
                    (cfg) => cfg.pricelist_config_id === record.id
                );
                return (
                    <div>
                        <Text strong>{record.name}</Text>
                        <div>
                            <Tag color={exists ? 'green' : 'default'} style={{ marginTop: 4 }}>
                                {exists ? 'Заказы настроены' : 'Заказы: нет'}
                            </Tag>
                        </div>
                    </div>
                );
            },
        },
        {
            title: 'Состав',
            key: 'composition',
            width: 190,
            render: (_, record) => {
                const details = describeConfigFilters(record);
                return (
                    <Space direction="vertical" size={4}>
                        <Tag color="blue" style={{ margin: 0 }}>
                            Источников: {record.sources?.length ?? 0}
                        </Tag>
                        <Tooltip
                            placement="top"
                            styles={{ root: { maxWidth: 520 } }}
                            title={details.length ? (
                                <Space direction="vertical" size={2}>
                                    {details.map((detail, index) => (
                                        <span key={`${index}-${detail}`}>{detail}</span>
                                    ))}
                                </Space>
                            ) : 'Фильтры не настроены'}
                        >
                            <Tag
                                color={details.length ? 'orange' : 'default'}
                                style={{ margin: 0, cursor: 'help' }}
                            >
                                Фильтров: {details.length}
                            </Tag>
                        </Tooltip>
                    </Space>
                );
            },
        },
        {
            title: 'Отправка',
            key: 'schedule',
            render: (_, record) => (
                <div>
                    <div>{formatSchedule(record)}</div>
                    <div style={{ fontSize: 12, color: '#666' }}>
                        Последняя: {formatLastSentAt(record.last_sent_at)}
                    </div>
                </div>
            ),
        },
        {
            title: 'Активна',
            dataIndex: 'is_active',
            key: 'is_active',
            width: 100,
            render: (enabled) => (
                <Tag color={enabled ? 'green' : 'default'}>
                    {enabled ? 'Да' : 'Нет'}
                </Tag>
            ),
        },
        {
            title: 'Действия',
            key: 'actions',
            width: 160,
            render: (_, record) => (
                <Space size={4} wrap className="table-actions">
                    <Tooltip title="Изменить">
                        <Button
                            type="primary"
                            size="small"
                            icon={<EditOutlined />}
                            onClick={() => openConfigModal(record)}
                        />
                    </Tooltip>
                    <Tooltip title="Источники">
                        <Button
                            size="small"
                            icon={<SettingOutlined />}
                            onClick={() => openSourcesModal(record)}
                        />
                    </Tooltip>
                    <Tooltip title="Копировать конфигурацию">
                        <Button
                            size="small"
                            icon={<CopyOutlined />}
                            onClick={() => openCopyConfigModal(record)}
                        />
                    </Tooltip>
                    <Tooltip title="Скачать готовый прайс или обновить">
                        <Button
                            size="small"
                            icon={<DownloadOutlined />}
                            onClick={() => setPricelistTask({ config: record, intent: 'download' })}
                        />
                    </Tooltip>
                    <Tooltip title="Отправить прайс получателям">
                        <Button
                            type="primary"
                            size="small"
                            icon={<SendOutlined />}
                            onClick={() => setPricelistTask({ config: record, intent: 'send' })}
                        />
                    </Tooltip>
                    <Popconfirm
                        title="Удалить конфигурацию?"
                        description="Удалить конфигурацию и связанные прайс-листы? Действие необратимо"
                        onConfirm={() => handleDeleteConfig(record.id)}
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

    if (loading) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 50 }}>
                <Spin size="large" />
            </div>
        );
    }

    if (!isNew && loadError) {
        return (
            <div className="page-shell">
                <div className="page-header-actions">
                    <Button
                        icon={<ArrowLeftOutlined />}
                        onClick={() => navigate('/customers')}
                    >
                        Назад к списку
                    </Button>
                    <Button
                        type="primary"
                        onClick={() => setLoadVersion((prev) => prev + 1)}
                    >
                        Повторить загрузку
                    </Button>
                </div>

                <Card title={`Клиент #${customerId}`}>
                    <Alert
                        type="error"
                        showIcon
                        message="Не удалось открыть страницу клиента"
                        description={loadError}
                    />
                </Card>
            </div>
        );
    }

    return (
        <div className="page-shell">
            <div className="page-header-actions">
                <Button
                    icon={<ArrowLeftOutlined />}
                    onClick={() => navigate('/customers')}
                >
                    Назад к списку
                </Button>

                {!isNew && (
                    <Button icon={<SwapOutlined />} onClick={openMergeModal}>
                        Объединить дубль
                    </Button>
                )}

                {!isNew && (
                    <Popconfirm
                        title="Удалить клиента?"
                        description="Это действие необратимо"
                        onConfirm={handleDeleteCustomer}
                        okText="Да"
                        cancelText="Нет"
                    >
                        <Button danger>Удалить клиента</Button>
                    </Popconfirm>
                )}
            </div>

            <h2>
                {isNew
                    ? 'Создание клиента'
                    : `Клиент: ${customerData?.customer?.name ?? '...'}`}
            </h2>

            <Tabs
                activeKey={isNew ? 'main' : pageTab}
                onChange={handlePageTabChange}
                tabBarStyle={isNew ? { display: 'none' } : undefined}
                items={[
                    {
                        key: 'main',
                        label: 'Клиент',
                        forceRender: true,
                        children: (
                            <>
            {/* Форма клиента */}
            <Card title="Основная информация" style={{ marginBottom: 20 }}>
                <Form
                    form={customerForm}
                    layout="vertical"
                    onFinish={handleCustomerSubmit}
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
                            const failedField = String(errorFields[0].name?.[0] ?? '');
                            const requisiteFields = [
                                'legal_name', 'label_name', 'inn', 'kpp', 'company_type',
                                'vat_rate', 'legal_address', 'postal_address', 'bank_bik',
                                'bank_name', 'bank_city', 'bank_account',
                                'correspondent_account', 'registration_source',
                            ];
                            const creditFields = [
                                'credit_control_mode', 'credit_limit', 'one_c_contract_name',
                                'one_c_contract_number', 'one_c_contract_date',
                                'one_c_contract_guid', 'payment_terms_days',
                                'return_window_days',
                            ];
                            setCustomerFormTab(
                                failedField === 'dispatch_calendar' ? 'dispatch' : requisiteFields.includes(failedField)
                                    ? 'requisites'
                                    : (creditFields.includes(failedField) ? 'credit' : 'main')
                            );
                            window.setTimeout(
                                () => customerForm.scrollToField(errorFields[0].name),
                                100
                            );
                        }
                    }}
                    scrollToFirstError
                    initialValues={{
                        credit_control_mode: 'off',
                        payment_terms_days: 0,
                        credit_limit: null,
                    }}
                >
                    <Tabs
                        activeKey={customerFormTab}
                        onChange={setCustomerFormTab}
                        items={[
                            {
                                key: 'dispatch',
                                label: 'Отгрузка и логистика',
                                forceRender: true,
                                children: <>
                                    <Form.Item name="order_reply_mode" label="Ответ на заказ по почте" initialValue="standard"
                                        extra="Для своего склада нужна фактическая сборка. Если планируете перезаказ при отказе поставщика, выберите ответ после приёмки. После отправки клиенту перезаказ блокируется.">
                                        <Select style={{ maxWidth: 520 }} options={[
                                            { value: 'standard', label: 'По текущим правилам (достаточно подтверждения поставщика)' },
                                            { value: 'received', label: 'После проведения прихода и подтверждения приёмки' },
                                            { value: 'manual', label: 'Только вручную' },
                                        ]} />
                                    </Form.Item>
                                    <Form.Item name="dispatch_calendar" rules={[{ validator: validateCalendar }]}>
                                    <DispatchCalendar />
                                    </Form.Item>
                                </>,
                            },
                            {
                                key: 'main',
                                label: 'Основное',
                                forceRender: true,
                                children: (
                                    <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', columnGap: 16 }}>
                    <Form.Item
                        name="name"
                        label="Логин / название в системе"
                        rules={[
                            { required: true, whitespace: true, message: 'Введите название клиента' },
                        ]}
                    >
                        <Input placeholder="Логин или краткое название" />
                    </Form.Item>

                    <Form.Item
                        name="type_prices"
                        label="Тип цен"
                        rules={[{ required: true, message: 'Выберите тип цен' }]}
                    >
                        <Select
                            options={[
                                { value: 'Wholesale', label: 'Оптовые' },
                                { value: 'Retail', label: 'Розничные' },
                            ]}
                            placeholder="Выберите тип цен"
                        />
                    </Form.Item>

                    <Form.Item
                        name="email_contact"
                        label="Контактный Email"
                        rules={[{ type: 'email', message: 'Введите корректный email' }]}
                    >
                        <Input placeholder="contact@customer.com" />
                    </Form.Item>

                        <Form.Item name="phone" label="Телефон">
                            <Input placeholder="+7 495 000-00-00" />
                        </Form.Item>
                        <Form.Item name="additional_phone" label="Дополнительный телефон">
                            <Input placeholder="+7 999 000-00-00" />
                        </Form.Item>

                    <Form.Item
                        name="email_outgoing_price"
                        label="Email исходящих прайсов"
                        rules={[{ type: 'email', message: 'Введите корректный email' }]}
                    >
                        <Input placeholder="prices@customer.com" />
                    </Form.Item>

                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', columnGap: 16 }}>
                    <Form.Item name="description" label="Описание">
                        <Input.TextArea rows={3} placeholder="Описание клиента" />
                    </Form.Item>

                    <Form.Item name="comment" label="Комментарий">
                        <Input.TextArea rows={2} placeholder="Дополнительные комментарии" />
                    </Form.Item>
                    </div>
                                    </>
                                ),
                            },
                            {
                                key: 'requisites',
                                label: 'Реквизиты',
                                forceRender: true,
                                children: (
                                    <>
                    <Divider orientation="left">Юридические реквизиты</Divider>

                    <Form.Item name="legal_name" label="Юридическое название">
                        <Input placeholder="Полное название для документов" />
                    </Form.Item>

                    <Form.Item name="label_name" label="Название на этикетках"
                        extra="Если не указано, на этикетках печатается название клиента.">
                        <Input placeholder="Например: Мотор" maxLength={255} allowClear />
                    </Form.Item>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                        <Form.Item
                            name="inn"
                            label="ИНН"
                        >
                            <Input placeholder="7701234567" />
                        </Form.Item>

                        <Form.Item
                            name="kpp"
                            label="КПП"
                        >
                            <Input placeholder="770101001" />
                        </Form.Item>
                        <Form.Item name="company_type" label="Правовая форма">
                            <Input placeholder="ООО" />
                        </Form.Item>
                        <Form.Item name="vat_rate" label="Ставка НДС, %">
                            <InputNumber min={0} max={100} style={{ width: '100%' }} />
                        </Form.Item>
                    </div>

                    <Form.Item name="legal_address" label="Юридический адрес">
                        <Input.TextArea rows={2} placeholder="Юридический адрес клиента" />
                    </Form.Item>

                    <Form.Item name="postal_address" label="Почтовый адрес">
                        <Input.TextArea rows={2} placeholder="Почтовый адрес клиента" />
                    </Form.Item>

                    <Divider orientation="left">Банковские реквизиты</Divider>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                        <Form.Item name="bank_bik" label="БИК">
                            <Input />
                        </Form.Item>
                        <Form.Item name="bank_name" label="Банк">
                            <Input />
                        </Form.Item>
                        <Form.Item name="bank_city" label="Город банка">
                            <Input />
                        </Form.Item>
                        <Form.Item name="bank_account" label="Расчётный счёт">
                            <Input />
                        </Form.Item>
                        <Form.Item name="correspondent_account" label="Корреспондентский счёт">
                            <Input />
                        </Form.Item>
                        <Form.Item name="registration_source" label="Источник клиента">
                            <Input placeholder="dragonzap.ru или zap.ru" />
                        </Form.Item>
                    </div>

                    {(customerData?.customer?.external_references || []).some(
                        (reference) => reference.source_system === 'PARTS_SOFT'
                    ) && (
                        <>
                            <Divider orientation="left">Классификация по Parts-Soft</Divider>
                            {(() => {
                                const reference = customerData.customer.external_references.find(
                                    (item) => item.source_system === 'PARTS_SOFT'
                                );
                                const classification = reference?.external_classification || {};
                                const labels = {
                                    ur_type: 'Тип контрагента',
                                    discount_type_id: 'Группа скидок',
                                    region_id: 'Регион',
                                    user_id: 'Менеджер',
                                    send_sms: 'SMS разрешены',
                                    send_email: 'Email разрешён',
                                };
                                return (
                                    <Descriptions
                                        bordered
                                        size="small"
                                        column={{ xs: 1, sm: 2, md: 3 }}
                                        items={Object.entries(labels).map(([key, label]) => ({
                                            key,
                                            label,
                                            children: classification[key] === undefined
                                                ? '—'
                                                : String(classification[key]),
                                        }))}
                                    />
                                );
                            })()}
                        </>
                    )}

                                    </>
                                ),
                            },
                            {
                                key: 'credit',
                                label: 'Кредит и договор',
                                forceRender: true,
                                children: (
                                    <>
                    <Divider orientation="left">Кредитная политика</Divider>

                    <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 12 }}
                        message="По умолчанию контроль выключен"
                        description="Если включить предупреждение или блокировку, система будет учитывать лимит суммы отсрочки и/или просрочку по дням отсрочки платежа."
                    />

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                        <Form.Item
                            name="credit_control_mode"
                            label="Режим контроля"
                            tooltip="Выключено — без проверок. Предупреждать — операция проходит, но сотрудник видит долг. Блокировать — операция останавливается."
                        >
                            <Select
                                options={[
                                    { value: 'off', label: 'Выключено' },
                                    { value: 'warn', label: 'Предупреждать' },
                                    { value: 'block', label: 'Блокировать' },
                                ]}
                            />
                        </Form.Item>

                        <Form.Item
                            name="credit_limit"
                            label="Лимит суммы отсрочки, ₽"
                            tooltip="Если пусто или 0 — лимит суммы не применяется."
                        >
                            <InputNumber min={0} step={1000} style={{ width: '100%' }} />
                        </Form.Item>

                        <Form.Item
                            name="one_c_contract_name"
                            label="Договор в 1С"
                            tooltip="Основной договор клиента для реализаций в УНФ. Без него расчёты в УНФ лягут «без договора»."
                        >
                            <Input maxLength={255} placeholder="Основной договор" />
                        </Form.Item>

                        <Form.Item name="one_c_contract_number" label="Номер договора">
                            <Input maxLength={100} />
                        </Form.Item>

                        <Form.Item name="one_c_contract_date" label="Дата договора">
                            <Input type="date" />
                        </Form.Item>

                        <Form.Item
                            name="one_c_contract_guid"
                            label="Идентификатор договора в 1С (UUID)"
                            tooltip="Если договор уже есть в УНФ — обмен свяжет реализацию с ним. Пусто — договор будет создан обменом."
                            rules={[{
                                pattern: /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
                                message: 'Введите UUID договора 1С',
                            }]}
                        >
                            <Input placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" maxLength={36} />
                        </Form.Item>

                        {customerId ? (
                            <div style={{ marginBottom: 16, gridColumn: '1 / -1' }}>
                                <Typography.Text strong>Договоры с покупателем</Typography.Text>
                                <ClientContractsSection
                                    clientId={customerId}
                                    role="customer"
                                    onMainLoaded={syncMainContractToForm}
                                />
                            </div>
                        ) : null}

                        <Form.Item
                            name="payment_terms_days"
                            label="Отсрочка платежа, дней"
                            tooltip="Если 0 — контроль просрочки по дням не применяется."
                        >
                            <InputNumber min={0} step={1} style={{ width: '100%' }} />
                        </Form.Item>

                        {sellerCompanies.length > 0 && (
                            <Form.Item
                                name="company_profile_id"
                                label="Продаём от фирмы"
                                tooltip="Реализации, печатные формы и документы в 1С пойдут от этой фирмы."
                            >
                                <Select
                                    allowClear
                                    placeholder="Основная организация"
                                    options={sellerCompanies.map((c) => ({ value: c.id, label: c.name }))}
                                />
                            </Form.Item>
                        )}

                        <Form.Item
                            name="return_window_days"
                            label="Срок приёма возврата, дней"
                            tooltip="Рекламации: сколько дней от даты отгрузки принимаем возврат. Пусто — берётся значение по умолчанию."
                        >
                            <InputNumber min={0} step={1} style={{ width: '100%' }} placeholder="напр. 14" />
                        </Form.Item>
                    </div>

                                    </>
                                ),
                            },
                        ]}
                    />

                    <Form.Item
                        style={{ position: 'sticky', bottom: 0, zIndex: 5, background: 'var(--ant-color-bg-container, #fff)', padding: '12px 0', margin: 0, borderTop: '1px solid #f0f0f0' }}
                    >
                        <Button
                            type="primary"
                            htmlType="submit"
                            loading={saving}
                            icon={<SaveOutlined />}
                        >
                            {isNew ? 'Создать клиента' : 'Сохранить изменения'}
                        </Button>
                    </Form.Item>
                </Form>
            </Card>

                            </>
                        ),
                    },
                    ...(!isNew && customerData ? [
                        {
                            key: 'prices',
                            label: `Прайс-листы (${(customerData.pricelist_configs || []).length})`,
                            children: (
                                <>
            {/* Конфигурации прайс-листов */}
            {!isNew && customerData && (
                <Card
                    title="Конфигурации прайс-листов"
                    extra={
                        <Space wrap>
                            {user?.role === 'admin' && (
                                <Button
                                    onClick={() => navigate('/admin/customer-pricelists')}
                                >
                                    Управление прайсами
                                </Button>
                            )}
                            <Button
                                type="primary"
                                icon={<PlusOutlined />}
                                onClick={() => openConfigModal()}
                            >
                                Добавить конфигурацию
                            </Button>
                        </Space>
                    }
                >
                    <Table
                        className="compact-table"
                        rowKey="id"
                        columns={configColumns}
                        dataSource={customerData.pricelist_configs || []}
                        pagination={false}
                        size="middle"
                        locale={{ emptyText: 'Конфигурации не настроены' }}
                    />
                </Card>
            )}

                                </>
                            ),
                        },
                        {
                            key: 'links',
                            label: 'Почты и связи',
                            children: (
                                <>
            {!isNew && (
                <Card
                    title="Почты для рекламаций"
                    style={{ marginBottom: 20 }}
                >
                    <Space direction="vertical" style={{ width: '100%' }}>
                        <span style={{ color: '#6b7280' }}>
                            Адреса, с которых этот клиент присылает
                            рекламации. По ним система определяет клиента во
                            входящих письмах. Можно указать несколько.
                        </span>
                        <Space wrap>
                            {reclamationEmails.length ? (
                                reclamationEmails.map((item) => (
                                    <Tag
                                        key={item.id}
                                        closable
                                        onClose={(e) => {
                                            e.preventDefault();
                                            handleDeleteReclamationEmail(
                                                item.id
                                            );
                                        }}
                                    >
                                        {item.email}
                                    </Tag>
                                ))
                            ) : (
                                <span style={{ color: '#9ca3af' }}>
                                    Адреса не заданы
                                </span>
                            )}
                        </Space>
                        <Space.Compact style={{ width: '100%', maxWidth: 460 }}>
                            <Input
                                placeholder="reclamation@client.ru"
                                value={newReclamationEmail}
                                onChange={(e) =>
                                    setNewReclamationEmail(e.target.value)
                                }
                                onPressEnter={handleAddReclamationEmail}
                            />
                            <Button
                                type="primary"
                                loading={reclamationEmailSaving}
                                onClick={handleAddReclamationEmail}
                            >
                                Добавить
                            </Button>
                        </Space.Compact>
                    </Space>
                </Card>
            )}

            {!isNew && customerData?.customer && user?.role === 'admin' && (
                <Card title="Диадок" style={{ marginBottom: 20 }}>
                    <DiadocBindingCard
                        title="Диадок клиента"
                        targetType="customer"
                        targetId={customerId}
                        entityName={customerData.customer?.name || 'Клиент'}
                        bindings={customerData.customer?.external_references || []}
                        onBound={async () => {
                            setLoadVersion((prev) => prev + 1);
                        }}
                    />
                </Card>
            )}

                                </>
                            ),
                        },
                    ] : []),
                ]}
            />

            {/* Конфигурации заказов теперь редактируются внутри конфигурации прайса */}

            {pricelistTask && (
                <CustomerPricelistProgressModal
                    key={`${customerId}-${pricelistTask.config.id}`}
                    customerId={customerId}
                    config={pricelistTask.config}
                    intent={pricelistTask.intent}
                    onClose={() => setPricelistTask(null)}
                />
            )}
            <Modal
                title="Объединить дубль клиента"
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
                    message="Проверьте, что это действительно один клиент"
                    description="Заказы, прайсы, платежи, документы и почты для рекламаций перенесутся с дубля в текущую карточку. Пустые поля текущей карточки заполнятся данными дубля, заполненные останутся как есть. Дубль после объединения удаляется, и вернуть его нельзя."
                />
                <Form
                    form={mergeForm}
                    layout="vertical"
                    onFinish={handleMergeSubmit}
                    scrollToFirstError
                >
                    <Form.Item
                        name="source_customer_id"
                        label="Какого клиента объединяем в текущего"
                        rules={[{ required: true, message: 'Выберите дубль клиента' }]}
                    >
                        <Select
                            showSearch
                            loading={mergeCandidatesLoading}
                            placeholder="Выберите дубль клиента"
                            optionFilterProp="label"
                            options={mergeCandidates.map((item) => ({
                                value: item.id,
                                label: `${item.name} · ID ${item.id}${item.inn ? ` · ИНН ${item.inn}` : ''}`,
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
                title={copyingConfig
                    ? `Копирование «${copyingConfig.name}»`
                    : 'Копирование конфигурации'}
                open={copyConfigModalVisible}
                onCancel={closeCopyConfigModal}
                footer={null}
                width={620}
                destroyOnClose
            >
                <Alert
                    showIcon
                    type="info"
                    style={{ marginBottom: 16 }}
                    message="Будет создана независимая полная копия"
                    description={(
                        <span>
                            Копируются наценки, формат файла, расписание, получатели,
                            все фильтры, подключённые прайсы поставщиков с их настройками
                            и правила публикации позиций. История отправок и ранее
                            сформированные файлы не копируются.
                        </span>
                    )}
                />
                <Form
                    form={copyConfigForm}
                    layout="vertical"
                    onFinish={handleCopyConfig}
                    initialValues={{ is_active: false }}
                >
                    <Form.Item
                        name="target_customer_id"
                        label="Клиент для новой конфигурации"
                        rules={[{ required: true, message: 'Выберите клиента' }]}
                    >
                        <Select
                            showSearch
                            loading={copyCustomersLoading}
                            optionFilterProp="label"
                            placeholder="Найдите клиента по имени или ИНН"
                            options={copyCustomerOptions.map((item) => ({
                                value: item.id,
                                label: `${item.name} · ID ${item.id}${
                                    item.inn ? ` · ИНН ${item.inn}` : ''
                                }${Number(item.id) === customerId ? ' · текущий' : ''}`,
                            }))}
                        />
                    </Form.Item>

                    <Form.Item
                        name="name"
                        label="Название новой конфигурации"
                        rules={[
                            { required: true, message: 'Введите название конфигурации' },
                            {
                                validator: (_, value) => value?.trim()
                                    ? Promise.resolve()
                                    : Promise.reject(new Error('Название не может быть пустым')),
                            },
                        ]}
                    >
                        <Input
                            maxLength={255}
                            showCount
                            placeholder="Например: Основной прайс — копия"
                        />
                    </Form.Item>

                    <Form.Item
                        name="is_active"
                        label="Активировать копию сразу"
                        valuePropName="checked"
                        extra="По умолчанию копия выключена, чтобы не запустить двойную рассылку до проверки."
                    >
                        <Switch />
                    </Form.Item>

                    <Space>
                        <Button
                            type="primary"
                            htmlType="submit"
                            icon={<CopyOutlined />}
                            loading={copyConfigSaving}
                        >
                            Создать копию
                        </Button>
                        <Button onClick={closeCopyConfigModal}>
                            Отмена
                        </Button>
                    </Space>
                </Form>
            </Modal>

            {/* Модалка конфигурации */}
            <Modal
                title={editingConfig ? 'Редактирование конфигурации' : 'Создание конфигурации'}
                open={configModalVisible}
                onCancel={() => {
                    setConfigModalVisible(false);
                    setEditingConfig(null);
                    configForm.resetFields();
                    setSelectedPriceConfigId(null);
                    setOrderConfig(null);
                    applyOrderConfigToForm(null);
                }}
                footer={null}
                width={700}
                destroyOnClose
            >
                <Form
                    form={configForm}
                    layout="vertical"
                    onFinish={handleConfigSubmit}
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
                            configForm.scrollToField(errorFields[0].name);
                        }
                    }}
                    scrollToFirstError
                    initialValues={{
                        general_markup: 1.0,
                        own_price_list_markup: 1.0,
                        third_party_markup: 1.0,
                        export_file_format: 'xlsx',
                        collapse_duplicates_by_min_price: true,
                        schedule_days: [],
                        schedule_times: [],
                        max_source_age_business_days: 1,
                        block_stale_sources: true,
                        emails: [],
                        is_active: true,
                    }}
                >
                    <Form.Item
                        name="name"
                        label="Название конфигурации"
                        rules={[{ required: true, message: 'Введите название' }]}
                    >
                        <Input placeholder="Например: ZZAP" />
                    </Form.Item>

                    <ConfigSection title="Наценки (коэффициенты)">

                    <div className="responsive-form-grid-3">
                        <Form.Item
                            name="general_markup"
                            label="Общая наценка"
                            tooltip="1.0 = без наценки; 1.2 или 20 = +20%. Значения 2–5 считаются множителем: 3 означает ×3."
                        >
                            <InputNumber
                                min={0}
                                step={0.1}
                                style={{ width: '100%' }}
                                placeholder="1.0"
                            />
                        </Form.Item>

                        <Form.Item
                            name="own_price_list_markup"
                            label="Наценка на свой прайс"
                            tooltip="1.2 = +20%; 20 = +20%. Значения 2–5 считаются множителем: 3 означает ×3."
                        >
                            <InputNumber
                                min={0}
                                step={0.1}
                                style={{ width: '100%' }}
                                placeholder="1.0"
                            />
                        </Form.Item>

                        <Form.Item
                            name="third_party_markup"
                            label="Наценка на сторонние"
                            tooltip="1.2 = +20%; 20 = +20%. Значения 2–5 считаются множителем: 3 означает ×3."
                        >
                            <InputNumber
                                min={0}
                                step={0.1}
                                style={{ width: '100%' }}
                                placeholder="1.0"
                            />
                        </Form.Item>
                    </div>

                    </ConfigSection>

                    <ConfigSection title="Фильтры прайс-листа" forceRender>

                    <Alert
                        showIcon
                        type="info"
                        message="Добавленные правила нужно сохранить"
                        description="После настройки нажмите «Сохранить и применить фильтры». Кнопка сохраняет всю конфигурацию прайс-листа вместе с фильтрами."
                        style={{ marginBottom: 16 }}
                    />

                    <Card
                        size="small"
                        style={{
                            marginBottom: 16,
                            backgroundColor: '#f9fafb',
                            borderColor: '#e8e8e8',
                        }}
                        title="Общие настройки (на все прайсы)"
                    >
                        {renderFilterFields(['default_filters'])}
                    </Card>

                    <Card
                        size="small"
                        style={{
                            marginBottom: 16,
                            backgroundColor: '#f7fbff',
                            borderColor: '#e3eefc',
                        }}
                        title="Настройки для нашего прайс-листа"
                    >
                        {renderFilterFields(['own_filters'])}
                    </Card>

                    <Card
                        size="small"
                        style={{
                            marginBottom: 16,
                            backgroundColor: '#f8fbf7',
                            borderColor: '#e4f1e1',
                        }}
                        title="Настройки для остальных прайсов"
                    >
                        {renderFilterFields(['other_filters'])}
                    </Card>

                    <Card
                        size="small"
                        style={{
                            marginBottom: 16,
                            backgroundColor: '#fffaf5',
                            borderColor: '#f2e6db',
                        }}
                        title="Индивидуальные настройки прайсов поставщиков"
                    >
                        {supplierFilterProviders.length === 0 && (
                            <Text type="secondary">
                                Добавьте источники в конфигурации, чтобы появились доступные поставщики.
                            </Text>
                        )}
                        <Form.List name="supplier_filters">
                            {(fields, { add, remove }) => (
                                <>
                                    {fields.map((field) => (
                                        <Card
                                            key={field.key}
                                            size="small"
                                            style={{ marginBottom: 16 }}
                                            title={`Поставщик #${field.name + 1}`}
                                            extra={(
                                                <Button danger onClick={() => remove(field.name)}>
                                                    Удалить
                                                </Button>
                                            )}
                                        >
                                            <Form.Item
                                                name={[field.name, 'provider_id']}
                                                label="Поставщик"
                                                rules={[{ required: true, message: 'Выберите поставщика' }]}
                                            >
                                                <Select
                                                    showSearch
                                                    optionFilterProp="label"
                                                    options={supplierFilterProviders.map((provider) => ({
                                                        value: provider.id,
                                                        label: provider.name,
                                                    }))}
                                                />
                                            </Form.Item>
                                            {renderFilterFields(
                                                [field.name],
                                                {
                                                    absolutePrefix: [
                                                        'supplier_filters',
                                                        field.name,
                                                    ],
                                                }
                                            )}
                                        </Card>
                                    ))}
                                    <Button type="dashed" onClick={() => add()}>
                                        Добавить поставщика
                                    </Button>
                                </>
                            )}
                        </Form.List>
                    </Card>

                    <Button
                        type="primary"
                        htmlType="submit"
                        icon={<SaveOutlined />}
                        loading={configSaving}
                    >
                        Сохранить и применить фильтры
                    </Button>

                    </ConfigSection>

                    <ConfigSection title="Расписание отправки">

                    <Form.Item
                        name="schedule_days"
                        label="Дни недели"
                    >
                        <Select
                            mode="multiple"
                            options={dayOptions}
                            placeholder="Выберите дни"
                        />
                    </Form.Item>

                    <Form.Item
                        name="schedule_times"
                        label="Время (HH:MM)"
                        tooltip="Можно указать несколько времени, например 09:00, 18:00"
                    >
                        <Select
                            mode="multiple"
                            options={timeOptions}
                            showSearch
                            optionFilterProp="label"
                            allowClear
                            placeholder="09:00"
                        />
                    </Form.Item>

                    <div className="responsive-form-grid-3">
                        <Form.Item
                            name="max_source_age_business_days"
                            label="Допустимый возраст источников"
                            extra="В рабочих днях. Значение 1 разрешает сегодняшний и вчерашний прайс."
                            rules={[{ required: true, message: 'Укажите допустимый возраст' }]}
                        >
                            <InputNumber min={0} max={30} style={{ width: '100%' }} />
                        </Form.Item>

                        <Form.Item
                            name="block_stale_sources"
                            label="Исключать устаревшие источники"
                            valuePropName="checked"
                            extra="Устаревший источник не попадёт в файл, но остальные актуальные прайсы продолжат рассылаться."
                        >
                            <Switch />
                        </Form.Item>
                    </div>

                    <Form.Item name="emex_price_list_code" label="Прайс через API Emex"
                        extra={editingConfig
                            ? `Четыре буквы из Emex. Токен сервера: EMEX_API_TOKEN_${editingConfig.id}. При заполнении код заменяет почтовый канал.`
                            : 'Четыре латинские буквы. Сохраните конфигурацию, чтобы узнать имя переменной токена.'}
                        normalize={value => value?.trim().toUpperCase() || null}
                        rules={[{ pattern: /^[A-Z]{4}$/, message: 'Введите четыре латинские буквы' }]}>
                        <Input maxLength={4} placeholder="ABCD" />
                    </Form.Item>
                    <Form.Item name="emex_auto_publish" label="Публиковать прайс Emex по расписанию"
                        valuePropName="checked" extra="Включите после проверки первого прайса. Полная загрузка заменяет ассортимент в Emex.">
                        <Switch />
                    </Form.Item>
                    <Form.Item name="emex_import_orders" label="Загружать заказы Emex каждые 10 минут"
                        valuePropName="checked"
                        extra="Сверяем письма с заказами из API. Письма без совпадения сохраняются для проверки.">
                        <Switch />
                    </Form.Item>
                    {user?.role === 'admin' && (
                        <Form.Item name="emex_sticker_printer_id" label="Принтер стикеров Emex"
                            normalize={value => value ?? null}
                            extra="После проведения реализации отправляет PDF Emex на ленту. Очистите поле, чтобы отключить автопечать.">
                            <Select allowClear placeholder="Выберите принтер, зарегистрированный на Windows"
                                options={emexPrinters.filter(printer => printer.active).map(printer => ({
                                    value: printer.id,
                                    label: `${printer.display_name} · ${printer.machine_id}${printer.online ? '' : ' · офлайн'}`,
                                }))} />
                        </Form.Item>
                    )}
                    <Form.Item
                        name="emails"
                        label="Email для отправки"
                    >
                        <Select
                            mode="tags"
                            placeholder="prices@customer.com"
                        />
                    </Form.Item>

                    <Form.Item
                        name="outgoing_email_account_ids"
                        label="Почта отправителя прайсов"
                        extra="Один и тот же прайс будет отправлен с каждого выбранного ящика. Если список пуст, используется ящик по умолчанию."
                    >
                        <Select
                            mode="multiple"
                            allowClear
                            maxTagCount="responsive"
                            placeholder="Выберите один или несколько ящиков"
                            options={priceOutAccounts.map((account) => ({
                                value: account.id,
                                label: `${account.name} (${account.email})`,
                            }))}
                            showSearch
                            optionFilterProp="label"
                        />
                    </Form.Item>

                    </ConfigSection>

                    <ConfigSection title="Файл прайса">

                    <div className="responsive-form-grid-3">
                        <Form.Item
                            name="export_file_name"
                            label="Имя файла"
                            extra="Без расширения. Например: motor_price"
                        >
                            <Input placeholder="zzap_kross" />
                        </Form.Item>
                        <Form.Item
                            name="export_file_format"
                            label="Формат файла"
                        >
                            <Select
                                options={[
                                    { value: 'xlsx', label: 'Excel (.xlsx)' },
                                    { value: 'csv', label: 'CSV (.csv)' },
                                ]}
                            />
                        </Form.Item>
                        <Form.Item
                            name="export_file_extension"
                            label="Расширение"
                            extra="Можно переопределить отдельно от формата. Например: xls или txt"
                        >
                            <Input placeholder="По умолчанию по формату" />
                        </Form.Item>
                    </div>

                    <Form.Item
                        name="collapse_duplicates_by_min_price"
                        label="Минимальная цена среди сторонних предложений"
                        valuePropName="checked"
                        extra={
                            "Если для одного бренда и артикула есть "
                            + "несколько строк, останется строка с "
                            + "минимальной ценой."
                        }
                    >
                        <Switch />
                    </Form.Item>

                    <Form.Item
                        name="is_active"
                        label="Активна"
                        valuePropName="checked"
                    >
                        <Switch />
                    </Form.Item>

                    </ConfigSection>

                    <Form.Item>
                        <Space wrap>
                            <Button
                                type="primary"
                                htmlType="submit"
                                icon={<SaveOutlined />}
                                loading={configSaving}
                            >
                                {editingConfig ? 'Обновить' : 'Создать'}
                            </Button>
                            <Button
                                onClick={() => {
                                    setConfigModalVisible(false);
                                    setEditingConfig(null);
                                    configForm.resetFields();
                                    setSelectedPriceConfigId(null);
                                    setOrderConfig(null);
                                    applyOrderConfigToForm(null);
                                }}
                            >
                                Отмена
                            </Button>
                        </Space>
                    </Form.Item>
                </Form>
                <ConfigSection title="Обработка заказов">
                    {editingConfig ? (
                    <Form
                        form={orderConfigForm}
                        layout="vertical"
                        onFinish={handleOrderConfigSubmit}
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
                                orderConfigForm.scrollToField(errorFields[0].name);
                            }
                        }}
                        scrollToFirstError
                        initialValues={{
                            order_start_row: 1,
                            ship_mode: 'REPLACE_QTY',
                            price_tolerance_pct: 2,
                            price_warning_pct: 5,
                            forward_customer_order_enabled: false,
                            is_active: true,
                        }}
                    >
                        <Space direction="vertical" style={{ width: '100%' }} size="large">
                            <div>
                                <Text strong>Поиск писем</Text>
                                <div className="responsive-form-grid-2" style={{ marginTop: 12 }}>
                                    <Form.Item name="order_emails" label="Почты для заказов (через запятую)">
                                        <Input placeholder="order1@example.com, order2@example.com" />
                                    </Form.Item>
                                    <Form.Item name="order_reply_emails" label="Почты для ответов (через запятую)">
                                        <Input placeholder="reply1@example.com, reply2@example.com" />
                                    </Form.Item>
                                </div>
                                <div className="responsive-form-grid-2">
                                    <Form.Item
                                        label="Почтовый ящик для заказов"
                                        extra="Если не выбрано — ищем письма во всех активных ящиках с назначением «orders_in»."
                                    >
                                        <Space direction="vertical" style={{ width: '100%' }}>
                                            <Form.Item name="email_account_id" noStyle>
                                                <Select
                                                    allowClear
                                                    loading={orderInboxLoading}
                                                    placeholder="Любая входящая почта"
                                                    options={orderInboxAccounts.map((account) => {
                                                        const name = account.name || account.email;
                                                        const label = name === account.email
                                                            ? account.email
                                                            : `${name} • ${account.email}`;
                                                        return {
                                                            value: account.id,
                                                            label,
                                                        };
                                                    })}
                                                />
                                            </Form.Item>
                                            <Button
                                                onClick={handleOrderInboxTest}
                                                loading={orderInboxTestLoading}
                                            >
                                                Проверить доступ IMAP
                                            </Button>
                                        </Space>
                                    </Form.Item>
                                    <Form.Item name="order_subject_pattern" label="Шаблон темы письма">
                                        <Input />
                                    </Form.Item>
                                </div>
                                <div className="responsive-form-grid-2">
                                    <Form.Item name="order_filename_pattern" label="Шаблон имени файла">
                                        <Input />
                                    </Form.Item>
                                    <Form.Item
                                        name="order_number_source"
                                        label="Источник номера"
                                    >
                                        <Select
                                            allowClear
                                            placeholder="Выберите источник"
                                            options={[
                                                { value: 'subject', label: 'Тема письма' },
                                                { value: 'body', label: 'Тело письма' },
                                                { value: 'filename', label: 'Имя файла' },
                                            ]}
                                        />
                                    </Form.Item>
                                </div>
                            </div>

                            <div>
                                <Text strong>Номер и дата заказа</Text>
                                <div
                                    className="responsive-form-grid-compact"
                                    style={{ marginTop: 12 }}
                                >
                                    <Form.Item
                                        name="order_number_column"
                                        label="Кол. номера"
                                        tooltip="Колонка номера заказа (с 1)"
                                    >
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item
                                        name="order_number_row"
                                        label="Стр. номера"
                                        tooltip="Строка номера заказа (с 1)"
                                        extra="Пусто — искать по всем строкам."
                                    >
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item
                                        name="order_date_column"
                                        label="Кол. даты"
                                        tooltip="Колонка даты заказа (с 1)"
                                    >
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item
                                        name="order_date_row"
                                        label="Стр. даты"
                                        tooltip="Строка даты заказа (с 1)"
                                        extra="Пусто — искать по всем строкам."
                                    >
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item
                                        name="order_start_row"
                                        label="Стр. начала"
                                        tooltip="Первая строка с позициями в файле (с 1)"
                                    >
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                </div>
                                <Collapse
                                    style={{ marginTop: 12, background: '#fafafa' }}
                                    items={[
                                        {
                                            key: 'order-config-advanced',
                                            label: 'Дополнительно: regex, префикс и суффикс',
                                            children: (
                                                <Space
                                                    direction="vertical"
                                                    style={{ width: '100%' }}
                                                    size="middle"
                                                >
                                                    <div className="responsive-form-grid-2">
                                                        <Form.Item
                                                            name="order_number_prefix"
                                                            label="Префикс номера"
                                                        >
                                                            <Input />
                                                        </Form.Item>
                                                        <Form.Item
                                                            name="order_number_suffix"
                                                            label="Суффикс номера"
                                                        >
                                                            <Input />
                                                        </Form.Item>
                                                    </div>
                                                    <div className="responsive-form-grid-3">
                                                        <Form.Item
                                                            name="order_number_regex_subject"
                                                            label="Regex номера (тема)"
                                                        >
                                                            <Input />
                                                        </Form.Item>
                                                        <Form.Item
                                                            name="order_number_regex_body"
                                                            label="Regex номера (тело письма)"
                                                        >
                                                            <Input />
                                                        </Form.Item>
                                                        <Form.Item
                                                            name="order_number_regex_filename"
                                                            label="Regex номера (имя файла)"
                                                        >
                                                            <Input />
                                                        </Form.Item>
                                                    </div>
                                                </Space>
                                            ),
                                        },
                                    ]}
                                />
                            </div>

                            <div>
                                <Text strong>Колонки файла</Text>
                                <div
                                    className="responsive-form-grid-compact"
                                    style={{ marginTop: 12 }}
                                >
                                    <Form.Item name="oem_col" label="OEM" rules={[{ required: true }]}>
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item name="brand_col" label="Бренд" rules={[{ required: true }]}>
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item name="name_col" label="Наим.">
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item name="qty_col" label="Кол-во" rules={[{ required: true }]}>
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item name="price_col" label="Цена">
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item name="ship_qty_col" label="Отгр.">
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item
                                        name="ship_price_col"
                                        label="Цена отгр."
                                        tooltip="Необязательная колонка для цены отгрузки. Если заполнена, при отгрузке сюда записывается цена из заказа."
                                    >
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item name="reject_qty_col" label="Отказ">
                                        <InputNumber min={1} style={{ width: '100%' }} />
                                    </Form.Item>
                                </div>
                                <div className="responsive-form-grid-2">
                                    <Form.Item name="ship_mode" label="Режим количества">
                                        <Select
                                            options={[
                                                { label: 'Заменить количество', value: 'REPLACE_QTY' },
                                                { label: 'Записать отгрузку', value: 'WRITE_SHIP_QTY' },
                                                { label: 'Записать отказ', value: 'WRITE_REJECT_QTY' },
                                            ]}
                                        />
                                    </Form.Item>
                                </div>
                            </div>

                            <div>
                                <Text strong>Прайс-эталон для обработки заказа</Text>
                                <Alert
                                    style={{ marginTop: 12, marginBottom: 12 }}
                                    type="info"
                                    showIcon
                                    message="Для нескольких юрлиц можно использовать один опубликованный прайс"
                                    description="Заказ и документы останутся у текущего клиента. Фильтры, наценки, состав позиций и допустимая цена будут взяты из последнего опубликованного прайса выбранного клиента."
                                />
                                <Form.Item
                                    name="use_reference_pricelist"
                                    label="Использовать прайс другого клиента"
                                    valuePropName="checked"
                                >
                                    <Switch />
                                </Form.Item>
                                {useReferencePricelist ? (
                                    <div className="responsive-form-grid-2">
                                        <Form.Item
                                            name="reference_pricelist_customer_id"
                                            label="Клиент — владелец прайса"
                                            rules={[{
                                                required: true,
                                                message: 'Выберите клиента — владельца прайса',
                                            }]}
                                        >
                                            <Select
                                                showSearch
                                                optionFilterProp="label"
                                                loading={referencePriceCustomersLoading}
                                                placeholder="Например, Мотор"
                                                onDropdownVisibleChange={(open) => {
                                                    if (open) loadReferencePriceCustomers();
                                                }}
                                                onChange={() => {
                                                    orderConfigForm.setFieldValue(
                                                        'reference_pricelist_config_id',
                                                        null
                                                    );
                                                }}
                                                options={referencePriceCustomers.map((customer) => ({
                                                    value: customer.id,
                                                    label: customer.inn
                                                        ? `${customer.name} • ИНН ${customer.inn}`
                                                        : customer.name,
                                                }))}
                                            />
                                        </Form.Item>
                                        <Form.Item
                                            name="reference_pricelist_config_id"
                                            label="Опубликованный прайс-эталон"
                                            rules={[{
                                                required: true,
                                                message: 'Выберите конфигурацию прайса',
                                            }]}
                                        >
                                            <Select
                                                showSearch
                                                optionFilterProp="label"
                                                loading={referencePriceConfigsLoading}
                                                disabled={!referencePricelistCustomerId}
                                                placeholder="Выберите конфигурацию"
                                                options={referencePriceConfigs.map((config) => ({
                                                    value: config.id,
                                                    label: config.name,
                                                }))}
                                            />
                                        </Form.Item>
                                    </div>
                                ) : null}
                            </div>

                            <div>
                                <Text strong>Проверка цены</Text>
                                <div
                                    className="responsive-form-grid-compact"
                                    style={{ marginTop: 12 }}
                                >
                                    <Form.Item
                                        name="price_tolerance_pct"
                                        label="Допуск (%)"
                                        tooltip="Допустимое отклонение цены"
                                    >
                                        <InputNumber min={0} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item
                                        name="price_warning_pct"
                                        label="Предупр. (%)"
                                        tooltip="Порог предупреждения по цене"
                                    >
                                        <InputNumber min={0} style={{ width: '100%' }} />
                                    </Form.Item>
                                    <Form.Item name="is_active" label="Активно" valuePropName="checked">
                                        <Switch />
                                    </Form.Item>
                                </div>
                            </div>

                            <div>
                                <Text strong>Переотправка заказа клиента</Text>
                                <Alert
                                    style={{ marginTop: 12, marginBottom: 12 }}
                                    type="info"
                                    showIcon
                                    message="Работает только для импортированных заказов клиента"
                                    description="После обработки заказа система отправит отдельное письмо с Excel-файлом .xls на указанный адрес. По умолчанию опция выключена."
                                />
                                <div className="responsive-form-grid-2">
                                    <Form.Item
                                        name="forward_customer_order_enabled"
                                        label="Включить переотправку"
                                        valuePropName="checked"
                                    >
                                        <Switch />
                                    </Form.Item>
                                    <Form.Item
                                        noStyle
                                        shouldUpdate={(prev, current) => (
                                            prev.forward_customer_order_enabled
                                            !== current.forward_customer_order_enabled
                                        )}
                                    >
                                        {({ getFieldValue }) => (
                                            <Form.Item
                                                name="forward_customer_order_email"
                                                label="Куда отправлять заказ"
                                                rules={[
                                                    {
                                                        required: Boolean(
                                                            getFieldValue('forward_customer_order_enabled')
                                                        ),
                                                        message: 'Укажите email получателя',
                                                    },
                                                    {
                                                        type: 'email',
                                                        message: 'Введите корректный email',
                                                    },
                                                ]}
                                            >
                                                <Input placeholder="supplier@example.com" />
                                            </Form.Item>
                                        )}
                                    </Form.Item>
                                    <Form.Item
                                        name="forward_customer_order_email_account_id"
                                        label="Почта отправителя"
                                        extra="Если не выбрано, используется первый активный ящик с назначением orders_out."
                                    >
                                        <Select
                                            allowClear
                                            placeholder="По умолчанию"
                                            options={priceOutAccounts.map((account) => ({
                                                value: account.id,
                                                label: `${account.name || account.email} (${account.email})`,
                                            }))}
                                            showSearch
                                            optionFilterProp="label"
                                        />
                                    </Form.Item>
                                </div>
                                <Space wrap>
                                    <Button
                                        icon={<SendOutlined />}
                                        onClick={handleForwardLatestOrder}
                                        loading={orderForwardLatestLoading}
                                        disabled={!orderConfig}
                                    >
                                        Переотправить последний заказ
                                    </Button>
                                    <Text type="secondary">
                                        Используются сохранённые настройки выше.
                                    </Text>
                                </Space>
                            </div>
                        </Space>
                        <Divider />
                        <Space wrap>
                            <Button type="primary" htmlType="submit" loading={orderConfigLoading}>
                                Сохранить обработку заказов
                            </Button>
                            <Button
                                onClick={handleProcessOrderConfigNow}
                                loading={orderProcessNowLoading}
                                disabled={!orderConfig}
                            >
                                Проверить почту сейчас
                            </Button>
                            <Button
                                onClick={handleRetryOrderErrors}
                                loading={orderRetryErrorsLoading}
                                disabled={!orderConfig}
                            >
                                Перепроверить ошибки
                            </Button>
                            {orderConfig && (
                                <Button
                                    danger
                                    onClick={async () => {
                                        try {
                                            await deleteCustomerOrderConfig(orderConfig.id);
                                            message.success('Конфигурация удалена');
                                            await refreshOrderConfigs(selectedPriceConfigId);
                                        } catch {
                                            message.error('Не удалось удалить конфигурацию');
                                        }
                                    }}
                                >
                                    Удалить обработку
                                </Button>
                            )}
                        </Space>
                    </Form>
                ) : (
                    <Text type="secondary">
                        Сначала сохраните конфигурацию прайса, затем настройте обработку заказов.
                    </Text>
                    )}
                </ConfigSection>
            </Modal>

            {/* Модалка источников */}
            <Modal
                title={activeConfig ? `Источники: ${activeConfig.name}` : 'Источники'}
                open={sourcesModalVisible}
                onCancel={closeSourcesModal}
                footer={null}
                width={900}
                destroyOnClose
            >
                <Spin spinning={sourcesLoading}>
                    <Table
                        className="compact-table"
                        rowKey="id"
                        dataSource={sources}
                        pagination={false}
                        size="small"
                        columns={[
                            {
                                title: 'Поставщик',
                                dataIndex: 'provider_name',
                                key: 'provider_name',
                                render: (text, record) => (
                                    <div>
                                        <div style={{ fontWeight: 600 }}>{text || '—'}</div>
                                        <div style={{ fontSize: 12, color: '#666' }}>
                                            {record.provider_config_name || `Конфиг #${record.provider_config_id}`}
                                        </div>
                                    </div>
                                ),
                            },
                            {
                                title: 'Наценка',
                                dataIndex: 'markup',
                                key: 'markup',
                                render: (value, record) => {
                                    const brandEntries = Object.entries(
                                        record?.brand_markups || {}
                                    );
                                    return (
                                        <div>
                                            <div>{formatSourceMarkup(value)}</div>
                                            {brandEntries.length > 0 && (
                                                <div style={{ fontSize: 12, color: '#666' }}>
                                                    {brandEntries
                                                        .map(([brand, markup]) => `${brand}=${markup}`)
                                                        .join(', ')}
                                                </div>
                                            )}
                                        </div>
                                    );
                                },
                            },
                            {
                                title: 'Маскировка',
                                dataIndex: 'mask_price_quantity',
                                key: 'mask_price_quantity',
                                render: (value, record) => (
                                    <Tag color={value && !record.is_own_price ? 'blue' : 'default'}>
                                        {value && !record.is_own_price ? 'Цена/остаток' : 'Нет'}
                                    </Tag>
                                ),
                            },
                            {
                                title: 'Статус',
                                dataIndex: 'enabled',
                                key: 'enabled',
                                render: (enabled) => (
                                    <Tag color={enabled ? 'green' : 'default'}>
                                        {enabled ? 'Вкл' : 'Выкл'}
                                    </Tag>
                                ),
                            },
                            {
                                title: 'Действия',
                                key: 'actions',
                                width: 140,
                                render: (_, record) => (
                                    <Space size="small" wrap className="table-actions">
                                        <Button
                                            size="small"
                                            icon={<EditOutlined />}
                                            onClick={() => handleEditSource(record)}
                                        />
                                        <Popconfirm
                                            title="Удалить источник?"
                                            onConfirm={() => handleDeleteSource(record.id)}
                                            okText="Да"
                                            cancelText="Нет"
                                        >
                                            <Button
                                                size="small"
                                                danger
                                                icon={<DeleteOutlined />}
                                            />
                                        </Popconfirm>
                                    </Space>
                                ),
                            },
                        ]}
                        locale={{ emptyText: 'Источники не добавлены' }}
                        style={{ marginBottom: 16 }}
                    />

                    <Divider>{editingSource ? 'Редактирование источника' : 'Добавление источника'}</Divider>

                    <Form
                        form={sourceForm}
                        layout="vertical"
                        onFinish={handleSourceSubmit}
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
                                sourceForm.scrollToField(errorFields[0].name);
                            }
                        }}
                        scrollToFirstError
                        initialValues={{ enabled: true, markup: 1.0, mask_price_quantity: false }}
                    >
                        <Form.Item
                            name="provider_config_id"
                            label="Конфигурация поставщика"
                            rules={[{ required: true, message: 'Выберите конфиг' }]}
                        >
                            <Select
                                placeholder="Выберите конфигурацию поставщика"
                                options={sourceProviderOptions}
                                showSearch
                                optionFilterProp="label"
                            />
                        </Form.Item>

                        <div className="responsive-form-grid-3">
                            <Form.Item
                                name="markup"
                                label="Наценка (коэфф. / %)"
                                extra={(
                                    <>
                                        <div>Как работает поле: `1` — цена без изменений.</div>
                                        <div>`1.55` или `55` — наценка +55% к цене поставщика.</div>
                                        <div>`3` — именно ×3 (+200%). Для +3% укажите `1.03`.</div>
                                        <div>`0`, пустое значение или отрицательное число — тоже без изменений, цена не станет нулевой.</div>
                                    </>
                                )}
                            >
                                <InputNumber min={0} step={0.1} style={{ width: '100%' }} />
                            </Form.Item>
                            <Form.Item name="min_price" label="Мин. цена">
                                <InputNumber min={0} step={1} style={{ width: '100%' }} />
                            </Form.Item>
                            <Form.Item
                                name="max_price"
                                label="Макс. цена"
                                extra="0 и отрицательные значения не применяются и будут очищены."
                            >
                                <InputNumber min={0} step={1} style={{ width: '100%' }} />
                            </Form.Item>
                        </div>

                        <div className="responsive-form-grid-3">
                            <Form.Item
                                name="min_quantity"
                                label="Мин. количество"
                                extra="0 и отрицательные значения не применяются и будут очищены."
                            >
                                <InputNumber min={0} step={1} style={{ width: '100%' }} />
                            </Form.Item>
                            <Form.Item name="max_quantity" label="Макс. количество">
                                <InputNumber min={0} step={1} style={{ width: '100%' }} />
                            </Form.Item>
                            <Form.Item name="enabled" label="Включён" valuePropName="checked">
                                <Switch />
                            </Form.Item>
                        </div>

                        <Form.Item
                            name="mask_price_quantity"
                            label="Маскировать цену и остаток поставщика"
                            valuePropName="checked"
                            tooltip="Работает только для внешних поставщиков при формировании клиентского прайса. Наш собственный прайс не изменяется."
                            extra="Период стабильности: неделя. Цена округляется до рублей, наценка немного плавает, остаток уменьшается/сжимается."
                        >
                            <Switch />
                        </Form.Item>

                        <Form.Item
                            name="dz_expand_brands"
                            label="Показывать Dragonzap под марками автомобилей"
                            valuePropName="checked"
                            tooltip="Дополнительный режим: позиции DRAGONZAP также выводятся под марками Haval, Geely, Chery и другими, определёнными по артикулу. По умолчанию выключен. Не влияет на автоматическую публикацию подтверждённых кроссов Dragonzap под брендом DRAGONZAP."
                        >
                            <Switch />
                        </Form.Item>

                        <Divider>Фильтры по брендам</Divider>
                        <div className="responsive-form-grid-key">
                            <Form.Item name="brand_filter_type" label="Тип">
                                <Select
                                    allowClear
                                    options={[
                                        { value: 'include', label: 'Только' },
                                        { value: 'exclude', label: 'Исключить' },
                                    ]}
                                />
                            </Form.Item>
                            <Form.Item
                                name="brand_ids"
                                label="Бренды"
                                extra="Начните вводить название бренда"
                            >
                                <Select
                                    mode="multiple"
                                    showSearch
                                    optionFilterProp="label"
                                    filterOption={brandSelectFilterOption}
                                    notFoundContent={
                                        brandFilterLoading ? <Spin size="small" /> : null
                                    }
                                    placeholder="Например: TOYOTA"
                                    options={brandFilterOptions}
                                />
                            </Form.Item>
                        </div>

                        <Divider>Фильтры по позициям</Divider>
                        <div className="responsive-form-grid-key">
                            <Form.Item name="position_filter_type" label="Тип">
                                <Select
                                    allowClear
                                    options={[
                                        { value: 'include', label: 'Только' },
                                        { value: 'exclude', label: 'Исключить' },
                                    ]}
                                />
                            </Form.Item>
                            <Form.Item
                                name="position_ids"
                                label="Позиции (артикул)"
                                extra="Поиск по артикулу OEM. В подсказке: артикул • бренд • наименование"
                            >
                                <Select
                                    mode="multiple"
                                    showSearch
                                    filterOption={false}
                                    onSearch={handleAutopartFilterSearch}
                                    notFoundContent={
                                        autopartFilterLoading ? <Spin size="small" /> : null
                                    }
                                    placeholder="Например: 90915YZZN2"
                                    options={autopartFilterOptions}
                                />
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
                                                display: 'flex',
                                                gap: 8,
                                                alignItems: 'flex-end',
                                                flexWrap: 'wrap',
                                            }}
                                        >
                                            <Form.Item
                                                name={[field.name, 'brand']}
                                                label="Бренд"
                                                rules={[{ required: true, message: 'Выберите бренд' }]}
                                                style={{ marginBottom: 0, flex: '1 1 260px', minWidth: 220 }}
                                            >
                                                <Select
                                                    showSearch
                                                    optionFilterProp="label"
                                                    placeholder="Бренд"
                                                    options={markupBrandOptions}
                                                    loading={markupBrandLoading}
                                                    style={{ width: '100%' }}
                                                />
                                            </Form.Item>
                                            <Form.Item
                                                name={[field.name, 'markup']}
                                                label="Нац."
                                                rules={[{ required: true, message: 'Укажите наценку' }]}
                                                style={{ marginBottom: 0, width: 140 }}
                                            >
                                                <InputNumber
                                                    min={0.01}
                                                    step={0.1}
                                                    style={{ width: '100%' }}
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
                                    <div>
                                        <Text type="secondary">
                                            Наценка применяется для выбранного бренда и его синонимов.
                                        </Text>
                                    </div>
                                </>
                            )}
                        </Form.List>

                        <Form.Item>
                            <Space wrap>
                                <Button type="primary" htmlType="submit">
                                    {editingSource ? 'Обновить' : 'Добавить'}
                                </Button>
                                <Button
                                    onClick={() => {
                                        setEditingSource(null);
                                        sourceForm.resetFields();
                                    }}
                                >
                                    Отмена
                                </Button>
                            </Space>
                        </Form.Item>
                    </Form>
                </Spin>
            </Modal>
        </div>
    );
};

export default CustomerPage;
