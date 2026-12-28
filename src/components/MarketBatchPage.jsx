import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Checkbox, Input, Space, Table, Tag, Typography } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import OzonLabelPreview from './OzonLabelPreview';
import MarketRunPanel from './MarketRunPanel';

const errorText = (error) => error.response?.data?.detail || 'Не удалось выполнить операцию';

// Свод по деталям: взять всё одним заходом, затем сканировать по штуке.
const MarketBatchPage = ({ market, shipping }) => {
    const [batch, setBatch] = useState({ items: [], without_order: [] });
    const [loading, setLoading] = useState(true);
    const [code, setCode] = useState('');
    const [history, setHistory] = useState([]);
    const [error, setError] = useState('');
    const [autoLabel, setAutoLabel] = useState(true);
    const [label, setLabel] = useState(null);
    const input = useRef(null);
    const queue = useRef(Promise.resolve());

    const load = useCallback(() => market.batch()
        .then(({ data }) => setBatch(data))
        .catch((failure) => setError(errorText(failure)))
        .finally(() => setLoading(false)), [market]);

    useEffect(() => { load(); }, [load]);

    const [syncing, setSyncing] = useState(false);
    const sync = async () => {
        setSyncing(true);
        try {
            await market.sync();
            setError('');
        } catch (failure) {
            setError(errorText(failure));
        }
        await load();
        setSyncing(false);
        input.current?.focus();
    };

    const openLabel = async (number) => {
        try {
            await market.printOrder(number, setLabel);
        } catch (failure) {
            setError(`${number}: ${errorText(failure)}`);
        }
    };

    const retry = async (number) => {
        try {
            await market.confirm(number);
            setError('');
            if (autoLabel) await openLabel(number);
        } catch (failure) {
            setError(`${number}: ${errorText(failure)}`);
        }
        await load();
        input.current?.focus();
    };

    // Сканер шлёт коды быстрее, чем отвечает сервер: обрабатываем по очереди.
    const mark = (payload, value) => {
        queue.current = queue.current.then(async () => {
            try {
                const { data } = await market.scan(payload);
                setError('');
                setHistory((rows) => [{ ...data, code: value, key: `${Date.now()}` }, ...rows].slice(0, 30));
                if (data.packed && !data.warning && autoLabel) openLabel(data.posting_number);
            } catch (failure) {
                setError(`${value}: ${errorText(failure)}`);
            }
            await load();
            input.current?.focus();
        });
    };

    const scan = () => {
        const value = code.trim();
        if (!value) return;
        setCode('');
        mark({ code: value }, value);
    };

    const total = batch.items.reduce((sum, row) => sum + row.total, 0);
    const picked = batch.items.reduce((sum, row) => sum + row.picked, 0);
    const last = history[0];

    return (
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Space wrap>
                <Typography.Title level={4} style={{ margin: 0 }}>{market.title}</Typography.Title>
                <Button icon={<ReloadOutlined />} onClick={load}>Обновить</Button>
                {market.sync && <Button type="primary" loading={syncing} onClick={sync}>
                    Загрузить заказы из {market.name}</Button>}
                <Typography.Text type="secondary">Осталось собрать: {total - picked} шт.</Typography.Text>
            </Space>
            <MarketRunPanel market={market} onChanged={load} preview={setLabel}
                newCount={new Set((batch.sheet || []).map((row) => row.posting_number)).size} />
            <Card size="small">
                <Input ref={input} autoFocus size="large" value={code} onPressEnter={scan}
                    onChange={(event) => setCode(event.target.value)}
                    placeholder="Отсканируйте деталь или код маркировки, или введите артикул и нажмите Enter" />
                <Checkbox style={{ marginTop: 8 }} checked={autoLabel}
                    onChange={(event) => setAutoLabel(event.target.checked)}>
                    {market.autoLabel}
                </Checkbox>
            </Card>
            {error && <Alert showIcon type="error" message={error} />}
            {last && <Alert showIcon type={last.warning ? 'warning' : 'success'}
                message={`Заказ ${last.posting_number}: ${last.packed ? 'собрано и упаковано'
                    : last.complete ? 'собрано' : 'деталь учтена, нужны ещё'}`}
                description={last.warning}
                action={last.packed && <Button onClick={() => openLabel(last.posting_number)}>{market.labelButton}</Button>} />}
            {batch.without_order.length > 0 && <Alert showIcon type="warning"
                message={`Без складского заказа: ${batch.without_order.length}`}
                description={`${batch.without_order.slice(0, 10).join(', ')}. Откройте ${market.orders}: там видна причина.`} />}
            {(batch.awaiting || []).map((row) => <Alert key={row.posting_number} showIcon type="warning"
                message={row.have < row.need
                    ? `Заказ ${row.posting_number}: отсканируйте код маркировки (${row.have} из ${row.need})`
                    : `Заказ ${row.posting_number}: собран, но ${market.name} ещё не принял сборку`}
                action={row.have >= row.need && <Button size="small"
                    onClick={() => retry(row.posting_number)}>Передать ещё раз</Button>} />)}
            <Table size="small" rowKey="autopart_id" loading={loading} pagination={false}
                dataSource={batch.items} locale={{ emptyText: 'Собирать нечего' }}
                expandable={{ expandedRowRender: (row) => row.postings.map((posting) => (
                    <div key={posting.number}>{posting.number}: {posting.picked} из {posting.quantity}</div>
                )) }}
                columns={[
                    { title: 'Ячейка', dataIndex: 'places', width: 130, render: (value) => value || '—' },
                    { title: 'Деталь', render: (_, row) => <>
                        <strong>{row.brand} {row.oem_number}</strong><div>{row.name}</div>
                    </> },
                    { title: 'Взять', width: 80, align: 'right',
                        render: (_, row) => <Typography.Title level={4} style={{ margin: 0 }}>
                            {row.total - row.picked}</Typography.Title> },
                    { title: 'Отсканировано', width: 130, align: 'right',
                        render: (_, row) => <Tag color={row.picked ? 'gold' : 'default'}>
                            {row.picked} из {row.total}</Tag> },
                    { title: '', width: 110, align: 'right',
                        render: (_, row) => <Button size="small" disabled={row.picked >= row.total}
                            onClick={() => mark({ autopart_id: row.autopart_id }, `${row.brand} ${row.oem_number}`)}>
                            Собрано 1</Button> },
                ]} />
            {history.length > 0 && <Card size="small" title="Последние сканы">
                {history.map((row) => <div key={row.key}>
                    {row.code} → {row.posting_number}{' '}
                    {row.packed && <Button type="link" size="small"
                        onClick={() => openLabel(row.posting_number)}>{market.labelButton.toLowerCase()}</Button>}
                </div>)}
            </Card>}
            {shipping && <Card size="small" title="Отгрузка: поставки">{shipping}</Card>}
            {label && <OzonLabelPreview selection={label} onClose={() => {
                setLabel(null);
                setTimeout(() => input.current?.focus(), 0);
            }} />}
        </Space>
    );
};

export default MarketBatchPage;
