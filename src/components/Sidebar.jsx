import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, ConfigProvider, Drawer, Grid, Layout, Menu, Tooltip } from 'antd';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
    DatabaseOutlined,
    DollarOutlined,
    FileTextOutlined,
    HomeOutlined,
    LogoutOutlined,
    MailOutlined,
    MenuFoldOutlined,
    MenuOutlined,
    MenuUnfoldOutlined,
    SearchOutlined,
    SettingOutlined,
    ShopOutlined,
    ShoppingCartOutlined,
    TagsOutlined,
    ToolOutlined,
    ShoppingOutlined,
    CloseOutlined,
} from '@ant-design/icons';
import logo from '../assets/logo-dark.png';
import logoMark from '../assets/logo-mark-dark.png';
import useAuth from '../context/useAuth';
import { PINNED_PAGES, activePage, pagesForRole, sectionsForRole } from '../utils/navigation';
import SidebarSearch from './SidebarSearch';
import './Sidebar.css';

const { Sider } = Layout;
const { useBreakpoint } = Grid;

const ICONS = {
    home: <HomeOutlined />,
    search: <SearchOutlined />,
    mail: <MailOutlined />,
    sales: <ShoppingOutlined />,
    purchases: <ShoppingCartOutlined />,
    goods: <TagsOutlined />,
    warehouse: <DatabaseOutlined />,
    documents: <FileTextOutlined />,
    money: <DollarOutlined />,
    markets: <ShopOutlined />,
    settings: <SettingOutlined />,
    service: <ToolOutlined />,
};

const MENU_THEME = {
    components: {
        Menu: {
            darkItemBg: 'transparent',
            darkSubMenuItemBg: 'transparent',
            darkPopupBg: '#0f2442',
            darkItemColor: 'rgba(226, 236, 255, 0.78)',
            darkItemHoverBg: 'rgba(255, 255, 255, 0.07)',
            darkItemSelectedBg: '#1668dc',
            darkGroupTitleColor: 'rgba(160, 184, 222, 0.6)',
            itemBorderRadius: 8,
            itemHeight: 36,
            itemMarginBlock: 2,
            itemMarginInline: 8,
            groupTitleFontSize: 11,
        },
    },
};

const COLLAPSED_KEY = 'dz-nav-collapsed';
const RECENT_KEY = 'dz-nav-recent';
const RECENT_LIMIT = 6;

const readStored = (key, fallback) => {
    try {
        const value = JSON.parse(window.localStorage.getItem(key));
        return value ?? fallback;
    } catch {
        return fallback;
    }
};

const store = (key, value) => {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // не критично: настройка просто не запомнится
    }
};

const isMac = /mac|iphone|ipad/i.test(navigator.platform);

const linkItem = (item) => ({
    key: item.path,
    icon: ICONS[item.icon],
    label: <Link to={item.path}>{item.title}</Link>,
});

const menuItem = (item) => (item.items
    ? { key: item.key, type: 'group', label: item.title, children: item.items.map(menuItem) }
    : linkItem(item));

