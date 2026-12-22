import React, { useEffect, useState } from 'react';
import { Alert, Descriptions, Spin, Typography } from 'antd';
import { getOzonPostingMoney } from '../api/ozon';

const rub = (value) => (value == null || value === '' || Number(value) === 0
    ? '—' : `${Number(value).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽`);
const range = (from, to) => (from == null ? '—' : from === to ? rub(from) : `${rub(from)} – ${rub(to)}`);

// Сначала — как обычно было у этого товара, в скобках — весь разброс по тарифу.
const forecast = (from, to, fullFrom, fullTo) => (from == null ? range(fullFrom, fullTo)
    : `${range(from, to)} (${range(fullFrom, fullTo)})`);

// Деньги по отправлению: за сколько продаём, что удержит Ozon и сколько останется.
const OzonPostingMoney = ({ number }) => {
    const [items, setItems] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        getOzonPostingMoney(number)
            .then(({ data }) => active && setItems(data.items || []))
            .catch((failure) => active && setError(
                failure.response?.data?.detail || 'Не удалось получить тарифы Ozon',
            ));
        return () => { active = false; };
    }, [number]);

    return (
        <div className="ozon-order-drawer-section">
            <Typography.Title level={5}>Деньги за 1 шт.</Typography.Title>
            {error && <Alert showIcon type="warning" message={error} />}
            {!items && !error && <Spin size="small" />}
            {(items || []).map((item) => (
                <Descriptions key={item.offer_id} size="small" column={1} bordered
                    title={`${item.offer_id} · ${item.quantity} шт.`} style={{ marginBottom: 12 }}>
                    <Descriptions.Item label="Цена продажи">{rub(item.price)}</Descriptions.Item>
                    <Descriptions.Item label={`Комиссия Ozon${item.commission_percent != null
                        ? ` ${item.commission_percent}%` : ''}`}>{rub(item.commission)}</Descriptions.Item>
                    <Descriptions.Item label="Эквайринг">{rub(item.acquiring)}</Descriptions.Item>
                    <Descriptions.Item label="Логистика">
                        {forecast(item.usual_min, item.usual_max,
                            item.logistics_min, item.logistics_max)}
                    </Descriptions.Item>
                    <Descriptions.Item label="Получим примерно">
                        <strong>{forecast(item.usual_payout_min, item.usual_payout_max,
                            item.payout_min, item.payout_max)}</strong>
                    </Descriptions.Item>
                    <Descriptions.Item label="Наша оптовая">
                        {rub(item.our_price)}
                        {item.our_price_oem && <Typography.Text type="secondary"> по {item.our_price_oem}</Typography.Text>}
                    </Descriptions.Item>
                </Descriptions>
            ))}
            {items?.length > 0 && <Typography.Text type="secondary">
                Перед скобками — по вашим прошлым продажам этого товара, в скобках — весь разброс
                по тарифу Ozon. Если продаж ещё не было, показан только тариф. Точные удержания
                появятся в начислениях после доставки.
            </Typography.Text>}
        </div>
    );
};

export default OzonPostingMoney;
