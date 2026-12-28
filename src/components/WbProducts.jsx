import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert, Button, Checkbox, Input, InputNumber, Modal, Popconfirm, Select, Space, Table,
    Typography, message,
} from 'antd';
import {
    getWbOffers, getWbPriceTask, getWbStockSources, getWbStockWarehouses, loadWbOffers,
    saveWbStockSettings, sendWbPrices, sendWbStocks,
} from '../api/wb';
import { LinkOffer } from './WbPage';
import { fail } from './yandexCommon';

const money = (value) => (value == null ? '—' : `${value.toLocaleString('ru-RU')} ₽`);
const discounted = (price, discount) => (price == null ? null
    : Math.round(price * (100 - (discount || 0)) / 100));

const StockSource = ({ status, onSaved }) => {
    const [sources, setSources] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [warehouse, setWarehouse] = useState(status.stock_warehouse_id || undefined);
    const [mode, setMode] = useState(status.stock_mode || 'pricelist');
    const [config, setConfig] = useState(status.stock_config_id || undefined);
    const [auto, setAuto] = useState(status.auto_stock);

    useEffect(() => {
        getWbStockSources().then(({ data }) => setSources(data)).catch(fail);
        getWbStockWarehouses().then(({ data }) => setWarehouses(data)).catch(fail);
    }, []);

    const save = async () => {
        try {
            await saveWbStockSettings({
                warehouse_id: warehouse, mode, auto,
                config_id: mode === 'pricelist' ? config : null,
            });
            message.success('Настройки остатков сохранены');
            onSaved();
        } catch (error) {
            await fail(error);
        }
    };

    return (
        <Space wrap>
            <Typography.Text>Склад на WB</Typography.Text>
            <Select value={warehouse} onChange={setWarehouse} style={{ width: 220 }}
                placeholder="Выберите склад"
                options={warehouses.map((item) => ({ value: item.id, label: item.name }))} />
            <Typography.Text>остатки брать из</Typography.Text>
            <Select value={mode} onChange={setMode} style={{ width: 150 }} options={[
                { value: 'pricelist', label: 'нашего прайса' },
                { value: 'warehouse', label: 'склада' },
            ]} />
            {mode === 'pricelist' && <Select showSearch optionFilterProp="label" value={config}
                onChange={setConfig} placeholder="Выберите прайс" style={{ width: 300 }}
                options={sources.map((item) => ({
                    value: item.id, label: `${item.provider} · ${item.name || `прайс ${item.id}`}`,
                }))} />}
            <Checkbox checked={auto} onChange={(event) => setAuto(event.target.checked)}>
                передавать самим каждые 30 минут
            </Checkbox>
            <Button disabled={!warehouse} onClick={save}>Сохранить</Button>
        </Space>
    );
};

