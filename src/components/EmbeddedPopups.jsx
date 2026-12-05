/**
 * Страницы системы во всплывающем окне поверх текущего документа.
 *
 * Тот же приём, что у OrderPopup и AutopartPopup: iframe на нужную страницу в
 * режиме ?embedded=1, так что пользователь остаётся на своём документе.
 * ProviderLink — имя поставщика, открывающее его полную карточку (с
 * редактированием); SupplierOrderLink — заказ поставщику.
 */
import React, { useState } from 'react';
import { Button, Modal, Spin, Tooltip } from 'antd';
import ProviderPage from './ProviderPage';

export const EmbeddedPagePopup = ({ url, title, open, onClose, onAfterClose }) => {
    const [loaded, setLoaded] = useState(false);

    return (
        <Modal
            open={open}
            onCancel={onClose}
            footer={null}
            title={title}
            width="min(1240px, 98vw)"
            centered
            destroyOnClose
            afterOpenChange={(visible) => {
                if (visible) setLoaded(false);
                else onAfterClose?.();
            }}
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
                        title={title}
                        src={url}
                        onLoad={() => setLoaded(true)}
                        style={{ border: 0, width: '100%', height: '100%', background: '#fff' }}
                    />
                </>
            )}
        </Modal>
    );
};

const LinkButton = ({ children, tooltip, onClick, strong }) => (
    <Tooltip title={tooltip}>
        <Button
            type="link"
            size="small"
            style={{ padding: 0, height: 'auto', fontWeight: strong ? 600 : undefined }}
            onClick={(e) => { e.stopPropagation(); onClick(); }}
        >
            {children}
        </Button>
    </Tooltip>
);

/**
 * Имя поставщика → полная карточка в окне (с редактированием, без удаления).
 * Карточка рендерится прямо в приложении, без iframe: iframe заново грузил
 * сайт и стили antd, из-за чего окно открывалось десятки секунд.
 * После закрытия вызывается onClosed.
 */
export const ProviderLink = ({ providerId, name, onClosed }) => {
    const [open, setOpen] = useState(false);
    if (!providerId) return <span>{name || '—'}</span>;
    const close = () => {
        setOpen(false);
        onClosed?.();
    };
    return (
        <>
            <LinkButton strong tooltip="Открыть карточку поставщика" onClick={() => setOpen(true)}>
                {name || `Поставщик #${providerId}`}
            </LinkButton>
            <Modal
                open={open}
                onCancel={close}
                footer={null}
                title={`Поставщик: ${name || `#${providerId}`}`}
                width="min(1240px, 98vw)"
                centered
                destroyOnClose
                styles={{ body: { maxHeight: '82vh', overflowY: 'auto', background: '#fff' } }}
            >
                {open && <ProviderPage popupProviderId={providerId} onClose={close} />}
            </Modal>
        </>
    );
};

/** Заказ поставщику → страница заказа в окне. */
export const SupplierOrderLink = ({ orderId }) => {
    const [open, setOpen] = useState(false);
    if (!orderId) return <span>—</span>;
    return (
        <>
            <LinkButton tooltip="Открыть заказ поставщику" onClick={() => setOpen(true)}>
                {`Заказ поставщику #${orderId}`}
            </LinkButton>
            <EmbeddedPagePopup
                open={open}
                title={`Заказ поставщику #${orderId}`}
                url={`/customer-orders/suppliers/${orderId}?embedded=1`}
                onClose={() => setOpen(false)}
            />
        </>
    );
};
