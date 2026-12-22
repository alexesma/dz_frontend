import React, { useEffect, useRef, useState } from 'react';
import { Button, DatePicker, Select, Space, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { getYandexReport, orderYandexReport } from '../api/yandex';
import { fail } from './yandexCommon';

const KINDS = [
    { value: 'united-netting', label: 'Отчёт по платежам' },
    { value: 'united-marketplace-services', label: 'Стоимость услуг Маркета' },
    { value: 'united-orders', label: 'Отчёт по заказам' },
    { value: 'united-returns', label: 'Невыкупы и возвраты' },
    { value: 'goods-realization', label: 'О реализации (за месяц начальной даты)' },
];

const YandexReports = () => {
    const [kind, setKind] = useState('united-netting');
    const [period, setPeriod] = useState([dayjs().subtract(30, 'day'), dayjs()]);
    const [busy, setBusy] = useState(false);
    const [file, setFile] = useState(null);
    const alive = useRef(true);
    useEffect(() => {
        alive.current = true;
        return () => { alive.current = false; };
    }, []);

    const make = async () => {
        setBusy(true);
        setFile(null);
        try {
            const { data } = await orderYandexReport({
                kind,
                date_from: period[0].format('YYYY-MM-DD'), date_to: period[1].format('YYYY-MM-DD'),
            });
            // Маркет готовит отчёт не сразу: спрашиваем до двух минут.
            for (let attempt = 0; attempt < 40 && alive.current; attempt += 1) {
                await new Promise((resolve) => { setTimeout(resolve, 3000); });
                const { data: report } = await getYandexReport(data.report_id);
                if (report.status === 'DONE') {
                    if (report.file) setFile(report.file);
                    else message.info('За этот период данных нет');
                    return;
                }
                if (report.status === 'FAILED') {
                    message.error('Маркет не смог сформировать отчёт');
                    return;
                }
            }
            message.warning('Отчёт готовится слишком долго, попробуйте позже');
        } catch (error) {
            await fail(error);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Space direction="vertical">
            <Space wrap>
                <Select value={kind} onChange={setKind} options={KINDS} style={{ width: 340 }} />
                <DatePicker.RangePicker value={period} allowClear={false} format="DD.MM.YYYY"
                    onChange={(value) => value && setPeriod(value)} />
                <Button type="primary" loading={busy} onClick={make}>Сформировать</Button>
            </Space>
            {file && <Typography.Link href={file} target="_blank" rel="noreferrer">
                Скачать отчёт</Typography.Link>}
        </Space>
    );
};

export default YandexReports;
