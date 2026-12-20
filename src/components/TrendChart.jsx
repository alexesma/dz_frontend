import React from 'react';
import dayjs from 'dayjs';

const WIDTH = 360;
const HEIGHT = 200;
const LEFT = 52;
const RIGHT = 12;
const TOP = 12;
const BOTTOM = 28;
const GIB = 1024 ** 3;

// График с осями: по вертикали гигабайты, по горизонтали даты.
const TrendChart = ({ data, valueKey, color }) => {
    const points = (data || [])
        .filter((item) => item[valueKey] != null)
        .map((item) => ({ time: dayjs(item.created_at).valueOf(), value: item[valueKey] / GIB }));
    if (points.length < 2) return <span>Нет данных для графика</span>;

    const values = points.map((point) => point.value);
    const pad = (Math.max(...values) - Math.min(...values)) * 0.1 || 0.5;
    const low = Math.max(0, Math.min(...values) - pad);
    const high = Math.max(...values) + pad;
    const from = points[0].time;
    const to = points[points.length - 1].time;
    const x = (time) => LEFT + ((time - from) / (to - from || 1)) * (WIDTH - LEFT - RIGHT);
    const y = (value) => TOP + ((high - value) / (high - low)) * (HEIGHT - TOP - BOTTOM);
    const steps = [0, 1, 2, 3];

    return (
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ width: '100%', display: 'block' }}>
            {steps.map((step) => {
                const value = low + ((high - low) * step) / 3;
                return (
                    <g key={step}>
                        <line x1={LEFT} x2={WIDTH - RIGHT} y1={y(value)} y2={y(value)} stroke="#e8e8e8" />
                        <text x={LEFT - 6} y={y(value) + 4} textAnchor="end" fontSize="11" fill="#666">
                            {value.toFixed(1)} ГБ
                        </text>
                    </g>
                );
            })}
            {steps.map((step) => {
                const time = from + ((to - from) * step) / 3;
                return (
                    <text key={step} x={x(time)} y={HEIGHT - 8} fontSize="11" fill="#666"
                        textAnchor={step === 0 ? 'start' : step === 3 ? 'end' : 'middle'}>
                        {dayjs(time).format('DD.MM')}
                    </text>
                );
            })}
            <line x1={LEFT} x2={LEFT} y1={TOP} y2={HEIGHT - BOTTOM} stroke="#bfbfbf" />
            <line x1={LEFT} x2={WIDTH - RIGHT} y1={HEIGHT - BOTTOM} y2={HEIGHT - BOTTOM} stroke="#bfbfbf" />
            <polyline fill="none" stroke={color} strokeWidth="2"
                points={points.map((point) => `${x(point.time)},${y(point.value)}`).join(' ')} />
        </svg>
    );
};

export default TrendChart;
