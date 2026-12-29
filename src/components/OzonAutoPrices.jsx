import { useEffect, useState } from 'react';
import { Popover, Space, Switch, Typography, message } from 'antd';
import { getOzonAutoPrices, setOzonAutoPrices } from '../api/ozon';

function summary(result) {
    if (!result) return 'Запусков ещё не было.';
    if (result.error) return result.error;
    return `Отправлено: ${result.sent}, без изменений: ${result.unchanged}, `
        + `придержано: ${result.held.length}, ошибок: ${result.failed.length}`;
}

export default function OzonAutoPrices() {
    const [config, setConfig] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;
        getOzonAutoPrices().then(({ data }) => { if (active) setConfig(data); }).catch(() => {});
        return () => { active = false; };
    }, []);

    async function toggle(enabled) {
        setSaving(true);
        try {
            const { data } = await setOzonAutoPrices({ enabled });
            setConfig(data);
        } catch {
            message.error('Не удалось сохранить настройку.');
        } finally {
            setSaving(false);
        }
    }

    if (!config) return null;
    const problems = [
        ...(config.last_result?.held || []).map((row) => `${row.offer_id}: в Ozon ${row.current}, у нас ${row.new}`),
        ...(config.last_result?.failed || []).map((row) => `${row.offer_id}: ${row.error}`),
    ];
    return <Popover title="Цены раз в день в 09:10" content={<div style={{ maxWidth: 360 }}>
        <div>Уходит «Цена для Ozon», если она отличается. Заполнена у товаров: {config.saved_prices}.</div>
        <div>Скачок больше 20% не отправляется.</div>
        {!config.writes && <Typography.Text type="warning">Изменение цен отключено на сервере.</Typography.Text>}
        <div style={{ marginTop: 8 }}>
            {config.last_run_at && `${new Date(config.last_run_at).toLocaleString('ru-RU')}. `}
            {summary(config.last_result)}
        </div>
        {problems.slice(0, 10).map((text) => <div key={text}>{text}</div>)}
    </div>}>
        <Space>
            <Switch checked={config.enabled} loading={saving} onChange={toggle} />
            Отправлять цены ежедневно
        </Space>
    </Popover>;
}
