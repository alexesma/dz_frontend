import { useCallback, useEffect, useState } from 'react';
import api from '../api.js';

export const ORDER_STATUS = {
    silent: { color: 'volcano', text: 'Перестал заказывать' },
    late: { color: 'error', text: 'Опаздывает' },
    waiting: { color: 'default', text: 'Ещё ждём' },
    received: { color: 'success', text: 'Получен' },
};

export const useOrderWatch = () => {
    const [data, setData] = useState(null);
    const [error, setError] = useState(false);
    const [loading, setLoading] = useState(false);

    const reload = useCallback(async () => {
        setLoading(true);
        try {
            const response = await api.get('/admin/order-windows/today');
            setData(response.data);
            setError(false);
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        reload();
        const timer = setInterval(reload, 60_000);
        return () => clearInterval(timer);
    }, [reload]);

    return { data, error, loading, reload };
};
