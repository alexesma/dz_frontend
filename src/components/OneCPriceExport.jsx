import { useCallback, useEffect, useState } from 'react';
import { Button, Card, Popconfirm, Progress, Typography, message } from 'antd';
import { getOneCPriceExport, startOneCPriceExport } from '../api/oneC';

const OneCPriceExport = () => {
    const [state, setState] = useState({ status: null });
    const [sending, setSending] = useState(false);

    const load = useCallback(() => getOneCPriceExport()
        .then((response) => setState(response.data))
        .catch(() => {}), []);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        if (state.status !== 'pending') return undefined;
        const timer = window.setInterval(load, 5000);
        return () => window.clearInterval(timer);
    }, [state.status, load]);

    const start = () => {
        setSending(true);
        startOneCPriceExport()
            .then((response) => setState(response.data))
            .catch((error) => message.error(
                error.response?.data?.detail || 'Не удалось запустить выгрузку цен',
            ))
            .finally(() => setSending(false));
    };

    return (
        <Card size="small" title="Цены в 1С" style={{ marginBottom: 16 }}>
            <Typography.Paragraph type="secondary">
                Цены из нашего прайса для товаров в наличии записываются в 1С как «Оптовая цена».
            </Typography.Paragraph>
            <Popconfirm title="Выгрузить цены в 1С?" okText="Выгрузить" cancelText="Отмена"
                onConfirm={start}>
                <Button loading={sending || state.status === 'pending'}>Выгрузить цены</Button>
            </Popconfirm>
            {state.status === 'pending' && (
                <Progress percent={Math.round((100 * state.processed) / (state.total || 1))} />
            )}
            {state.status === 'done' && (
                <Typography.Paragraph style={{ marginTop: 8, marginBottom: 0 }}>
                    Последняя выгрузка: записано цен {state.written} из {state.total}.
                </Typography.Paragraph>
            )}
            {state.status === 'error' && (
                <Typography.Paragraph type="danger" style={{ marginTop: 8, marginBottom: 0 }}>
                    {state.error}
                </Typography.Paragraph>
            )}
        </Card>
    );
};

export default OneCPriceExport;
