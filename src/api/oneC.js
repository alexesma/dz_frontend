import api from '../api';

export const getOneCStatus = () =>
    api.get('/1c/status');

export const getOneCEnterpriseDataStatus = () =>
    api.get('/1c/enterprise-data/status');

export const getOneCEnterpriseAutoStatus = () =>
    api.get('/1c/enterprise-data/auto');

export const getOneCOperatorIssues = (params) =>
    api.get('/1c/enterprise-data/operator-issues', { params });

export const previewOneCShipmentReapply = (period) =>
    api.post('/inventory/shipments/import-stock/reapply/preview', period, { timeout: 180000 });

export const applyOneCShipmentReapply = (period) =>
    api.post('/inventory/shipments/import-stock/reapply', period, { timeout: 180000 });

export const retryOneCShipmentShortage = (shipmentId) =>
    api.post('/inventory/shipments/shortages/retry', null, { params: { shipment_id: shipmentId } });

export const updateOneCEnterpriseAuto = (data) =>
    api.put('/1c/enterprise-data/auto', data);

export const dispatchOneCEnterpriseNext = () =>
    api.post('/1c/enterprise-data/dispatch-next');

export const retryOneCEnterpriseErrors = () =>
    api.post('/1c/enterprise-data/retry-errors');

export const retryOneCEnterpriseEvent = (eventId) =>
    api.post(`/1c/enterprise-data/retry/${eventId}`);

export const getOneCEnterpriseHistoryAudit = () =>
    api.get('/1c/enterprise-data/history/audit');

export const backfillOneCEnterpriseHistory = (limit = 50) =>
    api.post('/1c/enterprise-data/history/backfill', null, { params: { limit } });

export const quarantineOneCEnterpriseHistoryProblems = () =>
    api.post('/1c/enterprise-data/history/quarantine-problems');

export const restoreOneCEnterpriseEvent = (eventId) =>
    api.post(`/1c/enterprise-data/events/${eventId}/restore`);

export const sendOneCEnterpriseDataEvent = (eventId) =>
    api.post(`/1c/enterprise-data/send/${eventId}`);

export const prepareOneCEnterpriseReceipt = (receiptId) =>
    api.post(`/1c/enterprise-data/prepare-receipt/${receiptId}`);

export const downloadOneCIncoming = async (filename) => {
    const response = await api.get(
        `/1c/enterprise-data/incoming/${encodeURIComponent(filename)}`,
        { responseType: 'blob', timeout: 300000 },
    );
    downloadBlob(response.data, filename);
};

export const resetOneCExport = (params = {}) =>
    api.post('/1c/reset-export', null, { params });

export const getOneCEvents = (params = {}) =>
    api.get('/1c/events', { params });

export const getOneCExchangeCards = (params = {}) =>
    api.get('/1c/exchange-cards', { params });

export const getOneCBatches = (params = {}) =>
    api.get('/1c/batches', { params });

export const retryOneCEvent = (eventId) =>
    api.post(`/1c/events/${eventId}/retry`);

const downloadBlob = (data, filename) => {
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
};

export const downloadOneCExport = async (path, filename, params = {}) => {
    const response = await api.get(`/1c/export/${path}`, {
        params,
        responseType: 'blob',
        timeout: 300000,
    });
    downloadBlob(response.data, filename);
};

export const getSalesHistorySummary = () =>
    api.get('/1c/sales-history/summary');

export const importSalesHistory = (formData) =>
    api.post('/1c/sales-history/import', formData, { timeout: 600000 });

export const listOneCForeignDocuments = (params = {}) =>
    api.get('/1c/enterprise-data/foreign-documents', { params });

export const markOneCForeignDocumentReviewed = (documentId) =>
    api.post(`/1c/enterprise-data/foreign-documents/${documentId}/reviewed`);

export const getUnfStockReconciliation = () =>
    api.get('/1c/stock-reconciliation');