const Sidebar = () => {
    const { user, loading, logout } = useAuth();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const screens = useBreakpoint();
    const [mobileOpen, setMobileOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(() => readStored(COLLAPSED_KEY, false) === true);
    const [recentPaths, setRecentPaths] = useState(() => readStored(RECENT_KEY, []));
    // Раздел, открытый вручную; после перехода снова открывается текущий.
    const [manualOpen, setManualOpen] = useState({ pathname: null, key: null });
    const searchRef = useRef(null);
    const scrollRef = useRef(null);
    const focusSearchRequested = useRef(false);

    const role = user?.role;
    const sections = useMemo(() => sectionsForRole(role), [role]);
    const pages = useMemo(() => pagesForRole(role), [role]);
    const active = activePage(pages, pathname);
    const activeSection = active?.sectionKey || null;
    const openKey = manualOpen.pathname === pathname ? manualOpen.key : activeSection;
    const isMobile = !screens.lg;

    const menuItems = useMemo(() => {
        const sectionItem = (section) => ({
            key: section.key,
            icon: ICONS[section.icon],
            label: section.title,
            children: section.items.filter((item) => !item.hidden).map(menuItem),
        });
        const isSystem = (section) => ['settings', 'service'].includes(section.key);
        return [
            ...PINNED_PAGES.map(linkItem),
            { type: 'divider', key: 'divider-work' },
            ...sections.filter((section) => !isSystem(section)).map(sectionItem),
            { type: 'divider', key: 'divider-system' },
            ...sections.filter(isSystem).map(sectionItem),
        ];
    }, [sections]);

    const toggleCollapsed = useCallback((value) => {
        setCollapsed(value);
        store(COLLAPSED_KEY, value);
    }, []);

    const focusSearch = useCallback(() => {
        if (isMobile) {
            focusSearchRequested.current = true;
            setMobileOpen(true);
        } else if (collapsed) {
            focusSearchRequested.current = true;
            toggleCollapsed(false);
        }
        searchRef.current?.focus();
    }, [collapsed, isMobile, toggleCollapsed]);

    useEffect(() => {
        const onKeyDown = (event) => {
            const modifier = isMac ? event.metaKey : event.ctrlKey;
            if (!user || !modifier || event.code !== 'KeyK') return;
            event.preventDefault();
            focusSearch();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [focusSearch, user]);

    useEffect(() => {
        if (!collapsed && !isMobile && focusSearchRequested.current) {
            focusSearchRequested.current = false;
            searchRef.current?.focus();
        }
    }, [collapsed, isMobile]);

    const activePath = active?.path;

    useEffect(() => {
        if (!activePath) return;
        setRecentPaths((previous) => {
            const next = [activePath, ...previous.filter((path) => path !== activePath)]
                .slice(0, RECENT_LIMIT);
            store(RECENT_KEY, next);
            return next;
        });
    }, [activePath]);

    // Текущий пункт должен быть виден, даже если раздел длинный.
    useEffect(() => {
        const timer = window.setTimeout(() => {
            const box = scrollRef.current;
            const item = box?.querySelector('.ant-menu-item-selected');
            if (!item) return;
            const boxRect = box.getBoundingClientRect();
            const itemRect = item.getBoundingClientRect();
            if (itemRect.bottom > boxRect.bottom) box.scrollTop += itemRect.bottom - boxRect.bottom + 8;
            else if (itemRect.top < boxRect.top) box.scrollTop -= boxRect.top - itemRect.top + 8;
        }, 350);
        return () => window.clearTimeout(timer);
    }, [activePath, mobileOpen]);

    if (loading || !user) {
        return null;
    }

    const handleLogout = async () => {
        setMobileOpen(false);
        await logout();
        navigate('/login');
    };

    const handleNavigate = (path) => {
        setMobileOpen(false);
        navigate(path);
    };

    const rail = collapsed && !isMobile;
    const userName = user.name || user.email || '';

    const brand = (
        <div className="app-nav-brand">
            <Link
                to="/"
                className="app-nav-logo"
                aria-label="DragonZap — на главную"
                onClick={() => setMobileOpen(false)}
            >
                <img src={rail ? logoMark : logo} alt="DragonZap" />
            </Link>
            {isMobile ? (
                <Button
                    type="text"
                    className="app-nav-button"
                    icon={<CloseOutlined />}
                    aria-label="Закрыть меню"
                    onClick={() => setMobileOpen(false)}
                />
            ) : (
                <Tooltip title={rail ? 'Развернуть меню' : 'Свернуть меню'} placement="right">
                    <Button
                        type="text"
                        className="app-nav-button"
                        icon={rail ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                        aria-label={rail ? 'Развернуть меню' : 'Свернуть меню'}
                        onClick={() => toggleCollapsed(!collapsed)}
                    />
                </Tooltip>
            )}
        </div>
    );

    const content = (
        <ConfigProvider theme={MENU_THEME}>
            <div className={`app-nav${rail ? ' app-nav-rail' : ''}`}>
                {brand}
                {rail ? (
                    <Tooltip title="Найти раздел" placement="right">
                        <Button
                            type="text"
                            className="app-nav-button app-nav-rail-search"
                            icon={<SearchOutlined />}
                            aria-label="Найти раздел"
                            onClick={focusSearch}
                        />
                    </Tooltip>
                ) : (
                    <SidebarSearch
                        pages={pages}
                        recentPaths={recentPaths.filter((path) => path !== activePath)}
                        onNavigate={handleNavigate}
                        inputRef={searchRef}
                    />
                )}
                <nav className="app-nav-scroll" ref={scrollRef}>
                    <Menu
                        mode="inline"
                        theme="dark"
                        inlineIndent={16}
                        inlineCollapsed={rail}
                        items={menuItems}
                        selectedKeys={activePath ? [activePath] : []}
                        {...(rail ? {} : { openKeys: openKey ? [openKey] : [] })}
                        onOpenChange={(keys) => {
                            if (rail) return;
                            // Открыт всегда только один раздел.
                            const added = keys.find((key) => key !== openKey);
                            setManualOpen({ pathname, key: added || null });
                        }}
                        onClick={() => setMobileOpen(false)}
                    />
                </nav>
                <div className="app-nav-footer">
                    <span className="app-nav-avatar" title={userName}>
                        {userName.charAt(0).toUpperCase()}
                    </span>
                    {!rail && <span className="app-nav-user" title={userName}>{userName}</span>}
                    <Tooltip title="Выйти" placement="right">
                        <Button
                            type="text"
                            className="app-nav-button"
                            icon={<LogoutOutlined />}
                            aria-label="Выйти"
                            onClick={handleLogout}
                        />
                    </Tooltip>
                </div>
            </div>
        </ConfigProvider>
    );

    if (isMobile) {
        return (
            <>
                {!mobileOpen && (
                    <Button
                        type="primary"
                        shape="circle"
                        icon={<MenuOutlined />}
                        className="app-mobile-nav-trigger"
                        aria-label="Открыть меню"
                        onClick={() => setMobileOpen(true)}
                    />
                )}
                <Drawer
                    open={mobileOpen}
                    placement="left"
                    onClose={() => setMobileOpen(false)}
                    afterOpenChange={(isOpen) => {
                        if (isOpen && focusSearchRequested.current) {
                            focusSearchRequested.current = false;
                            searchRef.current?.focus();
                        }
                    }}
                    width={280}
                    className="app-mobile-drawer"
                    title={null}
                    closable={false}
                    aria-label="Навигация"
                >
                    {content}
                </Drawer>
            </>
        );
    }

    return (
        <Sider width={260} collapsedWidth={72} collapsed={collapsed} trigger={null} className="app-sider">
            {content}
        </Sider>
    );
};

export default Sidebar;