const WbProducts = ({ status, reload }) => {
    const [data, setData] = useState({ items: [], total: 0 });
    const [filters, setFilters] = useState({ page: 1 });
    const [selected, setSelected] = useState([]);
    const [markup, setMarkup] = useState(null);
    const [draft, setDraft] = useState(null);
    const [task, setTask] = useState(null);
    const [busy, setBusy] = useState('');
    const [article, setArticle] = useState(null);

    const load = useCallback(async () => {
        setBusy('table');
        try {
            setData((await getWbOffers(filters)).data);
            setSelected([]);
        } catch (error) {
            await fail(error);
        } finally {
            setBusy('');
        }
    }, [filters]);
    useEffect(() => { load(); }, [load]);

    const run = async (name, request, done) => {
        setBusy(name);
        try {
            const { data: result } = await request();
            done(result);
            setDraft(null);
            await load();
        } catch (error) {
            await fail(error);
        } finally {
            setBusy('');
        }
    };

    // Покупатель должен увидеть «наша оптовая + наценка», скидку WB не трогаем.
    const preparePrices = () => {
        const rows = new Map();
        data.items.filter((row) => selected.includes(row.chrt_id) && row.our_price)
            .forEach((row) => {
                const target = row.our_price * (1 + markup / 100);
                rows.set(row.nm_id, {
                    ...row, next: Math.ceil(target / (1 - (row.discount || 0) / 100)),
                });
            });
        if (!rows.size) {
            message.warning('У выбранных товаров нет нашей оптовой цены');
            return;
        }
        setDraft([...rows.values()]);
    };

    const checkTask = async () => {
        try {
            const { data: result } = await getWbPriceTask(task);
            const text = { 3: 'все цены приняты', 4: 'загрузка отменена',
                5: 'часть цен отклонена', 6: 'все цены отклонены' }[result.status];
            message.info(text ? `WB: ${text}${result.total != null
                ? ` (${result.accepted} из ${result.total})` : ''}` : 'WB ещё обрабатывает цены', 8);
        } catch (error) {
            await fail(error);
        }
    };

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <StockSource status={status} onSaved={() => { reload(); load(); }} />
            {data.warning && <Alert type="warning" showIcon message={data.warning} />}
            <Space wrap>
                <Button loading={busy === 'load'} onClick={() => run('load', loadWbOffers, (result) => {
                    message.success(`Товаров: ${result.loaded}, сопоставлено: ${result.linked}`);
                    if (result.warning) message.warning(result.warning, 8);
                })}>Загрузить товары из WB</Button>
                <Popconfirm title="Передать остатки всех сопоставленных товаров на WB?"
                    okText="Передать" cancelText="Отмена"
                    onConfirm={() => run('stocks', sendWbStocks,
                        (result) => message.success(`Передано: ${result.sent}`))}>
                    <Button type="primary" loading={busy === 'stocks'}>Передать остатки</Button>
                </Popconfirm>
                <Input.Search allowClear placeholder="Артикул или название" style={{ width: 240 }}
                    onSearch={(q) => setFilters((old) => ({ ...old, q: q || undefined, page: 1 }))} />
                <Checkbox onChange={(event) => setFilters((old) => ({
                    ...old, unlinked: event.target.checked || undefined, page: 1,
                }))}>только без карточки</Checkbox>
            </Space>
            <Space wrap>
                <Typography.Text>Отмечено: {selected.length}. Цена для покупателя = наша оптовая +</Typography.Text>
                <InputNumber min={0} max={1000} value={markup} onChange={setMarkup}
                    addonAfter="%" style={{ width: 120 }} />
                <Button disabled={!selected.length || markup == null} onClick={preparePrices}>
                    Проверить новые цены</Button>
                {task && <Button type="link" onClick={checkTask}>Проверить, приняты ли цены</Button>}
            </Space>
            <Table size="small" rowKey="chrt_id" tableLayout="fixed" dataSource={data.items}
                loading={busy === 'table'}
                rowSelection={{ selectedRowKeys: selected, onChange: setSelected, columnWidth: 40 }}
                pagination={{
                    current: filters.page, pageSize: 50, total: data.total, showSizeChanger: false,
                    hideOnSinglePage: true,
                    onChange: (page) => setFilters((old) => ({ ...old, page })),
                }}
                columns={[
                    { title: 'Товар', render: (_, row) => (
                        <div style={{ overflowWrap: 'anywhere' }}>
                            {row.article}{row.size && row.size !== '0' ? ` · размер ${row.size}` : ''}
                            <div><Typography.Text type="secondary">{row.name}</Typography.Text></div>
                            {row.part ? <Typography.Text type="secondary">→ {row.part}</Typography.Text>
                                : <Button size="small" onClick={() => setArticle(row.article)}>
                                    Сопоставить</Button>}
                            {row.error && <div><Typography.Text type="danger">{row.error}</Typography.Text></div>}
                        </div>
                    ) },
                    { title: 'Остаток у нас', width: 110, render: (_, row) => row.stock ?? '—' },
                    { title: 'На WB передано', width: 120, render: (_, row) => row.sent_stock ?? '—' },
                    { title: 'Наша оптовая', width: 120, render: (_, row) => money(row.our_price) },
                    { title: 'Цена на WB', width: 160, render: (_, row) => <>
                        {money(discounted(row.price, row.discount))}
                        {row.discount ? <div><Typography.Text type="secondary">
                            {money(row.price)} − {row.discount}%</Typography.Text></div> : null}
                    </> },
                ]} />
            {article && <LinkOffer article={article} onClose={() => setArticle(null)}
                onDone={() => { setArticle(null); load(); }} />}
            <Modal open={!!draft} width={640} title="Новые цены на WB" okText="Отправить цены"
                cancelText="Отмена" confirmLoading={busy === 'prices'} onCancel={() => setDraft(null)}
                onOk={() => run('prices',
                    () => sendWbPrices(draft.map((row) => ({ nm_id: row.nm_id, price: row.next }))),
                    (result) => {
                        setTask(result.task_id);
                        message.success(`Отправлено: ${result.sent}. WB обрабатывает цены`);
                    })}>
                <Table size="small" rowKey="nm_id" tableLayout="fixed" dataSource={draft || []}
                    pagination={false} scroll={{ y: 360 }}
                    columns={[
                        { title: 'Артикул', dataIndex: 'article', ellipsis: true },
                        { title: 'Сейчас', width: 110,
                            render: (_, row) => money(discounted(row.price, row.discount)) },
                        { title: 'Увидит покупатель', width: 130,
                            render: (_, row) => money(discounted(row.next, row.discount)) },
                        { title: 'До скидки', width: 140,
                            render: (_, row) => `${money(row.next)} (−${row.discount || 0}%)` },
                    ]} />
            </Modal>
        </Space>
    );
};

export default WbProducts;
