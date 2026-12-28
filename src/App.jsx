import React, { useEffect } from 'react';
import { Button, Layout, Result, Spin } from 'antd';
import {
    BrowserRouter as Router,
    Routes,
    Route,
    Navigate,
    useLocation,
} from 'react-router-dom';
import Sidebar from './components/Sidebar';
import WinterTheme from './components/WinterTheme';
import NotificationCenter from './components/NotificationCenter';
import AppErrorBoundary from './components/AppErrorBoundary';
import RestockOffers from './components/RestockOffers';
import OrdersList from './components/OrdersList';
import Dashboard from './components/Dashboard';
import ProvidersList from './components/ProvidersList';
import ProviderConfigDetail from './components/ProviderConfigDetail';
import ProviderPage from './components/ProviderPage';
import SubstitutionsList from './components/SubstitutionsList';
import SubstitutionPage from './components/SubstitutionPage';
import CrossesPage from './components/CrossesPage';
import CustomersList from './components/CustomersList';
import CustomerPage from './components/CustomerPage';
import AutopartOffers from './components/AutopartOffers';
import TurnoverReportPage from './components/TurnoverReportPage';
import InvalidCrossesPage from './components/InvalidCrossesPage';
import NomenclaturePage from './components/NomenclaturePage';
import CertificatesPage from './components/CertificatesPage';
import RegulatoryPage from './components/RegulatoryPage';
import ProductLabelsPage from './components/ProductLabelsPage';
import PriceHistoryPlot from './components/PriceHistoryPlot';
import OrdersTrackingPage from './components/OrdersTrackingPage';
import OrderDetailPage from './components/OrderDetailPage';
import OrderExceptionsQueuePage from './components/OrderExceptionsQueuePage';
import AutopurchasePage from './components/AutopurchasePage';
import AutopurchaseTopPage from './components/AutopurchaseTopPage';
import CustomerOrderPeriodReportPage from './components/CustomerOrderPeriodReportPage';
import InventoryControlPage from './components/InventoryControlPage';
import StockOrdersPage from './components/StockOrdersPage';
import OzonBatchPage from './components/OzonBatchPage';
import CustomerOrderAssemblyPage from './components/CustomerOrderAssemblyPage';
import SupplierReceiptsPage from './components/SupplierReceiptsPage';
import IncomingSupplierDocumentsPage from './components/IncomingSupplierDocumentsPage';
import SupplierReceiptCorrectionsPage from './components/SupplierReceiptCorrectionsPage';
import ShipmentCorrectionsPage from './components/ShipmentCorrectionsPage';
import OutgoingCustomerDocumentsPage from './components/OutgoingCustomerDocumentsPage';
import DiadocPage from './components/DiadocPage';
import OzonSellerPage from './components/OzonSellerPage';
import YandexPage from './components/YandexPage';
import MarketBatchPage from './components/MarketBatchPage';
import WbPage from './components/WbPage';
import WbSupplies from './components/WbSupplies';
import ZzapPage from './components/ZzapPage';
import { WB, YANDEX } from './utils/marketplaces';
import ApiServicesPage from './components/ApiServicesPage';
import EmexPage from './components/EmexPage';
import OneCExchangePage from './components/OneCExchangePage';
import OneCWorkspacePage from './components/OneCWorkspacePage';
import TripsPage from './components/TripsPage';
import CustomerOrdersPage from './components/CustomerOrdersPage';
import CustomerOrderDetailPage from './components/CustomerOrderDetailPage';
import CustomerSupplierOrdersPage from './components/CustomerSupplierOrdersPage';
import CustomerSupplierOrderDetailPage from './components/CustomerSupplierOrderDetailPage';
import EmailAccountsPage from './components/EmailAccountsPage';
import EmailLogPage from './components/EmailLogPage';
import SettingsPage from './components/SettingsPage';
import PrintFormsPage from './components/PrintFormsPage';
import PrinterSettingsPage from './components/PrinterSettingsPage';
import AdminMonitoringPage from './components/AdminMonitoringPage';
import PriceControlPage from './components/PriceControlPage';
import CustomerPricelistStudioPage from './components/CustomerPricelistStudioPage';
import BrandManagementPage from './components/BrandManagementPage';
import CountriesPage from './components/CountriesPage';
import PartsSoftPricesPage from './components/PartsSoftPricesPage';
import HonestSignCategoriesPage from './components/HonestSignCategoriesPage';
import OrderStatusMappingsPage from './components/OrderStatusMappingsPage';
import LoginPage from './components/LoginPage';
import RegisterPage from './components/RegisterPage';
import AdminUsers from './components/AdminUsers';
import WatchlistPage from './components/WatchlistPage';
import InboxPage from './components/InboxPage';
import OrderWindowsPage from './components/OrderWindowsPage';
import StorageLocationsPage from './components/StorageLocationsPage';
import InventoryPage from './components/InventoryPage';
import InventoryScanPage from './components/InventoryScanPage';
import GtdReportPage from './components/GtdReportPage';
import ReceivingScanPage from './components/ReceivingScanPage';
import ScanLogPage from './components/ScanLogPage';
import ScannerTestPage from './components/ScannerTestPage';
import StockDocumentsPage from './components/StockDocumentsPage';
import StockDocumentDetailPage from './components/StockDocumentDetailPage';
import StockMovementsPage from './components/StockMovementsPage';
import MarkingCodesPage from './components/MarkingCodesPage';
import ReservesPage from './components/ReservesPage';
import ShipmentsPage from './components/ShipmentsPage';
import ShipmentShortagesPage from './components/ShipmentShortagesPage';
import ShipmentProfitReportPage from './components/ShipmentProfitReportPage';
import ShipmentDetailPage from './components/ShipmentDetailPage';
import ReturnsPage from './components/ReturnsPage';
import ReclamationsPage from './components/ReclamationsPage';
import ReturnDetailPage from './components/ReturnDetailPage';
import StockLotsPage from './components/StockLotsPage';
import ProductionGroupsPage from './components/ProductionGroupsPage';
import ProductionWavesPage from './components/ProductionWavesPage';
import TransferPage from './components/TransferPage';
import StockOverviewPage from './components/StockOverviewPage';
import FinancePage from './components/FinancePage';
import BarterPage from './components/BarterPage';
import BarterItemReviewPage from './components/BarterItemReviewPage';
import InvoiceDetailPage from './components/InvoiceDetailPage';
import ProcessArchitecturePage from './components/ProcessArchitecturePage';
import GlobalScanner from './components/GlobalScanner';
import { AuthProvider } from './context/AuthContext';
import useAuth from './context/useAuth';


