import React, { useState } from 'react';
import { Button, Input, InputNumber, Modal, Space, message } from 'antd';
import { createTissOrder, getTissStatus } from '../api/tiss';

const money = (value) => Number(value).toLocaleString('ru-RU', { minimumFractionDigits: 2 });

// Заказ одного предложения TISS прямо из поиска позиций.
export default function TissOrderButton({ offer }) {
    const step = offer.multiplicity || 1;
    const [setup, setSetup] = useState(null);
    const [quantity, setQuantity] = useState(step);
    const [phone, setPhone] = useState('');
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);

    const open = async () => {
        setBusy(true);
        try {
            const { data } = await getTissStatus();
            setPhone(data.phone || '');
            setSetup(data);
        } catch {
            message.error('Не удалось открыть настройки TISS');
        } finally {
            setBusy(false);
        }
    };

    const order = async () => {
        setBusy(true);
        try {
            const { data } = await createTissOrder({
                contractId: setup.contract_id,
                outletId: setup.outlet_id,
                phoneNumber: phone.trim(),
                items: [{
                    searchId: offer.searchId, offerId: offer.offerId, quantity, price: offer.price,
                    oem: offer.oem_number, brand: offer.brand_name, name: offer.name,
                    delivery_days: offer.delivery_days,
                }],
            });
            setDone(true);
            setSetup(null);
            message.success('Заказ отправлен в TISS');
            if (data.warning) message.warning(data.warning, 10);
        } catch (error) {
            setSetup(null);
            // без ответа неизвестно, создан ли заказ: повтор может его задвоить
            Modal.error({
                title: 'Заказ не подтверждён',
                content: `${error.response?.data?.detail || 'Нет ответа'}. Перед повтором проверьте API сервисы → TISS → Заказы.`,
            });
        } finally {
            setBusy(false);
        }
    };

    const valid = quantity >= step && quantity % step === 0 && quantity <= offer.quantity;

    return <>
        <Button size="small" type="primary" loading={busy && !setup}
            disabled={done || offer.quantity < step} onClick={open}>
            {done ? 'Заказано' : 'Заказать'}</Button>
        <Modal open={Boolean(setup)} title={`Заказ в TISS: ${offer.brand_name} ${offer.oem_number}`}
            okText={`Заказать на ${money(offer.price * (quantity || 0))}`} cancelText="Назад"
            okButtonProps={{ disabled: !valid || phone.trim().length < 5 }} confirmLoading={busy}
            onOk={order} onCancel={() => setSetup(null)}>
            <Space direction="vertical">
                <div>Цена {money(offer.price)}, остаток {offer.quantity}{step > 1 && `, кратно ${step}`}</div>
                <InputNumber min={step} step={step} max={offer.quantity} value={quantity}
                    onChange={setQuantity} addonBefore="Количество" />
                <Input placeholder="Телефон для заказа, +7…" value={phone}
                    onChange={(event) => setPhone(event.target.value)} />
                <div>Это настоящий заказ поставщику.{' '}
                    {setup?.provider_name ? `Запишется на поставщика «${setup.provider_name}».`
                        : 'Поставщик не привязан, в заказы поставщикам не запишется.'}</div>
            </Space>
        </Modal>
    </>;
}
