import React, { useState } from 'react';
import { Button, DatePicker, Space } from 'antd';
import dayjs from 'dayjs';
import { fail } from './yandexCommon';

// Данные берём из Маркета по кнопке: у его отчётных методов жёсткие лимиты.
const YandexPeriodLoader = ({ request, onData, days = 30, children }) => {
    const [period, setPeriod] = useState([dayjs().subtract(days, 'day'), dayjs()]);
    const [loading, setLoading] = useState(false);
    const load = async () => {
        setLoading(true);
        try {
            const { data } = await request({
                date_from: period[0].format('YYYY-MM-DD'), date_to: period[1].format('YYYY-MM-DD'),
            });
            onData(data.items);
        } catch (error) {
            await fail(error);
        } finally {
            setLoading(false);
        }
    };
    return (
        <Space wrap>
            <DatePicker.RangePicker value={period} allowClear={false} format="DD.MM.YYYY"
                onChange={(value) => value && setPeriod(value)} />
            <Button type="primary" loading={loading} onClick={load}>Показать</Button>
            {children}
        </Space>
    );
};

export default YandexPeriodLoader;
