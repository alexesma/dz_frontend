import { useEffect, useState } from 'react';
import { Alert, Button, Descriptions, Image, InputNumber, Modal, Space, Spin, Tag, Typography, message } from 'antd';
import { getAutopartDetail } from '../api/autoparts';
import { archiveOzonProduct, getOzonPrices, sendOzonPhotos, setOzonPrice } from '../api/ozon';

const problem = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Не удалось выполнить запрос.';

export default function OzonProductCard({ row, onClose, writesEnabled }) {
    const [price, setPrice] = useState(null);
    const [newPrice, setNewPrice] = useState(null);
    const [saving, setSaving] = useState(false);
    const [detail, setDetail] = useState(null);
    const [error, setError] = useState('');
    const workflow = row.workflow;

    useEffect(() => {
        if (!workflow?.autopart_id) return undefined;
        let active = true;
        getAutopartDetail(workflow.autopart_id)
            .then(({ data }) => { if (active) setDetail(data); })
            .catch(() => { if (active) setError('Не удалось загрузить карточку номенклатуры.'); });
        return () => { active = false; };
    }, [workflow?.autopart_id]);

    useEffect(() => {
        let active = true;
        getOzonPrices([row.id]).then(({ data }) => { if (active) setPrice(data.items[0] || {}); })
            .catch(() => { if (active) setPrice({}); });
        return () => { active = false; };
    }, [row.id]);

    async function run(action, success) {
        try {
            await action();
            message.success(success);
        } catch (error) {
            message.error(problem(error));
        }
    }

    async function savePrice() {
        setSaving(true);
        try {
            await setOzonPrice({ offer_id: row.id, price: String(newPrice) });
            message.success('Ozon принял новую цену.');
            setPrice((current) => ({ ...current, price: String(newPrice) }));
            setNewPrice(null);
        } catch (error) {
            message.error(problem(error));
        } finally {
            setSaving(false);
        }
    }

    return <Modal open width={720} footer={null} onCancel={onClose}
        title={workflow ? `${workflow.brand} ${workflow.oem} · ${workflow.name}` : row.id}>
        <Descriptions size="small" column={2} bordered title="Ozon">
            <Descriptions.Item label="Артикул Ozon">{row.id}</Descriptions.Item>
            <Descriptions.Item label="ID товара">{row.data.product_id}</Descriptions.Item>
            <Descriptions.Item label="Остатки" span={2}>
                {row.data.stocks.map((stock, index) => <div key={index}>
                    {stock.type || stock.source || 'Схема'}: {stock.present ?? '—'} в наличии, {stock.reserved ?? '—'} в резерве
                </div>)}
            </Descriptions.Item>
            {workflow && <Descriptions.Item label="НДС">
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
        <Descriptions size="small" column={2} bordered title="Цена">
            <Descriptions.Item label="В Ozon">{price ? (price.price ?? '—') : <Spin size="small" />}</Descriptions.Item>
            <Descriptions.Item label="Розница DragonZap">{detail?.retail_price ?? '—'}</Descriptions.Item>
            {writesEnabled && <Descriptions.Item label="Новая цена" span={2}>
                <Space>
                    <InputNumber min={1} precision={2} value={newPrice} onChange={setNewPrice} addonAfter="₽" />
                    <Button type="primary" disabled={!newPrice} loading={saving} onClick={savePrice}>Установить в Ozon</Button>
                </Space>
            </Descriptions.Item>}
        </Descriptions>
        {writesEnabled && <Space style={{ marginTop: 12 }} wrap>
            {workflow && <Button onClick={() => run(() => sendOzonPhotos(row.id), 'Фото из DragonZap отправлены в Ozon.')}>
                Отправить фото из DragonZap</Button>}
            <Button onClick={() => run(() => archiveOzonProduct(row.id, true), 'Товар отправлен в архив Ozon.')}>В архив Ozon</Button>
            <Button onClick={() => run(() => archiveOzonProduct(row.id, false), 'Товар возвращён из архива.')}>Вернуть из архива</Button>
        </Space>}
        <div style={{ height: 16 }} />
        {!workflow && <Alert showIcon type="warning" message="Товар не сопоставлен с номенклатурой DragonZap." />}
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
    </Modal>;
}
