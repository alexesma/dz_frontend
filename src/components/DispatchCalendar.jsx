import React from 'react';
import { Button, Checkbox, Input, InputNumber, Space, Switch, Typography } from 'antd';

const days = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const sample = { cutoff: '13:00', ready: '15:00', pickup: '15:30' };
const fields = { cutoff: 'Приём до', ready: 'Собрать к', pickup: 'Машина' };

export default function DispatchCalendar({ value, onChange }) {
    const [date, setDate] = React.useState('');
    const change = (key, id, slot) => {
        const entries = { ...value[key], [id]: slot };
        if (slot === undefined) delete entries[id];
        onChange({ ...value, [key]: entries });
    };
    const row = (key, id, label) => {
        const slot = value[key]?.[id];
        const exception = key === 'exceptions';
        return <Space wrap key={id}>
            <Checkbox checked={!!slot} style={{ width: 130 }} onChange={e => change(key, id,
                e.target.checked ? sample : (exception ? null : undefined))}>{label}</Checkbox>
            {slot ? Object.entries(fields).map(([name, title]) =>
                <label key={name}>{title} <Input type="time" style={{ width: 118 }}
                    value={slot[name]} onChange={e => change(key, id, { ...slot, [name]: e.target.value })} /></label>
            ) : <Typography.Text type="secondary">Без отгрузки</Typography.Text>}
            {exception && <Button type="link" onClick={() => change(key, id, undefined)}>Убрать исключение</Button>}
        </Space>;
    };
    return <Space direction="vertical" size={12}>
        <Space><Switch checked={!!value} onChange={active => onChange(active ? {
            week: Object.fromEntries([1, 2, 3, 4, 5].map(i => [i, sample])),
            exceptions: {}, warning_minutes: 30,
        } : null)} /> Индивидуальное расписание (Москва)</Space>
        {value && <>
            <Typography.Text type="secondary">С момента закрытия приёма новые заказы идут на следующую отгрузку. Изменения пересчитают сроки открытых заказов.</Typography.Text>
            {days.map((day, i) => row('week', String(i + 1), day))}
            <Space>Предупредить до срока сборки за <InputNumber min={0} max={1440} precision={0}
                value={value.warning_minutes} onChange={n => onChange({ ...value, warning_minutes: n ?? 30 })} /> мин.</Space>
            <Typography.Text strong>Праздники и особые даты</Typography.Text>
            <Space><Input type="date" value={date} onChange={e => setDate(e.target.value)} />
                <Button disabled={!date || date in (value.exceptions || {})} onClick={() => {
                    change('exceptions', date, null);
                    setDate('');
                }}>Добавить выходной</Button></Space>
            {Object.keys(value.exceptions || {}).sort().map(key => row('exceptions', key, key))}
        </>}
    </Space>;
}
