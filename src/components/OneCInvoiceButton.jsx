import { useCallback, useEffect, useState } from 'react';
import { Button, Space, Tag, Tooltip, message } from 'antd';
import { createOneCInvoice, getOneCInvoice, getOneCInvoicePrintUrl } from '../api/oneC';
import { usePrintDelivery } from '../utils/usePrintDelivery';

const OneCInvoiceButton = ({ orderId }) => {
    const [invoice, setInvoice] = useState({ status: null });
    const [sending, setSending] = useState(false);
    const { printUrl } = usePrintDelivery('a4');

    const print = () => printUrl(getOneCInvoicePrintUrl(orderId), `Счёт ${invoice.number}`)
        .catch((error) => message.error(
            error.response?.data?.detail || error.message || 'Не удалось напечатать счёт',
        ));

    const load = useCallback(() => getOneCInvoice(orderId)
        .then((response) => setInvoice(response.data))
        .catch(() => {}), [orderId]);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        if (invoice.status !== 'pending') return undefined;
        const timer = window.setInterval(load, 5000);
        return () => window.clearInterval(timer);
    }, [invoice.status, load]);

    const request = () => {
        setSending(true);
        createOneCInvoice(orderId)
            .then((response) => setInvoice(response.data))
            .catch((error) => message.error(
                error.response?.data?.detail || 'Не удалось выставить счёт',
            ))
            .finally(() => setSending(false));
    };

    return (
        <Space>
            <Button loading={sending || invoice.status === 'pending'} onClick={request}>
                {invoice.number ? 'Обновить счёт в 1С' : 'Выставить счёт в 1С'}
            </Button>
            {invoice.number && invoice.status !== 'pending' && (
                <Button onClick={print}>Печать счёта</Button>
            )}
            {invoice.number && (
                <Tag color={invoice.status === 'error' ? 'orange' : 'green'}>
                    Счёт № {invoice.number}
                    {invoice.amount != null && ` на ${invoice.amount.toLocaleString('ru-RU')} ₽`}
                </Tag>
            )}
            {invoice.status === 'error' && (
                <Tooltip title={invoice.error}>
                    <Tag color="red">Ошибка 1С</Tag>
                </Tooltip>
            )}
        </Space>
    );
};

export default OneCInvoiceButton;
