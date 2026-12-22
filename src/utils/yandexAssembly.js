import { getYandexLabels } from '../api/yandex';
import { escapeHtml } from './labelPrint';

// Крупные цифры для сверки — конец номера заказа, он же напечатан на ярлыке.
export const orderTail = (number) => String(number).slice(-4);

export async function loadYandexLabels(numbers) {
    const files = [];
    const failed = [];
    const queue = [...numbers];
    await Promise.all([1, 2, 3, 4].map(async () => {
        while (queue.length) {
            const number = queue.shift();
            try {
                const { data } = await getYandexLabels(number);
                files.push({ number, data });
            } catch {
                failed.push(number);
            }
        }
    }));
    files.sort((a, b) => numbers.indexOf(a.number) - numbers.indexOf(b.number));
    return { files: files.map((file) => file.data), failed };
}

export function yandexSheetHtml(rows) {
    const body = rows.map((row) => `<tr>
        <td>${escapeHtml(row.posting_number)}</td>
        <td>${row.image ? `<img src="${escapeHtml(row.image)}" alt="">` : ''}</td>
        <td>${escapeHtml(row.name)}</td>
        <td>${escapeHtml(row.offer_id)}<div class="article">${escapeHtml(row.article)}</div></td>
        <td class="big">${row.quantity}</td>
        <td class="place">${escapeHtml(row.place || '—')}</td>
        <td class="tail">${escapeHtml(orderTail(row.posting_number))}</td></tr>`).join('');
    return `<!doctype html><meta charset="utf-8"><title>Лист сборки Яндекс</title>
        <style>
            @page { size: A4 landscape; margin: 8mm; }
            body { font-family: Arial, sans-serif; margin: 0; }
            table { width: 100%; border-collapse: collapse; font-size: 10pt; }
            th, td { border: 1px solid #000; padding: 3px 5px; text-align: left; vertical-align: middle; }
            thead { display: table-header-group; }
            tr { break-inside: avoid; }
            img { width: 22mm; height: 22mm; object-fit: contain; }
            .article { font-weight: 700; font-size: 12pt; margin-top: 3px; }
            .big { font-size: 16pt; font-weight: 700; text-align: center; }
            .place { font-weight: 700; }
            .tail { font-size: 22pt; font-weight: 700; text-align: center; white-space: nowrap; }
        </style>
        <h3>Лист сборки Яндекс Маркет · ${new Date().toLocaleString('ru-RU')}</h3>
        <table><thead><tr><th>Заказ</th><th>Фото</th><th>Наименование на Маркете</th>
        <th>Артикул Маркета / собираем</th><th>Кол-во</th><th>Место</th><th>4 цифры</th></tr></thead>
        <tbody>${body}</tbody></table>
        <script>window.onload = () => { window.focus(); window.print(); };</script>`;
}
