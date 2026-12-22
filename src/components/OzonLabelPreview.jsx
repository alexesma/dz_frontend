import { useEffect, useState } from 'react';
import { Alert, Button, Modal, Space, Spin } from 'antd';
import { DownloadOutlined, PrinterOutlined } from '@ant-design/icons';

function printPages(pages) {
    const frame = document.createElement('iframe');
    frame.title = 'Печать этикеток Ozon';
    frame.setAttribute('aria-hidden', 'true');
    Object.assign(frame.style, { position: 'fixed', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' });
    document.body.append(frame);
    const remove = () => frame.remove();

    return (async () => {
        const doc = frame.contentDocument;
        const style = doc.createElement('style');
        style.textContent = [
            'html,body{margin:0;padding:0} img{display:block;break-inside:avoid} img+img{break-before:page}',
            ...pages.map((page, i) => `@page label${i}{size:${page.width}pt ${page.height}pt;margin:0}
                .label${i}{page:label${i};width:${page.width}pt;height:${page.height}pt}`),
        ].join('\n');
        doc.head.append(style);
        const images = pages.map((page, i) => {
            const img = doc.createElement('img');
            img.className = `label${i}`;
            img.src = page.url;
            doc.body.append(img);
            return img.decode();
        });
        await Promise.all(images);
        frame.contentWindow.addEventListener('afterprint', remove, { once: true });
        frame.contentWindow.focus();
        frame.contentWindow.print();
    })().catch((error) => { remove(); throw error; });
}

export default function OzonLabelPreview({ selection, onClose }) {
    const [pages, setPages] = useState([]);
    const [pdfUrl, setPdfUrl] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [printing, setPrinting] = useState(false);

    useEffect(() => {
        let active = true;
        let documentTask;
        const urls = [];
        const objectUrl = (blob) => {
            const url = URL.createObjectURL(blob);
            urls.push(url);
            return url;
        };

        async function render() {
            const { data } = await selection.load();
            if (!active) return;
            // несколько отправлений печатаются одним заданием
            const files = Array.isArray(data) ? data : [data];
            if (files.length === 1) setPdfUrl(objectUrl(files[0]));
            const [pdfjs, worker] = await Promise.all([
                // legacy-сборка: обычная требует самых свежих функций браузера.
                import('pdfjs-dist/legacy/build/pdf.mjs'),
                import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
            ]);
            if (!active) return;
            pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
            const rendered = [];
            for (const file of files) {
                if (!active) return;
                const bytes = await file.arrayBuffer();
                if (!active) return;
                documentTask = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
                const pdf = await documentTask.promise;
                for (let number = 1; number <= pdf.numPages && active; number += 1) {
                    const page = await pdf.getPage(number);
                    const { width, height } = page.getViewport({ scale: 1 });
                    const viewport = page.getViewport({ scale: 4 });
                    const canvas = document.createElement('canvas');
                    canvas.width = Math.ceil(viewport.width);
                    canvas.height = Math.ceil(viewport.height);
                    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
                    const image = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
                    canvas.width = 0;
                    canvas.height = 0;
                    page.cleanup();
                    if (!active) return;
                    if (!image) throw new Error('Не удалось подготовить изображение этикетки.');
                    rendered.push({ width, height, url: objectUrl(image) });
                }
            }
            if (active) setPages(rendered);
        }

        render().catch((err) => {
            console.error('Ozon label preview failed', err);
            if (active) {
                setError(err.response?.data?.detail
                    || `Не удалось подготовить этикетку к печати. ${err.message || err}`);
            }
        }).finally(() => {
            if (active) setLoading(false);
        });

        return () => {
            active = false;
            documentTask?.destroy().catch(() => {});
            urls.forEach((url) => URL.revokeObjectURL(url));
        };
    }, [selection]);

    async function print() {
        setPrinting(true);
        try {
            await printPages(pages);
        } catch {
            setError('Не удалось открыть диалог печати. Можно скачать PDF и распечатать его.');
        } finally {
            setPrinting(false);
        }
    }

    return <Modal open width="min(720px, 96vw)" title={selection.title} onCancel={onClose}
        footer={[
            <Button key="close" onClick={onClose}>Закрыть</Button>,
            <Button key="download" icon={<DownloadOutlined />} href={pdfUrl || undefined}
                disabled={!pdfUrl} download={selection.filename}>Скачать PDF</Button>,
            <Button key="print" icon={<PrinterOutlined />} type="primary" loading={printing}
                disabled={!pages.length} onClick={print}>Печать</Button>,
        ]}>
        {error && <Alert showIcon type="error" message={error} />}
        {loading && <Space style={{ padding: 18 }}><Spin /> Подготавливаем этикетки</Space>}
        {pages.length > 0 && <div className="ozon-label-pages">
            {pages.map((page, i) => <img src={page.url} key={page.url}
                width={Math.ceil(page.width * 4 / 3)} alt={`Этикетка ${i + 1}`} />)}
        </div>}
    </Modal>;
}
