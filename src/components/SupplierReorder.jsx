import React, { useState } from 'react';
import { Alert, Button, Modal, Table, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { approveSupplierReorder, previewSupplierReorder } from '../api/customerOrders';

const money = value => value == null ? '—' : Number(value).toLocaleString('ru-RU', {
    style: 'currency', currency: 'RUB',
});
const explain = error => {
    const detail = error.response?.data?.detail;
    return typeof detail === 'string' ? detail : detail?.message || 'Не удалось проверить предложение';
};

export default function SupplierReorder({ row, refresh }) {
    const [preview, setPreview] = useState(null);
    const [selected, setSelected] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    if (row.replacement_order_id) return <a href={`/customer-orders/suppliers/${row.replacement_order_id}`}>
        Перезаказ №{row.replacement_order_id}
    </a>;
    const open = async () => {
        setBusy(true);
        setSelected(null);
        setError('');
        try {
            const { data } = await previewSupplierReorder(row.id);
            setPreview(data);
        } catch (err) {
            message.error(explain(err));
        } finally { setBusy(false); }
    };
    const approve = async () => {
        if (!selected || busy) return;
        setBusy(true);
        try {
            const { data } = await approveSupplierReorder(row.id, {
                pricelist_id: selected.pricelist_id, quantity: preview.quantity,
                price: selected.price, sale_price: preview.sale_price,
            });
            setPreview(null);
            message.success(`Создан заказ поставщику №${data.order_id} на ${data.quantity} шт.`);
            await refresh();
        } catch (err) {
            setError(explain(err));
            setSelected(null);
        } finally { setBusy(false); }
    };
    return <>
        <Button size="small" type="primary" loading={busy && !preview} onClick={open}>Перезаказать</Button>
        <Modal title={`Перезаказ · ${row.brand || ''} ${row.oem || ''}`} open={!!preview}
            width={760} onCancel={() => !busy && setPreview(null)} onOk={approve}
            confirmLoading={busy} okButtonProps={{ disabled: !selected || !!error }}
            okText="Согласовать и создать заказ" cancelText="Закрыть">
            {preview && <>
                <Typography.Paragraph>Заказ клиента №{row.customer_order_number || preview.customer_order_id}
                    {' · '}{preview.quantity} шт. · Закупка {money(preview.original_price)} · Продажа {money(preview.sale_price)}
                </Typography.Paragraph>
                <Table rowKey="pricelist_id" dataSource={preview.offers} size="small"
                    locale={{ emptyText: 'Нет другого предложения на всё отказанное количество с учётом кратности' }}
                    rowSelection={{ type: 'radio', selectedRowKeys: selected ? [selected.pricelist_id] : [],
                        onChange: (_, records) => setSelected(records[0]) }}
                    pagination={{ pageSize: 6, hideOnSinglePage: true }}
                    columns={[
                        { title: 'Поставщик', dataIndex: 'provider_name' },
                        { title: 'Прайс', dataIndex: 'date', render: d => d ? dayjs(d).format('DD.MM.YY') : '—' },
                        { title: 'Наличие', dataIndex: 'available' },
                        { title: 'Закупка', dataIndex: 'price', render: money },
                        { title: 'Разница за шт.', render: (_, offer) => preview.sale_price == null ? '—' :
                            <Typography.Text type={Number(offer.price) > Number(preview.sale_price) ? 'danger' : 'success'}>
                                {money(preview.sale_price - offer.price)}
                            </Typography.Text> },
                    ]} />
                {error ? <Alert type="error" message={error} action={<Button onClick={open}>Обновить</Button>} />
                    : <Alert type={selected && preview.sale_price != null && Number(selected.price) > Number(preview.sale_price)
                        ? 'warning' : 'info'} showIcon style={{ marginTop: 16 }}
                        message={selected ? `Итого к закупке ${money(selected.price * preview.quantity)}` : 'Выберите предложение'}
                        description="После согласования заказ попадёт в обычную очередь поставщика. Отправка зависит от настроек поставщика." />}
            </>}
        </Modal>
    </>;
}
