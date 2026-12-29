import { useEffect, useState } from 'react';
import { Button, Popconfirm, Popover, Space, Switch, Typography, message } from 'antd';
import { getOzonAutoPrices, runOzonAutoPrices, setOzonAutoPrices } from '../api/ozon';

function summary(result) {
    if (!result) return 'Запусков ещё не было.';
    if (result.error) return result.error;
    return `Отправлено: ${result.sent}, без изменений: ${result.unchanged}, `
        + `придержано: ${result.held.length}, ошибок: ${result.failed.length}`;
}

export default function OzonAutoPrices() {
    const [config, setConfig] = useState(null);
    const [saving, setSaving] = useState(false);
    const [sending, setSending] = useState(false);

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

    async function sendNow() {
        setSending(true);
        try {
            const { data } = await runOzonAutoPrices();
            setConfig(data);
            message.success(summary(data.last_result));
        } catch (error) {
            const detail = error.response?.data?.detail;
            message.error(typeof detail === 'string' ? detail : 'Не удалось отправить цены.');
        } finally {
            setSending(false);
        }
    }

    if (!config) return null;
    const problems = [
        ...(config.last_result?.held || []).map((row) => `${row.offer_id}: в Ozon ${row.current}, у нас ${row.new}`),
        ...(config.last_result?.failed || []).map((row) => `${row.offer_id}: ${row.error}`),
    ];
    return <Popover title="Цены в 09:10, 13:10 и 17:10" content={<div style={{ maxWidth: 360 }}>
        <div>Уходит «Цена для Ozon», если она отличается. Заполнена у товаров: {config.saved_prices}.</div>
        <div>Скачок больше 20% не отправляется.</div>
        {!config.writes && <Typography.Text type="warning">Изменение цен отключено на сервере.</Typography.Text>}
        <div style={{ marginTop: 8 }}>
            {config.last_run_at && `${new Date(config.last_run_at).toLocaleString('ru-RU')}. `}
            {summary(config.last_result)}
        </div>
        {problems.slice(0, 10).map((text) => <div key={text}>{text}</div>)}
        <Popconfirm title="Отправить цены в Ozon сейчас?" okText="Отправить" cancelText="Отмена"
            onConfirm={sendNow}>
            <Button type="primary" style={{ marginTop: 8 }} loading={sending}
                disabled={!config.writes}>Отправить сейчас</Button>
        </Popconfirm>
    </div>}>
        <Space>
            <Switch checked={config.enabled} loading={saving} onChange={toggle} />
            Отправлять цены автоматически
        </Space>
    </Popover>;
}
