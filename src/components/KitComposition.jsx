import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, InputNumber, Popconfirm, Select, Space, Table, Tag, Typography, message } from 'antd';
import { searchAutopartsByOem } from '../api/autoparts';
import { deleteOzonKit, getOzonKit, saveOzonKit } from '../api/ozon';

const errorText = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Не удалось выполнить запрос. Повторите позже.';
const label = (part) => `${part.brand || part.brand_name || ''} ${part.oem_number || part.oem} · ${part.name}`.trim();

// Состав набора (KIT): из каких позиций и в каком количестве он состоит.
// Остаток набора = сколько комплектов можно собрать из свободных деталей.
// Если чего-то не хватает, остаток 0 и набор снимается с продажи (Ozon).
export default function KitComposition({ autopartId }) {
    const [rows, setRows] = useState([]);
    const [available, setAvailable] = useState(null);
    const [options, setOptions] = useState([]);
    const [query, setQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await getOzonKit(autopartId);
            setRows(data.components.map((item) => ({ ...item, key: item.autopart_id })));
            setOptions(data.components.map((item) => ({ value: item.autopart_id, label: label(item) })));
            setAvailable(data.available);
            setDirty(false);
        } catch (error) {
            message.error(errorText(error));
        } finally {
            setLoading(false);
        }
    }, [autopartId]);

    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        if (query.trim().length < 3) return undefined;
        let active = true;
        const timer = setTimeout(() => {
            searchAutopartsByOem(query.trim(), 20).then(({ data }) => {
                if (active) setOptions((current) => [
                    ...data.map((part) => ({ value: part.id, label: label(part) })),
                    ...current.filter((item) => !data.some((part) => part.id === item.value)),
                ]);
            }).catch(() => {});
        }, 300);
        return () => { active = false; clearTimeout(timer); };
    }, [query]);

    function change(key, patch) {
        setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
        setDirty(true);
    }

    async function save() {
        const components = rows.filter((row) => row.autopart_id && row.quantity)
            .map((row) => ({ autopart_id: row.autopart_id, quantity: row.quantity }));
        if (!components.length) {
            message.warning('Добавьте хотя бы одну позицию.');
            return;
        }
        setSaving(true);
        try {
            await saveOzonKit(autopartId, { components });
            message.success('Состав набора сохранён.');
            await load();
        } catch (error) {
            message.error(errorText(error));
        } finally {
            setSaving(false);
        }
    }

    async function clear() {
        try {
            await deleteOzonKit(autopartId);
            message.success('Состав убран, карточка снова обычная позиция.');
            await load();
        } catch (error) {
            message.error(errorText(error));
        }
    }

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Typography.Text type="secondary">
            Укажите позиции набора и сколько штук каждой входит в один набор. Остаток набора считается по
            свободным остаткам этих позиций. Если хотя бы одной не хватает, остаток набора 0, и он снимается с продажи.
        </Typography.Text>
        {available != null && <Alert showIcon type={available > 0 ? 'success' : 'warning'}
            message={available > 0
                ? `Можно собрать наборов: ${available}`
                : 'Набор собрать нельзя: хотя бы одной позиции не хватает. Остаток для Ozon — 0.'} />}
        <Table size="small" loading={loading} pagination={false} dataSource={rows} rowKey="key"
            columns={[
                { title: 'Позиция', render: (_, row) => row.oem
                    ? label(row)
                    : <Select showSearch filterOption={false} style={{ width: 380 }} options={options} value={row.autopart_id}
                        onSearch={setQuery} placeholder="Артикул позиции"
                        onChange={(value) => change(row.key, { autopart_id: value })} /> },
                { title: 'В наборе, шт.', width: 150, render: (_, row) => <InputNumber min={1} max={1000} precision={0}
                    value={row.quantity} onChange={(value) => change(row.key, { quantity: value })} /> },
                { title: 'Свободно', width: 110, dataIndex: 'free', render: (value) => value ?? '—' },
                { title: 'Наборов', width: 120, render: (_, row) => row.free == null ? '—'
                    : <Tag color={row.kits > 0 ? 'green' : 'red'}>{row.kits > 0 ? row.kits : 'не хватает'}</Tag> },
                { title: '', width: 90, render: (_, row) => <Button type="link" danger
                    onClick={() => { setRows((current) => current.filter((item) => item.key !== row.key)); setDirty(true); }}>
                    Убрать</Button> },
            ]} />
        <Space>
            <Button onClick={() => { setRows((current) => [...current, { key: `new-${Date.now()}`, quantity: 1 }]); setDirty(true); }}>
                Добавить позицию</Button>
            <Button type="primary" disabled={!dirty} loading={saving} onClick={save}>Сохранить состав</Button>
            {rows.length > 0 && <Popconfirm title="Убрать состав? Карточка перестанет быть набором." onConfirm={clear}>
                <Button danger>Это не набор</Button>
            </Popconfirm>}
        </Space>
    </Space>;
}
