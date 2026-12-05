export const VAT_OPTIONS = [
    { value: 22, label: '22%' },
    { value: 20, label: '20%' },
    { value: 10, label: '10%' },
    { value: 0, label: 'Без НДС (0%)' },
];

export const formatVatRate = (value) => {
    if (value == null || value === '') return '—';
    const num = Number(value);
    return num === 0 ? 'Без НДС' : `${num}%`;
};
