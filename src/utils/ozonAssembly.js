import { getOzonBatchLabel } from '../api/ozon';
import { escapeHtml } from './labelPrint';

// Крупные цифры этикетки («ii5027926 6972» → 6972) берём из самого PDF Ozon.
export const labelTail = (text) => text.match(/\d{5,}\s*(\d{4})(?!\d)/)?.[1] || '';

async function readTail(blob) {
    const [pdfjs, worker] = await Promise.all([
        import('pdfjs-dist/legacy/build/pdf.mjs'),
        import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const task = pdfjs.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false });
    try {
        const page = await (await task.promise).getPage(1);
        const { items } = await page.getTextContent();
        return labelTail(items.map((item) => item.str).join(' '));
    } finally {
        await task.destroy();
    }
}

// Этикетка есть только у собранных в Ozon отправлений. По четыре запроса
// сразу, чтобы не упереться в ограничения Ozon.
export async function loadOzonLabels(numbers, attempts = 1) {
    const found = new Map();
    const failed = [];
    const queue = [...numbers];
    await Promise.all([1, 2, 3, 4].map(async () => {
        while (queue.length) {
            const number = queue.shift();
            for (let attempt = 1; attempt <= attempts; attempt += 1) {
                try {
                    const { data } = await getOzonBatchLabel(number);
                    found.set(number, { blob: data, tail: await readTail(data).catch(() => '') });
                    break;
                } catch {
                    if (attempt === attempts) failed.push(number);
                    else await new Promise((resolve) => setTimeout(resolve, 3000));
                }
            }
        }
    }));
    return { found, failed };
}

export function pickSheetHtml(rows, labels) {
    const body = rows.map((row) => `<tr>
        <td>${escapeHtml(row.posting_number)}</td>
        <td>${row.image ? `<img src="${escapeHtml(row.image)}" alt="">` : ''}</td>
        <td>${escapeHtml(row.name)}</td>
        <td>${escapeHtml(row.offer_id)}<div class="article">${escapeHtml(row.article)}</div></td>
        <td class="big">${row.quantity}</td>
        <td class="place">${escapeHtml(row.place || '—')}</td>
        <td class="tail">${escapeHtml(labels.get(row.posting_number)?.tail || '')}</td></tr>`).join('');
    return `<!doctype html><meta charset="utf-8"><title>Лист сборки Ozon</title>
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
        <h3>Лист сборки Ozon · ${new Date().toLocaleString('ru-RU')}</h3>
        <table><thead><tr><th>Отправление</th><th>Фото</th><th>Наименование Ozon</th>
        <th>Артикул Ozon / собираем</th><th>Кол-во</th><th>Место</th><th>4 цифры</th></tr></thead>
        <tbody>${body}</tbody></table>
        <script>window.onload = () => { window.focus(); window.print(); };</script>`;
}
