import { useEffect, useState } from 'react';
import { Alert, Button, Descriptions, Image, Input, InputNumber, Modal, Space, Spin, Table, Tag, Typography, message } from 'antd';
import { EditOutlined, PictureOutlined } from '@ant-design/icons';
import { AutopartPopup } from './AutopartPopup';
import { getAutopartDetail } from '../api/autoparts';
import {
    archiveOzonProduct, generateOzonBarcode, getOzonPrices, getOzonStockDonor, saveLocalOzonPrice, sendOzonPhotos, setOzonPrice, updateOzonContent,
} from '../api/ozon';

const problem = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Не удалось выполнить запрос.';

export default function OzonProductCard({ row, onClose, writesEnabled, onPhotos, onLocalSaved, onMap }) {
    const [price, setPrice] = useState(null);
    const [savedPrice, setSavedPrice] = useState(row.local_price ?? null);
    const [newPrice, setNewPrice] = useState(row.local_price ?? null);
    const [saving, setSaving] = useState(false);
    const [actionPending, setActionPending] = useState(false);
    const [detail, setDetail] = useState(null);
    const [donor, setDonor] = useState(null);
    const [error, setError] = useState('');
    const [editing, setEditing] = useState(false);
    const [localOpen, setLocalOpen] = useState(false);
    const [localRevision, setLocalRevision] = useState(0);
    const [draft, setDraft] = useState({ name: '', description: '' });
    const workflow = row.workflow;

    useEffect(() => {
        setDonor(null);
        if (!workflow?.autopart_id) return undefined;
        let active = true;
        getOzonStockDonor(workflow.autopart_id)
            .then(({ data }) => { if (active) setDonor(data); })
            .catch(() => {});
        getAutopartDetail(workflow.autopart_id)
            .then(({ data }) => { if (active) { setDetail(data); setError(''); } })
            .catch(() => { if (active) setError('Не удалось загрузить карточку номенклатуры.'); });
        return () => { active = false; };
    }, [workflow?.autopart_id, localRevision]);

    useEffect(() => {
        let active = true;
        getOzonPrices([row.id]).then(({ data }) => { if (active) setPrice(data.items[0] || {}); })
            .catch(() => { if (active) setPrice({}); });
        return () => { active = false; };
    }, [row.id]);

    async function run(action, success) {
        setActionPending(true);
        try {
            await action();
            message.success(success);
        } catch (error) {
            message.error(problem(error));
        } finally {
            setActionPending(false);
        }
    }

    function startEditing() {
        setDraft({ name: detail?.name || '', description: detail?.description || '' });
        setEditing(true);
    }

    async function saveContent() {
        setSaving(true);
        try {
            await updateOzonContent(row.id, {
                name: draft.name.trim() || null, description: draft.description.trim() || null,
            });
            message.success('Ozon принял изменения. Модерация карточки может занять время.');
            setEditing(false);
        } catch (error) {
            message.error(problem(error));
        } finally {
            setSaving(false);
        }
    }

    async function savePrice(publish) {
        setSaving(true);
        try {
            if (publish) {
                await setOzonPrice({ offer_id: row.id, price: String(savedPrice) });
                message.success('Ozon принял новую цену.');
                setPrice((current) => ({ ...current, price: savedPrice }));
            } else {
                const { data } = await saveLocalOzonPrice({ offer_id: row.id, price: String(newPrice) });
                setSavedPrice(data.price);
                setNewPrice(data.price);
                onLocalSaved();
                message.success('Цена для Ozon сохранена в DragonZap.');
            }
        } catch (error) {
            message.error(problem(error));
        } finally {
            setSaving(false);
        }
    }

    return <Modal open width={720} footer={null} onCancel={onClose}
        title={detail?.name || workflow?.name || row.data.name || row.id}>
        <Descriptions size="small" column={2} bordered title="Ozon">
            <Descriptions.Item label="Артикул Ozon">
                <Space>{row.id}<Button type="text" size="small" icon={<PictureOutlined />}
                    aria-label="Фото Ozon" title="Фото Ozon" onClick={() => onPhotos(row.id)} /></Space>
            </Descriptions.Item>
            <Descriptions.Item label="ID товара">{row.data.product_id}</Descriptions.Item>
            <Descriptions.Item label="Остатки" span={2}>
                {(row.data.stocks || []).map((stock, index) => <div key={index}>
                    {stock.type || stock.source || 'Схема'}: {stock.present ?? '—'} в наличии, {stock.reserved ?? '—'} в резерве
                </div>)}
            </Descriptions.Item>
            {workflow?.vat_rate != null && <Descriptions.Item label="НДС">
                {Number(workflow.vat_rate) === 0 ? 'без НДС' : `${workflow.vat_rate}%`}
            </Descriptions.Item>}
            {workflow?.kit?.length > 0 && <Descriptions.Item label="Состав комплекта" span={2}>
                {workflow.kit.map((part) => <div key={part.id}>
                    {part.brand} {part.oem} · {part.name} — {part.quantity} шт.
                </div>)}
            </Descriptions.Item>}
            {workflow?.published_stock != null && <Descriptions.Item label="Передано в Ozon">{workflow.published_stock}</Descriptions.Item>}
        </Descriptions>
        <div style={{ height: 16 }} />
        <Typography.Title level={5}>{donor?.kit ? 'Состав набора' : 'Наши варианты'}</Typography.Title>
        <Table size="small" pagination={false} rowKey="id" dataSource={donor?.variants || []}
            columns={[
                { title: 'Артикул', render: (_, row) => `${row.brand} ${row.oem_number}` },
                { title: 'Свободно', dataIndex: 'free', width: 100, align: 'right' },
                ...(donor?.kit ? [{ title: 'В наборе', dataIndex: 'per_kit', width: 90, align: 'right' }] : []),
                {
                    title: 'Опт, ₽', dataIndex: 'own_price', width: 90, align: 'right',
                    render: (value) => Number(value) || '—',
                },
            ]} />
        <div style={{ margin: '4px 0 16px' }}>
            {donor?.kit
                ? `Наборов для Ozon ${donor.source === 'pricelist' ? 'по входящему прайсу' : 'по складу'}: ${donor.total}`
                : `Всего свободно для Ozon: ${donor?.total ?? '—'} шт.`}
            {donor?.error && <div><Typography.Text type="warning">{donor.error}</Typography.Text></div>}
        </div>
        <Descriptions size="small" column={1} bordered title="Цена">
            <Descriptions.Item label="В Ozon">{price ? (price.price ?? '—') : <Spin size="small" />}</Descriptions.Item>
            <Descriptions.Item label="Цена для Ozon">
                <Space wrap>
                    <InputNumber min={0.01} stringMode precision={2} value={newPrice} onChange={setNewPrice} addonAfter="₽" />
                    <Button disabled={!newPrice || Number(newPrice) === Number(savedPrice)} loading={saving}
                        onClick={() => savePrice(false)}>Сохранить</Button>
                    {writesEnabled && <Button type="primary" loading={saving}
                        disabled={!savedPrice || Number(newPrice) !== Number(savedPrice)}
                        onClick={() => savePrice(true)}>Отправить в Ozon</Button>}
                </Space>
            </Descriptions.Item>
        </Descriptions>
        {writesEnabled && <Space style={{ marginTop: 12 }} wrap>
            {workflow && <Button disabled={actionPending} onClick={() => run(() => sendOzonPhotos(row.id), 'Фото из DragonZap отправлены в Ozon.')}>
                Отправить фото из DragonZap</Button>}
            <Button onClick={startEditing}>Название и описание</Button>
            <Button disabled={actionPending} onClick={() => run(() => generateOzonBarcode(row.id), 'Ozon сгенерировал штрихкод.')}>Штрихкод Ozon</Button>
            <Button disabled={actionPending} onClick={() => run(() => archiveOzonProduct(row.id, true), 'Товар отправлен в архив Ozon.')}>В архив Ozon</Button>
            <Button disabled={actionPending} onClick={() => run(() => archiveOzonProduct(row.id, false), 'Товар возвращён из архива.')}>Вернуть из архива</Button>
        </Space>}
        <div style={{ height: 16 }} />
        {workflow?.autopart_id ? <Button icon={<EditOutlined />} onClick={() => setLocalOpen(true)}
            style={{ marginBottom: 12 }}>Редактировать в DragonZap</Button>
            : <Alert showIcon type="warning" message="Укажите связанную карточку DragonZap."
                action={<Button size="small" onClick={onMap}>Сопоставить</Button>} />}
        {localOpen && <AutopartPopup open autopartId={workflow.autopart_id} onClose={() => setLocalOpen(false)}
            onSaved={() => {
                setLocalRevision((value) => value + 1);
                onLocalSaved();
            }} />}
        {error && <Alert showIcon type="error" message={error} />}
        {workflow && !detail && !error && <Spin />}
        {detail && <>
            <Descriptions size="small" column={2} bordered title="Карточка DragonZap">
                <Descriptions.Item label="Бренд"><Tag color="blue">{detail.brand_name}</Tag></Descriptions.Item>
                <Descriptions.Item label="Артикул">{detail.oem_number}</Descriptions.Item>
                <Descriptions.Item label="Название" span={2}>{detail.name}</Descriptions.Item>
                <Descriptions.Item label="Размеры, мм">
                    {[detail.length, detail.width, detail.height].filter((v) => v != null).join(' × ') || '—'}
                </Descriptions.Item>
                <Descriptions.Item label="Вес">{detail.weight != null ? `${detail.weight} кг` : '—'}</Descriptions.Item>
                <Descriptions.Item label="Штрих-код">{detail.barcode || '—'}</Descriptions.Item>
                <Descriptions.Item label="Розница">{detail.retail_price ?? '—'}</Descriptions.Item>
            </Descriptions>
            {detail.description && <Typography.Paragraph style={{ marginTop: 12 }}>{detail.description}</Typography.Paragraph>}
            {(detail.photo_urls || []).length > 0 && <Space wrap style={{ marginTop: 12 }}>
                <Image.PreviewGroup>
                    {detail.photo_urls.map((url) => <Image key={url} src={url} width={96} height={96}
                        style={{ objectFit: 'cover', borderRadius: 6 }} />)}
                </Image.PreviewGroup>
            </Space>}
        </>}
        {editing && <Modal open title="Название и описание в Ozon" okText="Отправить в Ozon"
            cancelText="Отмена" confirmLoading={saving} onOk={saveContent} onCancel={() => setEditing(false)}>
            <Space direction="vertical" style={{ width: '100%' }}>
                <Typography.Text type="secondary">
                    Заполнено из карточки DragonZap. Пустое поле Ozon не меняет.
                </Typography.Text>
                <Input value={draft.name} maxLength={500} placeholder="Название"
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
                <Input.TextArea rows={8} value={draft.description} maxLength={6000} placeholder="Описание"
                    onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
            </Space>
        </Modal>}
    </Modal>;
}
