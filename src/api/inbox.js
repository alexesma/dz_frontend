import api from '../api.js';

// ---------------------------------------------------------------------------
// Письма
// ---------------------------------------------------------------------------

/**
 * Список входящих писем.
 * @param {Object} params
 * @param {number|null} params.email_account_id
 * @param {number} params.days  1..366; либо date_from+date_to
 * @param {number} params.page
 * @param {number} params.page_size
 * @param {boolean} params.only_unprocessed
 * @param {string} params.subject_contains
 * @param {string} params.sender_contains
 * @param {number} params.customer_id
 * @param {number} params.provider_id
 */
export const getInboxEmails = (params = {}) =>
    api.get('/inbox/emails', { params });

export const getInboxLatestId = (emailAccountId) =>
    api.get('/inbox/emails/latest-id', { params: { email_account_id: emailAccountId ?? undefined } });

export const getInboxSyncStatus = () => api.get('/inbox/sync-status');

/**
 * Предпросмотр вложения письма (XLS/XLSX/CSV).
 * @param {number} emailId
 * @param {number} attachmentIndex  индекс вложения (0 = первое)
 * @returns {{ filename, rows, total_rows, columns }}
 */
export const getAttachmentPreview = (emailId, attachmentIndex = 0) =>
    api.get(`/inbox/emails/${emailId}/attachment-preview`, {
        params: { attachment_index: attachmentIndex },
        timeout: 120000,
    });

/**
 * Детали одного письма.
 */
export const getInboxEmailDetail = (emailId) =>
    api.get(`/inbox/emails/${emailId}`);

export const getInboxEmailBody = (emailId) => api.get(`/inbox/emails/${emailId}/body`);

/**
 * Принудительно загрузить письма с почтового сервера.
 * @param {Object} data
 * @param {number|null} data.email_account_id  null = все ящики
 * @param {number} data.days  1..7
 */
export const fetchInboxEmails = (data) =>
    api.post('/inbox/emails/fetch-background', data);

/**
 * Назначить правило письму.
 * @param {number} emailId
 * @param {Object} data
 * @param {string} data.rule_type  'price_list' | 'order_reply' | 'ignore'
 * @param {boolean} data.save_pattern
 */
export const assignRule = (emailId, data) =>
    api.post(`/inbox/emails/${emailId}/rule`, data);

/**
 * Принудительно обработать письмо по уже назначенному правилу.
 * @param {number} emailId
 * @param {Object} data
 * @param {boolean} data.allow_reprocess
 */
export const forceProcessInboxEmail = (emailId, data = {}) =>
    api.post(`/inbox/emails/${emailId}/force-process`, {
        allow_reprocess: data.allow_reprocess ?? true,
    });

// ---------------------------------------------------------------------------
// Мастер настройки
// ---------------------------------------------------------------------------

/**
 * Получить списки поставщиков и клиентов для выпадающих списков в мастере.
 * @returns {{ providers: [{id, name, email}], customers: [{id, name}] }}
 */
export const getSetupOptions = () =>
    api.get('/inbox/setup-options', { timeout: 120000 });

/**
 * Мастер настройки: назначить правило + привязать к конфигам системы.
 * @param {number} emailId
 * @param {Object} data
 * @param {string} data.rule_type
 * @param {boolean} data.save_pattern
 * @param {Object|null} data.provider_config  { provider_id, subject_pattern, filename_pattern }
 * @param {Object|null} data.customer_config
 *   {
 *     customer_id,
 *     config_mode: 'existing' | 'new',
 *     config_id,
 *     subject_pattern,
 *     filename_pattern,
 *     order_config
 *   }
 */
export const setupEmailRule = (emailId, data) =>
    api.post(`/inbox/emails/${emailId}/setup`, data, {
        timeout: 120000,
    });

// ---------------------------------------------------------------------------
// Паттерны правил
// ---------------------------------------------------------------------------

/**
 * Конфигурации поставщика для мастера настройки.
 * @param {number} providerId
 * @param {string} ruleType  'price_list' | 'order_reply' | 'document'
 * @returns {Array} список конфигураций
 */
export const getProviderConfigs = (providerId, ruleType) =>
    api.get(`/inbox/provider/${providerId}/configs`, {
        params: { rule_type: ruleType },
    });

/**
 * Список паттернов авто-разметки.
 */
export const getRulePatterns = (params = {}) =>
    api.get('/inbox/rule-patterns', { params });

/**
 * Создать паттерн вручную.
 */
export const createRulePattern = (data) =>
    api.post('/inbox/rule-patterns', data);

/**
 * Обновить паттерн.
 */
export const updateRulePattern = (patternId, data) =>
    api.patch(`/inbox/rule-patterns/${patternId}`, data);

/**
 * Удалить паттерн (только admin).
 */
export const deleteRulePattern = (patternId) =>
    api.delete(`/inbox/rule-patterns/${patternId}`);
