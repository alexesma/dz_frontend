export const STORAGE_KEY = 'dz_winter_theme';

const inSeason = () => {
    const now = new Date();
    const month = now.getMonth();
    return month === 11 || (month === 0 && now.getDate() <= 14);
};

export const readEnabled = () => {
    try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved === 'on') return true;
        if (saved === 'off') return false;
    } catch {
        // localStorage может быть недоступен — работаем по сезону
    }
    return inSeason();
};
