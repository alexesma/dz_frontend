// Чем «Сборка Яндекс» и «Сборка WB» отличаются друг от друга.
import * as yandex from '../api/yandex';
import * as wb from '../api/wb';
import { loadYandexLabels, orderTail, yandexSheetHtml } from './yandexAssembly';
import { printImages } from './wbStickers';

export const YANDEX = {
    title: 'Сборка Яндекс',
    name: 'Маркет',
    orders: '«Яндекс Маркет» → «Заказы»',
    labelsButton: 'Ярлыки Маркета',
    labelButton: 'Ярлык',
    autoLabel: 'Сразу открывать ярлык заказа',
    runNote: 'Отбор отметится, создастся одна непроведённая реализация, и заказы подтвердятся на Маркете как собранные. Отменить подтверждение сборки нельзя.',
    batch: yandex.getYandexBatch,
    scan: yandex.scanYandexBatch,
    confirm: yandex.confirmYandexOrder,
    runs: yandex.getYandexRuns,
    run: yandex.getYandexRun,
    start: yandex.runYandexBatch,
    notFound: yandex.reportYandexNotFound,
    sheetHtml: yandexSheetHtml,
    tail: (row) => orderTail(row.posting_number),
    // preview открывает просмотр PDF на странице
    printOrder: (number, preview) => preview({
        title: `Ярлык · ${number}`,
        filename: `yandex-${number}.pdf`,
        load: () => yandex.getYandexLabels(number),
    }),
    printRun: async (rows, preview) => {
        const numbers = [...new Set(rows.filter((row) => row.assembled)
            .map((row) => row.posting_number))];
        const { files, failed } = await loadYandexLabels(numbers);
        if (files.length) {
            preview({
                title: `Ярлыки Маркета · ${files.length}`,
                filename: 'yandex-labels.pdf',
                load: async () => ({ data: files }),
            });
        }
        return failed;
    },
};

const printWb = async (numbers) => {
    const { data } = await wb.getWbStickers(numbers.map(Number));
    if (data.length) await printImages(data.map((row) => row.file));
    const found = new Set(data.map((row) => row.order_id));
    return numbers.filter((number) => !found.has(number));
};

export const WB = {
    title: 'Сборка WB',
    name: 'WB',
    // загрузка новых заданий прямо со страницы сборки
    sync: wb.syncWb,
    orders: '«Wildberries» → «Заказы»',
    labelsButton: 'Стикеры WB',
    labelButton: 'Стикер',
    autoLabel: 'Сразу печатать стикер заказа',
    runNote: 'Отбор отметится, создастся одна непроведённая реализация, а задания добавятся в поставку WB. В доставку поставку передаёте отдельно на странице «Wildberries».',
    batch: wb.getWbBatch,
    scan: wb.scanWbBatch,
    confirm: wb.confirmWbOrder,
    runs: wb.getWbRuns,
    run: wb.getWbRun,
    start: wb.runWbBatch,
    notFound: wb.reportWbNotFound,
    sheetHtml: (rows) => yandexSheetHtml(rows, {
        title: 'Лист сборки Wildberries', market: 'WB', tailTitle: 'Стикер',
        tail: (row) => row.sticker?.split(' ').pop() || '—',
    }),
    tail: (row) => row.posting_number.slice(-4),
    printOrder: (number) => printWb([number]),
    printRun: (rows) => printWb([...new Set(rows.map((row) => row.posting_number))]),
};
