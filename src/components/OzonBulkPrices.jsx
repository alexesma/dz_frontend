import { useEffect, useState } from 'react';
import { Alert, Button, Modal, Select, Space, Table, Tag } from 'antd';
import dayjs from 'dayjs';
import { getOzonPriceSources, previewOzonPrices, publishOzonPrices } from '../api/ozon';

const statuses = {
    ready: ['Готово к отправке', 'blue'],
    unchanged: ['Цена совпадает'],
    unmapped: ['Нет привязки', 'orange'],
    ambiguous: ['В прайсе несколько цен', 'orange'],
    no_source_price: ['В источнике нет цены', 'orange'],
    unavailable: ['Цена Ozon в рублях недоступна', 'orange'],
};

function problem(error) {
    const detail = error.response?.data?.detail;
    return typeof detail === 'string' ? detail : 'Результат операции неизвестен. Обновите предпросмотр.';
}

export default function OzonBulkPrices({ offers, writesEnabled, onClose }) {
    const [sources, setSources] = useState([]);
    const [source, setSource] = useState();
    const [loading, setLoading] = useState(true);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState(null);
    const [rows, setRows] = useState([]);
    const [selected, setSelected] = useState([]);
    const [results, setResults] = useState(null);

    useEffect(() => {
        let active = true;
        getOzonPriceSources().then(({ data }) => {
            if (active) setSources(data);
        }).catch((failure) => {
            if (active) setError(problem(failure));
        }).finally(() => {
            if (active) setLoading(false);
        });
        return () => { active = false; };
    }, []);

    function resetPreview() {
        setRows([]);
        setSelected([]);
        setResults(null);
        setError(null);
    }

    async function preview() {
        setPending(true);
        resetPreview();
        try {
            const { data } = await previewOzonPrices({
                pricelist_id: source === 'local' ? null : source, offer_ids: offers,
            });
            setRows(data);
            setSelected(data.filter((row) => row.status === 'ready').map((row) => row.offer_id));
        } catch (failure) {
            setError(problem(failure));
        } finally {
            setPending(false);
        }
    }

    async function publish() {
        setPending(true);
        setError(null);
        try {
            const items = rows.filter((row) => selected.includes(row.offer_id)).map(
                ({ offer_id, current_price, new_price }) => ({ offer_id, current_price, new_price }),
            );
            const { data } = await publishOzonPrices({
                pricelist_id: source === 'local' ? null : source, items,
            });
            setResults(Object.fromEntries(data.map((row) => [row.offer_id, row])));
        } catch (failure) {
            setError(problem(failure));
            setRows([]);
        } finally {
            setSelected([]);
            setPending(false);
        }
    }

    return <Modal open width={880} title="Массовое обновление цен Ozon" onCancel={onClose}
        closable={!pending} maskClosable={!pending} keyboard={!pending} footer={[
            <Button key="close" disabled={pending} onClick={onClose}>Закрыть</Button>,
            <Button key="publish" type="primary" loading={pending}
                disabled={!writesEnabled || !selected.length || Boolean(results)} onClick={publish}>
                Отправить выбранные ({selected.length})
            </Button>,
        ]}>
        <Space direction="vertical" style={{ width: '100%' }}>
            {!writesEnabled && <Alert showIcon type="info" message="Изменение цен отключено на сервере. Доступен предпросмотр." />}
            {error && <Alert showIcon type="error" message={error} />}
            <Space wrap>
                <Select aria-label="Источник цен" placeholder="Выберите источник цен" value={source}
                    loading={loading} disabled={pending} showSearch optionFilterProp="label" style={{ width: 380 }}
                    options={[{ value: 'local', label: 'Цены для Ozon в DragonZap' }, ...sources.map((row) => ({
                        value: row.id,
                        label: `${row.name} · №${row.id} · ${dayjs(row.published_at).format('DD.MM.YYYY HH:mm')}`,
                    }))]}
                    onChange={(value) => { setSource(value); resetPreview(); }} />
                <Button disabled={!source} loading={pending} onClick={preview}>Предпросмотр ({offers.length})</Button>
            </Space>
            {rows.length > 0 && <Table rowKey="offer_id" size="small" dataSource={rows}
                pagination={{ pageSize: 10, showSizeChanger: false }}
                rowSelection={results ? undefined : {
                    preserveSelectedRowKeys: true, selectedRowKeys: selected, onChange: setSelected,
                    getCheckboxProps: (row) => ({ disabled: pending || row.status !== 'ready' }),
                }}
                columns={[
                    { title: 'Артикул Ozon', dataIndex: 'offer_id' },
                    { title: 'Цена Ozon, ₽', dataIndex: 'current_price', render: (value) => value ?? '—' },
                    { title: 'Новая цена, ₽', dataIndex: 'new_price', render: (value) => value ?? '—' },
                    { title: 'Результат', render: (_, row) => {
                        const result = results?.[row.offer_id];
                        if (result?.updated) return <Tag color="green">Обновлено</Tag>;
                        if (result) return <Alert type="warning" message={result.errors.map(
                            (entry) => entry.message || entry.code,
                        ).filter(Boolean).join(', ') || 'Ozon не подтвердил цену'} />;
                        if (results && row.status === 'ready') return <Tag>Не отправлялось</Tag>;
                        const [label, color] = statuses[row.status];
                        return <Tag color={color}>{label}</Tag>;
                    } },
                ]} />}
        </Space>
    </Modal>;
}