const { Content } = Layout;

const ScrollToTop = () => {
    const { pathname } = useLocation();

    useEffect(() => {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }, [pathname]);

    return null;
};

const AuthUnavailableState = () => {
    const { retryAuthBootstrap } = useAuth();
    return (
        <div style={{ minHeight: '50vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Result
                status="warning"
                title="Временная проблема со связью с сервером"
                subTitle="Сессия не подтверждена из-за временной ошибки. Мы не выходим из аккаунта автоматически."
                extra={(
                    <Button type="primary" onClick={() => void retryAuthBootstrap()}>
                        Повторить
                    </Button>
                )}
            />
        </div>
    );
};

const RequireAuth = ({ children }) => {
    const { user, loading, authUnavailable } = useAuth();
    if (loading) {
        return <Spin size="large" style={{ display: 'block', margin: '120px auto' }} />;
    }
    if (authUnavailable) {
        return <AuthUnavailableState />;
    }
    if (!user) {
        return <Navigate to="/login" replace />;
    }
    return <>{children}<GlobalScanner /></>;
};

const RequireAdmin = ({ children }) => {
    const { user, loading, authUnavailable } = useAuth();
    if (loading) {
        return <Spin size="large" style={{ display: 'block', margin: '120px auto' }} />;
    }
    if (authUnavailable) {
        return <AuthUnavailableState />;
    }
    if (!user) {
        return <Navigate to="/login" replace />;
    }
    if (user.role !== 'admin') {
        return <Navigate to="/" replace />;
    }
    return <>{children}<GlobalScanner /></>;
};

const RequireReclamation = ({ children }) => {
    const { user, loading, authUnavailable } = useAuth();
    if (loading) {
        return <Spin size="large" style={{ display: 'block', margin: '120px auto' }} />;
    }
    if (authUnavailable) {
        return <AuthUnavailableState />;
    }
    if (!user) {
        return <Navigate to="/login" replace />;
    }
    if (!['admin', 'reclamation'].includes(user.role)) {
        return <Navigate to="/" replace />;
    }
    return <>{children}<GlobalScanner /></>;
};

const AppRoutes = () => (
    <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route path="/" element={<RequireAuth><Dashboard /></RequireAuth>} />
        <Route path="/restock" element={<RequireAuth><RestockOffers /></RequireAuth>} />
        <Route path="/orders" element={<RequireAuth><OrdersList /></RequireAuth>} />
        <Route path="/orders/:orderId" element={<RequireAuth><OrderDetailPage /></RequireAuth>} />
        <Route path="/orders/tracking" element={<RequireAuth><OrdersTrackingPage /></RequireAuth>} />
        <Route path="/orders/exceptions" element={<RequireAuth><OrderExceptionsQueuePage /></RequireAuth>} />
        <Route path="/orders/autopurchase-top" element={<RequireAuth><AutopurchaseTopPage /></RequireAuth>} />
        <Route path="/orders/customer-order-period-report" element={<RequireAuth><CustomerOrderPeriodReportPage /></RequireAuth>} />
        <Route path="/orders/autopurchase" element={<RequireAuth><AutopurchasePage /></RequireAuth>} />
        <Route path="/orders/inventory-control" element={<RequireAuth><InventoryControlPage /></RequireAuth>} />
        <Route path="/customer-orders" element={<RequireAuth><CustomerOrdersPage /></RequireAuth>} />
        <Route path="/customer-orders/:orderId" element={<RequireAuth><CustomerOrderDetailPage /></RequireAuth>} />
        <Route path="/customer-orders/stock" element={<RequireAuth><CustomerOrderAssemblyPage /></RequireAuth>} />
        <Route path="/customer-orders/stock/ozon" element={<RequireAuth><OzonBatchPage /></RequireAuth>} />
        <Route path="/customer-orders/stock/yandex" element={<RequireAdmin><MarketBatchPage key="yandex" market={YANDEX} /></RequireAdmin>} />
        <Route path="/customer-orders/stock/wb" element={<RequireAdmin><MarketBatchPage key="wb" market={WB} shipping={<WbSupplies />} /></RequireAdmin>} />
        <Route path="/customer-orders/stock/scan" element={<RequireAuth><StockOrdersPage /></RequireAuth>} />
        <Route path="/customer-orders/receipts" element={<RequireAuth><SupplierReceiptsPage /></RequireAuth>} />
        <Route path="/customer-orders/suppliers" element={<RequireAuth><CustomerSupplierOrdersPage /></RequireAuth>} />
        <Route path="/customer-orders/suppliers/:orderId" element={<RequireAuth><CustomerSupplierOrderDetailPage /></RequireAuth>} />
        <Route path="/documents/incoming" element={<RequireAuth><IncomingSupplierDocumentsPage /></RequireAuth>} />
        <Route path="/documents/corrections" element={<RequireAuth><SupplierReceiptCorrectionsPage /></RequireAuth>} />
        <Route path="/documents/shipment-corrections" element={<RequireAuth><ShipmentCorrectionsPage /></RequireAuth>} />
        <Route path="/documents/outgoing" element={<RequireAuth><OutgoingCustomerDocumentsPage /></RequireAuth>} />
        <Route path="/documents/diadoc" element={<RequireAdmin><DiadocPage /></RequireAdmin>} />
        <Route path="/emex" element={<RequireAdmin><EmexPage /></RequireAdmin>} />
        <Route path="/api-services" element={<RequireAdmin><ApiServicesPage /></RequireAdmin>} />
        <Route path="/ozon" element={<RequireAdmin><OzonSellerPage /></RequireAdmin>} />
        <Route path="/yandex" element={<RequireAdmin><YandexPage /></RequireAdmin>} />
        <Route path="/wildberries" element={<RequireAdmin><WbPage /></RequireAdmin>} />
        <Route path="/zzap" element={<RequireAdmin><ZzapPage /></RequireAdmin>} />
        <Route path="/documents/1c" element={<RequireAdmin><OneCExchangePage /></RequireAdmin>} />
        <Route path="/documents/1c/workspace" element={<RequireAuth><OneCWorkspacePage /></RequireAuth>} />
        <Route path="/trips" element={<RequireAuth><TripsPage /></RequireAuth>} />

        {/* Providers */}
        <Route path="/providers" element={<RequireAuth><ProvidersList /></RequireAuth>} />
        <Route path="/providers/create" element={<RequireAuth><ProviderPage /></RequireAuth>} />
        <Route path="/providers/:providerId/edit" element={<RequireAuth><ProviderPage /></RequireAuth>} />
        <Route path="/provider-configs/:id" element={<RequireAuth><ProviderConfigDetail /></RequireAuth>} />

        {/* Customers */}
        <Route path="/customers" element={<RequireAuth><CustomersList /></RequireAuth>} />
        <Route path="/customers/create" element={<RequireAuth><CustomerPage /></RequireAuth>} />
        <Route path="/customers/:customerId/edit" element={<RequireAuth><CustomerPage /></RequireAuth>} />

        {/* Substitutions */}
        <Route path="/substitutions" element={<RequireAuth><SubstitutionsList /></RequireAuth>} />
        <Route path="/substitutions/create" element={<RequireAuth><SubstitutionPage /></RequireAuth>} />
        <Route path="/substitutions/:substitutionId/edit" element={<RequireAuth><SubstitutionPage /></RequireAuth>} />
        <Route path="/autoparts/crosses" element={<RequireAuth><CrossesPage /></RequireAuth>} />
        <Route path="/autoparts/invalid-crosses" element={<RequireAuth><InvalidCrossesPage /></RequireAuth>} />

        {/* Autoparts offers */}
        <Route path="/autoparts/offers" element={<RequireAuth><AutopartOffers /></RequireAuth>} />
        <Route path="/autoparts/turnover" element={<RequireAuth><TurnoverReportPage /></RequireAuth>} />

        {/* Nomenclature catalog */}
        <Route path="/autoparts/nomenclature" element={<RequireAuth><NomenclaturePage /></RequireAuth>} />
        <Route path="/autoparts/certificates" element={<RequireAuth><CertificatesPage /></RequireAuth>} />
        <Route path="/autoparts/regulatory" element={<RequireAuth><RegulatoryPage /></RequireAuth>} />
        <Route path="/autoparts/labels" element={<RequireAuth><ProductLabelsPage /></RequireAuth>} />
        <Route path="/admin/print-forms" element={<RequireAdmin><PrintFormsPage /></RequireAdmin>} />
        <Route path="/admin/printers" element={<RequireAdmin><PrinterSettingsPage /></RequireAdmin>} />

        {/* Warehouse */}
        <Route path="/warehouse/storage" element={<RequireAuth><StorageLocationsPage /></RequireAuth>} />
        <Route path="/warehouse/scan-log" element={<RequireAdmin><ScanLogPage /></RequireAdmin>} />
        <Route path="/warehouse/scanner-test" element={<RequireAuth><ScannerTestPage /></RequireAuth>} />
        <Route path="/warehouse/gtd-report" element={<RequireAuth><GtdReportPage /></RequireAuth>} />
        <Route path="/warehouse/receiving-scan" element={<RequireAuth><ReceivingScanPage /></RequireAuth>} />
        <Route path="/warehouse/inventory-scan" element={<RequireAuth><InventoryScanPage /></RequireAuth>} />
        <Route path="/warehouse/inventory" element={<RequireAuth><InventoryPage /></RequireAuth>} />
        <Route path="/warehouse/stock-documents" element={<RequireAuth><StockDocumentsPage /></RequireAuth>} />
        <Route path="/warehouse/stock-documents/:id" element={<RequireAuth><StockDocumentDetailPage /></RequireAuth>} />
        <Route path="/warehouse/overview" element={<RequireAuth><StockOverviewPage /></RequireAuth>} />
        <Route path="/warehouse/movements" element={<RequireAuth><StockMovementsPage /></RequireAuth>} />
        <Route path="/warehouse/marking" element={<RequireAuth><MarkingCodesPage /></RequireAuth>} />
        <Route path="/warehouse/reserves" element={<RequireAuth><ReservesPage /></RequireAuth>} />
        <Route path="/warehouse/shipments" element={<RequireAuth><ShipmentsPage /></RequireAuth>} />
        <Route path="/warehouse/shipments/shortages" element={<RequireAuth><ShipmentShortagesPage /></RequireAuth>} />
        <Route path="/warehouse/profit-report" element={<RequireAuth><ShipmentProfitReportPage /></RequireAuth>} />
        <Route path="/warehouse/shipments/:id" element={<RequireAuth><ShipmentDetailPage /></RequireAuth>} />
        <Route path="/warehouse/returns" element={<RequireAuth><ReturnsPage /></RequireAuth>} />
        <Route path="/reclamations" element={<RequireReclamation><ReclamationsPage /></RequireReclamation>} />
        <Route
            path="/warehouse/returns/customer/:id"
            element={<RequireAuth><ReturnDetailPage kind="customer" /></RequireAuth>}
        />
        <Route
            path="/warehouse/returns/supplier/:id"
            element={<RequireAuth><ReturnDetailPage kind="supplier" /></RequireAuth>}
        />
        <Route path="/warehouse/lots" element={<RequireAuth><StockLotsPage /></RequireAuth>} />
        <Route path="/warehouse/production-groups" element={<RequireAuth><ProductionGroupsPage /></RequireAuth>} />
        <Route path="/warehouse/production-waves" element={<RequireAuth><ProductionWavesPage /></RequireAuth>} />
        <Route path="/warehouse/transfer" element={<RequireAuth><TransferPage /></RequireAuth>} />

        {/* Autopart price history */}
        <Route path="/autoparts/price-history" element={<RequireAuth><PriceHistoryPlot /></RequireAuth>} />

        {/* Admin */}
        <Route path="/admin/users" element={<RequireAdmin><AdminUsers /></RequireAdmin>} />
        <Route path="/admin/email-accounts" element={<RequireAdmin><EmailAccountsPage /></RequireAdmin>} />
        <Route path="/admin/email-log" element={<RequireAdmin><EmailLogPage /></RequireAdmin>} />
        <Route path="/admin/settings" element={<RequireAdmin><SettingsPage /></RequireAdmin>} />
        <Route path="/admin/monitor" element={<RequireAdmin><AdminMonitoringPage /></RequireAdmin>} />
        <Route path="/admin/price-control" element={<RequireAdmin><PriceControlPage /></RequireAdmin>} />
        <Route path="/admin/customer-pricelists" element={<RequireAdmin><CustomerPricelistStudioPage /></RequireAdmin>} />
        <Route path="/admin/brands" element={<RequireAdmin><BrandManagementPage /></RequireAdmin>} />
        <Route path="/admin/countries" element={<RequireAdmin><CountriesPage /></RequireAdmin>} />
        <Route path="/admin/partssoft-prices" element={<RequireAdmin><PartsSoftPricesPage /></RequireAdmin>} />
        <Route path="/admin/honest-sign-categories" element={<RequireAdmin><HonestSignCategoriesPage /></RequireAdmin>} />
        <Route path="/admin/order-status-mappings" element={<RequireAdmin><OrderStatusMappingsPage /></RequireAdmin>} />
        <Route path="/admin/order-windows" element={<RequireAdmin><OrderWindowsPage /></RequireAdmin>} />
        <Route path="/watchlist" element={<RequireAuth><WatchlistPage /></RequireAuth>} />
        <Route path="/inbox" element={<RequireAuth><InboxPage /></RequireAuth>} />

        {/* Finance */}
        <Route path="/finance/barter/review" element={<RequireAuth><BarterItemReviewPage /></RequireAuth>} />
        <Route path="/finance/barter" element={<RequireAuth><BarterPage /></RequireAuth>} />
        <Route path="/finance" element={<RequireAuth><FinancePage /></RequireAuth>} />
        <Route path="/finance/invoices/:invoiceId" element={<RequireAuth><InvoiceDetailPage /></RequireAuth>} />
        <Route path="/process-architecture" element={<RequireAuth><ProcessArchitecturePage /></RequireAuth>} />
    </Routes>
);

const isEmbedded = () => new URLSearchParams(window.location.search).get('embedded') === '1';

const AUTH_PATHS = ['/login', '/register'];

const Shell = () => {
    const { pathname } = useLocation();
    if (isEmbedded()) return <div className="app-embedded"><AppRoutes /></div>;
    if (AUTH_PATHS.includes(pathname)) return <><AppRoutes /><WinterTheme /></>;
    return (
        <Layout className="app-shell">
            <Sidebar />
            <Layout className="app-main-layout">
                <Content className="app-content">
                    <div className="app-content-inner">
                        <AppRoutes />
                    </div>
                </Content>
            </Layout>
            <NotificationCenter />
            {pathname !== '/ozon' && <WinterTheme />}
        </Layout>
    );
};

const App = () => (
    <AuthProvider>
        <AppErrorBoundary>
            <Router>
                <ScrollToTop />
                <Shell />
            </Router>
        </AppErrorBoundary>
    </AuthProvider>
);

export default App;
