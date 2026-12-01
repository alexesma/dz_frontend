/**
 * OrderPopup — заказ клиента во всплывающем окне поверх текущей страницы.
 *
 * Тот же приём, что у карточки товара (AutopartPopup): внутри iframe на страницу
 * заказа в режиме embedded, так что пользователь остаётся на своём документе.
 * OrderLinks — столбец «Заказ» напротив позиции: ссылки на все заказы позиции.
 */
import React, { useState } from 'react';
import { Button, Modal, Space, Spin, Tooltip, Typography } from 'antd';
import dayjs from 'dayjs';

const { Text } = Typography;

export const OrderPopup = ({ orderId, open, onClose }) => {
    const [loaded, setLoaded] = useState(false);

    return (
        <Modal
            open={open}
            onCancel={onClose}
            footer={null}
            title={`Заказ клиента #${orderId}`}
            width="min(1240px, 98vw)"
            centered
            destroyOnClose
            afterOpenChange={(visible) => { if (visible) setLoaded(false); }}
            styles={{ body: { padding: 0, height: '82vh', position: 'relative', background: '#fff' } }}
        >
            {open && (
                <>
                    {!loaded && (
                        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Spin size="large" />
                        </div>
                    )}
                    <iframe
                        title={`Заказ клиента ${orderId}`}
                        src={`/customer-orders/${orderId}?embedded=1`}
                        onLoad={() => setLoaded(true)}
                        style={{ border: 0, width: '100%', height: '100%', background: '#fff' }}
                    />
                </>
            )}
        </Modal>
    );
};

const orderLabel = (order) => (order.number ? `№${order.number}` : `#${order.id}`);

const orderHint = (order) => {
    const parts = [`Заказ #${order.id}`];
    if (order.received_at) parts.push(`получен ${dayjs(order.received_at).format('DD.MM.YYYY HH:mm')}`);
    parts.push(order.matched_by === 'recent'
        ? 'подобран по свежим заказам клиента (по номенклатуре)'
        : 'связан со строкой заказа');
    return parts.join(' · ');
};

/** Ссылки на заказы позиции; клик открывает заказ в окне. */
export const OrderLinks = ({ orders, fallbackOrderId }) => {
    const [openId, setOpenId] = useState(null);
    const list = (orders && orders.length)
        ? orders
        : (fallbackOrderId ? [{ id: fallbackOrderId, matched_by: 'document' }] : []);
    if (!list.length) return <Text type="secondary">—</Text>;
    return (
        <>
            <Space size={2} wrap>
                {list.map((order) => (
                    <Tooltip key={order.id} title={orderHint(order)}>
                        <Button
                            type="link"
                            size="small"
                            style={{ padding: '0 4px', height: 'auto', fontStyle: order.matched_by === 'recent' ? 'italic' : 'normal' }}
                            onClick={(e) => { e.stopPropagation(); setOpenId(order.id); }}
                        >
                            {orderLabel(order)}
                        </Button>
                    </Tooltip>
                ))}
            </Space>
            <OrderPopup orderId={openId} open={openId != null} onClose={() => setOpenId(null)} />
        </>
    );
};

export default OrderLinks;
