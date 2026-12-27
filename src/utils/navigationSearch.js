// Поиск по разделам меню: понимает неверную раскладку, окончания слов
// и отличает артикул от названия страницы.

const LATIN_KEYS = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const CYRILLIC_KEYS = 'йцукенгшщзхъфывапролджэячсмитьбюё';

export const normalizeSearch = (value) => String(value || '')
    .toLocaleLowerCase('ru-RU')
    .replaceAll('ё', 'е')
    .trim();

const convertLayout = (value, from, to) => Array.from(value, (char) => {
    const index = from.indexOf(char);
    return index === -1 ? char : to[index];
}).join('');

// Запрос как набран и в другой раскладке: «pfrfps» → «заказы», «щящт» → «ozon».
const queryVariants = (query) => {
    const raw = String(query || '').toLocaleLowerCase('ru-RU').trim();
    return Array.from(new Set([
        raw,
        convertLayout(raw, LATIN_KEYS, CYRILLIC_KEYS),
        convertLayout(raw, CYRILLIC_KEYS, LATIN_KEYS),
    ].map(normalizeSearch))).filter(Boolean);
};

// Слово и его основы без окончания: «клиенты» найдёт «клиент».
const tokenForms = (token) => {
    const forms = [token];
    if (token.length >= 5) forms.push(token.slice(0, -1));
    if (token.length >= 7) forms.push(token.slice(0, -2));
    return forms;
};

const startsWord = (text, part) => text.startsWith(part) || text.includes(` ${part}`);

const scoreToken = (token, title, keywords, section) => {
    const forms = tokenForms(token);
    for (let index = 0; index < forms.length; index += 1) {
        const form = forms[index];
        const penalty = index * 5;
        if (startsWord(title, form)) return 100 - penalty;
        if (form.length >= 3 && title.includes(form)) return 70 - penalty;
        if (startsWord(section, form)) return 45 - penalty;
        if (startsWord(keywords, form)) return 40 - penalty;
        if (form.length >= 3 && keywords.includes(form)) return 20 - penalty;
    }
    return 0;
};

const scorePage = (page, query) => {
    const title = normalizeSearch(page.title);
    const keywords = normalizeSearch(page.keywords);
    const section = normalizeSearch(page.section);
    let total = 0;
    for (const token of query.split(/\s+/)) {
        const score = scoreToken(token, title, keywords, section);
        if (!score) return 0;
        total += score;
    }
    if (title === query) total += 100;
    else if (title.startsWith(query)) total += 50;
    // Страницы, которых нет в меню, уступают основным разделам.
    return page.hidden ? Math.max(1, total - 60) : total;
};

export const searchPages = (pages, query, limit = 12) => {
    const variants = queryVariants(query);
    if (!variants.length) return [];
    return pages
        .map((page, order) => {
            // Набранное как есть важнее догадки про раскладку.
            const score = variants.reduce((best, variant, index) => {
                const value = scorePage(page, variant);
                return value ? Math.max(best, value - (index ? 10 : 0)) : best;
            }, 0);
            return { page, order, score };
        })
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score || a.order - b.order)
        .slice(0, limit)
        .map((entry) => entry.page);
};

// Артикул: латиница и цифры, не меньше трёх цифр («48157-60050», «MN101»).
export const looksLikeArticle = (query) => {
    const value = String(query || '').trim();
    return value.length >= 4
        && /^[a-z0-9][a-z0-9 \-./]*$/i.test(value)
        && value.replace(/\D/g, '').length >= 3;
};

// Части названия для подсветки найденного: [{ text, match }].
export const highlightParts = (title, query) => {
    const haystack = normalizeSearch(title);
    const marked = new Array(title.length).fill(false);
    queryVariants(query).forEach((variant) => {
        variant.split(/\s+/).forEach((token) => {
            const form = tokenForms(token).find((part) => haystack.includes(part));
            if (!form) return;
            const start = haystack.indexOf(form);
            marked.fill(true, start, start + form.length);
        });
    });
    return Array.from(title).reduce((parts, char, index) => {
        const last = parts[parts.length - 1];
        if (last && last.match === marked[index]) last.text += char;
        else parts.push({ text: char, match: marked[index] });
        return parts;
    }, []);
};
