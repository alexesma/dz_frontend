import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert, Button, Checkbox, Input, InputNumber, Modal, Popconfirm, Select, Space, Table,
    Typography, message,
} from 'antd';
import {
    getYandexOffers, getYandexStockSources, loadYandexOffers, saveYandexStockSettings,
    sendYandexPrices, sendYandexStocks,
} from '../api/yandex';
import LinkOffer from './YandexLinkOffer';
import { fail } from './yandexCommon';

const money = (value) => (value == null ? '—' : `${value.toLocaleString('ru-RU')} ₽`);

const StockSource = ({ status, onSaved }) => {
    const [sources, setSources] = useState([]);
    const [mode, setMode] = useState(status.stock_mode || 'pricelist');
    const [config, setConfig] = useState(status.stock_config_id || undefined);
    const [auto, setAuto] = useState(status.auto_stock);

    useEffect(() => {
        getYandexStockSources().then(({ data }) => setSources(data)).catch(fail);
    }, []);

    const save = async () => {
        try {
            await saveYandexStockSettings({
                mode, auto, config_id: mode === 'pricelist' ? config : null,
            });
            message.success('Источник остатков сохранён');
            onSaved();
        } catch (error) {
            await fail(error);
        }
    };

    return (
        <Space wrap>
            <Typography.Text>Остатки брать из</Typography.Text>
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
            <Button onClick={save}>Сохранить</Button>
        </Space>
    );
};

const YandexProducts = ({ status, reload }) => {
    const [data, setData] = useState({ items: [], total: 0 });
    const [filters, setFilters] = useState({ page: 1 });
    const [selected, setSelected] = useState([]);
    const [markup, setMarkup] = useState(null);
    const [draft, setDraft] = useState(null);
    const [busy, setBusy] = useState('');
    const [offer, setOffer] = useState(null);

    const load = useCallback(async () => {
        setBusy('table');
        try {
            setData((await getYandexOffers(filters)).data);
            setSelected([]);
        } catch (error) {
            await fail(error);
        } finally {
            setBusy('');
        }
    }, [filters]);
    useEffect(() => { load(); }, [load]);

    const run = async (name, request, text) => {
        setBusy(name);
        try {
            const { data: result } = await request();
            message.success(text(result));
            setDraft(null);
            await load();
        } catch (error) {
            await fail(error);
        } finally {
            setBusy('');
        }
    };

    // Цены не меняются без просмотра: сначала показываем, что именно уйдёт.
    const preparePrices = () => {
        const rows = data.items.filter((row) => selected.includes(row.offer_id) && row.our_price);
        if (!rows.length) {
            message.warning('У выбранных товаров нет нашей оптовой цены');
            return;
        }
        setDraft(rows.map((row) => ({
            ...row, price: Math.ceil(row.our_price * (1 + markup / 100)),
        })));
    };

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <StockSource status={status} onSaved={() => { reload(); load(); }} />
            {data.warning && <Alert type="warning" showIcon message={data.warning} />}
            <Space wrap>
                <Button loading={busy === 'load'} onClick={() => run('load', loadYandexOffers,
                    (result) => `Товаров: ${result.loaded}, сопоставлено: ${result.linked}`)}>
                    Загрузить товары из Маркета</Button>
                <Popconfirm title="Передать остатки всех сопоставленных товаров на Маркет?"
                    okText="Передать" cancelText="Отмена"
                    onConfirm={() => run('stocks', sendYandexStocks, (result) => (
                        `Передано: ${result.sent}`
                        + (result.rejected ? `, отклонено: ${result.rejected}` : '')))}>
                    <Button type="primary" loading={busy === 'stocks'}>Передать остатки</Button>
                </Popconfirm>
                <Input.Search allowClear placeholder="Артикул или название" style={{ width: 240 }}
                    onSearch={(q) => setFilters((old) => ({ ...old, q: q || undefined, page: 1 }))} />
                <Checkbox onChange={(event) => setFilters((old) => ({
                    ...old, unlinked: event.target.checked || undefined, page: 1,
                }))}>только без карточки</Checkbox>
            </Space>
            <Space wrap>
                <Typography.Text>Отмечено: {selected.length}. Цена = наша оптовая +</Typography.Text>
                <InputNumber min={0} max={1000} value={markup} onChange={setMarkup}
                    addonAfter="%" style={{ width: 120 }} />
                <Button disabled={!selected.length || markup == null} onClick={preparePrices}>
                    Проверить новые цены</Button>
            </Space>
            <Table size="small" rowKey="offer_id" tableLayout="fixed" dataSource={data.items}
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
                            {row.offer_id}
                            <div><Typography.Text type="secondary">{row.name}</Typography.Text></div>
                            {row.part ? <Typography.Text type="secondary">→ {row.part}</Typography.Text>
                                : <Button size="small" onClick={() => setOffer(row.offer_id)}>
                                    Сопоставить</Button>}
                            {row.error && <div><Typography.Text type="danger">{row.error}</Typography.Text></div>}
                        </div>
                    ) },
                    { title: 'Остаток у нас', width: 110, render: (_, row) => row.stock ?? '—' },
                    { title: 'На Маркет передано', width: 120, render: (_, row) => row.sent_stock ?? '—' },
                    { title: 'Наша оптовая', width: 120, render: (_, row) => money(row.our_price) },
                    { title: 'Цена на Маркете', width: 130, render: (_, row) => money(row.market_price) },
                ]} />
            {offer && <LinkOffer offer={offer} onClose={() => setOffer(null)}
                onDone={() => { setOffer(null); load(); }} />}
            <Modal open={!!draft} width={640} title="Новые цены на Маркете" okText="Отправить цены"
                cancelText="Отмена" confirmLoading={busy === 'prices'} onCancel={() => setDraft(null)}
                onOk={() => run('prices',
                    () => sendYandexPrices(draft.map((row) => ({ offer_id: row.offer_id, price: row.price }))),
                    (result) => `Отправлено: ${result.sent}`
                        + (result.rejected ? `, отклонено: ${result.rejected}` : ''))}>
                <Table size="small" rowKey="offer_id" tableLayout="fixed" dataSource={draft || []}
                    pagination={false} scroll={{ y: 360 }}
                    columns={[
                        { title: 'Артикул', dataIndex: 'offer_id', ellipsis: true },
                        { title: 'Сейчас', width: 120, render: (_, row) => money(row.market_price) },
                        { title: 'Будет', width: 120, render: (_, row) => money(row.price) },
                    ]} />
            </Modal>
        </Space>
    );
};

export default YandexProducts;
