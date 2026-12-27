import React, { useMemo, useState } from 'react';
import { AutoComplete } from 'antd';
import { BarcodeOutlined, SearchOutlined } from '@ant-design/icons';
import { highlightParts, looksLikeArticle, searchPages } from '../utils/navigationSearch';

const SHORTCUT = /mac|iphone|ipad/i.test(navigator.platform) ? '⌘K' : 'Ctrl K';

const pageOption = (page, query) => ({
    value: page.path,
    label: (
        <div className="app-nav-option">
            <span>
                {highlightParts(page.title, query).map((part, index) => (
                    part.match
                        ? <mark key={index}>{part.text}</mark>
                        : <React.Fragment key={index}>{part.text}</React.Fragment>
                ))}
            </span>
            <span>{page.section}</span>
        </div>
    ),
});

const articleOption = (article) => ({
    value: `/autoparts/offers?oem=${encodeURIComponent(article)}&auto=1`,
    label: (
        <div className="app-nav-option">
            <span><BarcodeOutlined /> Найти артикул <b>{article}</b></span>
        </div>
    ),
});

// Поле «Найти раздел…». Пустое — подсказывает недавние страницы,
// с текстом — страницы, а похожее на артикул отправляет в поиск по артикулу.
const SidebarSearch = ({ pages, recentPaths, onNavigate, inputRef }) => {
    const [query, setQuery] = useState('');
    const [open, setOpen] = useState(false);

    const options = useMemo(() => {
        const text = query.trim();
        if (!text) {
            const recent = recentPaths
                .map((path) => pages.find((page) => page.path === path))
                .filter(Boolean);
            const suggested = recent.length ? recent : pages.filter((page) => !page.section);
            return [{
                label: recent.length ? 'Недавние' : 'Часто нужны',
                options: suggested.map((page) => pageOption(page, '')),
            }];
        }
        const found = searchPages(pages, text).map((page) => pageOption(page, text));
        if (!looksLikeArticle(text)) return found;
        return [articleOption(text), ...found];
    }, [pages, query, recentPaths]);

    const select = (path) => {
        setQuery('');
        setOpen(false);
        inputRef.current?.blur();
        onNavigate(path);
    };

    return (
        <div className="app-nav-search">
            <SearchOutlined className="app-nav-search-icon" />
            <AutoComplete
                ref={inputRef}
                value={query}
                open={open}
                options={options}
                defaultActiveFirstOption
                filterOption={false}
                popupMatchSelectWidth={330}
                listHeight={420}
                classNames={{ popup: { root: 'app-nav-popup' } }}
                placeholder="Найти раздел…"
                notFoundContent={query.trim() ? 'Ничего не найдено' : null}
                onChange={(value) => setQuery(value || '')}
                onSelect={select}
                onOpenChange={setOpen}
                // Подсказки видны сразу, ещё до ввода текста.
                onFocus={() => setOpen(true)}
                onBlur={() => setOpen(false)}
                onClick={() => setOpen(true)}
                onInputKeyDown={(event) => {
                    if (event.key === 'Escape') {
                        setQuery('');
                        inputRef.current?.blur();
                    }
                }}
                aria-label="Поиск по разделам"
            />
            {!query && <kbd className="app-nav-search-key">{SHORTCUT}</kbd>}
        </div>
    );
};

export default SidebarSearch;
