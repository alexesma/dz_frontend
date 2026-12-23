import React from 'react';
import { Tag, Tooltip, Typography } from 'antd';

const STATES = {
    posted: ['green', 'Проведён'],
    not_posted: ['orange', 'Не проведён'],
    sent: ['blue', 'Отправлен'],
    queued: ['default', 'В очереди'],
    cancelled: ['default', 'Отменён'],
    excluded: ['default', 'Исключён'],
    error: ['red', 'Ошибка'],
};

export default function OneCState({ value }) {
    if (!value) return <Typography.Text type="secondary">Не передавался</Typography.Text>;
    const [color, label] = STATES[value.state] || STATES.sent;
    return (
        <Tooltip title={value.error}>
            <Tag color={color} style={{ margin: 0, whiteSpace: 'nowrap' }}>{label}</Tag>
            {value.number && <div style={{ fontSize: 12, color: '#8c8c8c' }}>{value.number}</div>}
        </Tooltip>
    );
}