export const runUnfStockReconciliation = () =>
    api.post('/1c/stock-reconciliation/run');

export const uploadUnfStockReport = (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/1c/stock-reconciliation/upload', formData, { timeout: 180000 });
};

export const getOneCOpeningBalancePreview = () =>
    api.get('/1c/enterprise-data/opening-balance/preview');

export const createOneCOpeningBalance = (documentDate) =>
    api.post('/1c/enterprise-data/opening-balance', {
        document_date: documentDate,
        confirm: 'OPENING',
    });

export const getOneCODataReconciliation = (params = {}) =>
    api.get('/1c/odata-bridge/reconciliation', { params });

export const getOneCODataBalances = (params = {}) =>
    api.get('/1c/odata-bridge/balances', { params });

export const getOneCODataInbound = (params = {}) =>
    api.get('/1c/odata-bridge/inbound', { params });
export const getOneCODataInboundDocument = (kind, ref) =>
    api.get(`/1c/odata-bridge/inbound/${kind}/${ref}`);
export const importOneCODataReturn = (kind, ref, body) =>
    api.post(`/1c/odata-bridge/inbound/${kind}/${ref}/return`, body);

export const getOneCNumberAuthority = () => api.get('/1c/odata-bridge/numbering');
export const setOneCNumberPilot = (id, enabled) =>
    api.patch(`/1c/odata-bridge/numbering/pilot/${id}`, { enabled });

export const getOneCForeignDocumentSource = id =>
    api.get(`/1c/enterprise-data/foreign-documents/${id}/source`);

export const importOneCODataDocument = (kind, ref) =>
    api.post(`/1c/odata-bridge/inbound/${kind}/${ref}/import`);

export const getOneCMappingReport = (eventId) =>
    api.get('/1c/enterprise-data/mapping-check', { params: { event_id: eventId } });

export const getOneCPostingStock = (eventId) =>
    api.get(`/1c/enterprise-data/posting-stock/${eventId}`);

export const getOneCControl = () => api.get('/1c/control');

export const excludeOneCEnterpriseEvent = (eventId, reason) =>
    api.post(`/1c/enterprise-data/events/${eventId}/exclude`, { reason });

export const getOneCFinance = () =>
    api.get('/1c/odata-bridge/finance');

export const getReceiptExpenses = (receiptId) =>
    api.get(`/1c/odata-bridge/receipts/${receiptId}/expenses`);

export const addReceiptExpense = (receiptId, body) =>
    api.post(`/1c/odata-bridge/receipts/${receiptId}/expenses`, body);

export const getOneCPriceExport = () => api.get('/1c/odata-bridge/prices');

export const startOneCPriceExport = () => api.post('/1c/odata-bridge/prices');

export const createOneCAct = (body) => api.post('/1c/odata-bridge/acts', body);

export const getOneCAct = (id) => api.get(`/1c/odata-bridge/acts/${id}`);

export const getOneCActPrintUrl = (id) =>
    `${api.defaults.baseURL}/1c/odata-bridge/acts/${id}/print`;

export const getOneCInvoice = (orderId) => api.get(`/1c/invoices/${orderId}`);

export const createOneCInvoice = (orderId) => api.post(`/1c/invoices/${orderId}`);

export const getOneCInvoicePrintUrl = (orderId) =>
    `${api.defaults.baseURL}/1c/invoices/${orderId}/print`;

export const getOneCVatInvoices = () => api.get('/1c/odata-bridge/vat-invoices');

export const saveOneCVatInvoices = (since) => api.put('/1c/odata-bridge/vat-invoices', { since });

export const getOneCOpeningDebts = () => api.get('/1c/odata-bridge/opening-debts');

export const saveOneCOpeningDebts = (onDate, rows) => api.put(
    '/1c/odata-bridge/opening-debts', { on_date: onDate, rows },
);

export const sendOneCOpeningDebts = () => api.post('/1c/odata-bridge/opening-debts/send');
