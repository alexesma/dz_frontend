import { useEffect, useState } from 'react';
import { Alert, Descriptions, Image, Modal, Space, Spin, Tag, Typography } from 'antd';
import { getAutopartDetail } from '../api/autoparts';

export default function OzonProductCard({ row, onClose }) {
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
