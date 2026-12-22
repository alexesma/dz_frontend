import { escapeHtml } from './labelPrint';

// Стикеры WB приходят готовыми картинками 58×40 мм: по одной на страницу.
export function printImages(files, size = '58mm 40mm') {
    const frame = document.createElement('iframe');
    frame.title = 'Печать стикеров Wildberries';
    Object.assign(frame.style, { position: 'fixed', width: '1px', height: '1px', opacity: '0' });
    document.body.append(frame);
    const doc = frame.contentDocument;
    doc.open();
    doc.write(`<!doctype html><meta charset="utf-8"><style>
        @page { size: ${escapeHtml(size)}; margin: 0; }
        html, body { margin: 0; padding: 0; }
        img { display: block; width: 100%; break-inside: avoid; }
        img + img { break-before: page; }
    </style>${files.map((file) => `<img src="data:image/png;base64,${escapeHtml(file)}">`).join('')}`);
    doc.close();
    return Promise.all([...doc.images].map((image) => image.decode())).then(() => {
        frame.contentWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
        frame.contentWindow.focus();
        frame.contentWindow.print();
    }).catch((error) => {
        frame.remove();
        throw error;
    });
}
