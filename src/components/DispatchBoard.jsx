import React from 'react';
import { Button, Table, Tag } from 'antd';
import dayjs from 'dayjs';

export default function DispatchBoard({ departureKey, orders, clock, loading, page, total, onPage, onSelect, selected }) {
    const groups = new Map();
    for (const row of orders) {
        const key = departureKey(row);
        if (!groups.has(key)) groups.set(key, {
            key, plan: row.dispatch, receivedDay: row.received_day, name: row.customer_name, ids: [], counts: {}, check: false,
        });
        const group = groups.get(key);
        group.ids.push(row.id);
        group.check ||= row.actions.includes('check_source');
        for (const [field, value] of Object.entries(row.counts)) {
            group.counts[field] = (group.counts[field] || 0) + value;
        }
    }
    return <Table className="assembly-table" tableLayout="fixed" size="small" loading={loading} dataSource={[...groups.values()]}
        style={{ marginBottom: 12 }}
        pagination={{ current: page, pageSize: 10, total, showSizeChanger: false,
            onChange: onPage, showTotal: n => `Групп отгрузки · ${n}` }}
        columns={[
            { title: 'Клиент', key: 'name', render: (_, r) => <><strong>{r.name}</strong>
                <div>Заказов · {r.ids.length}</div></> },
            { title: 'Сборка / машина · МСК', key: 'time', render: (_, { plan, counts, receivedDay }) => {
                if (!plan) return <Tag>
                    Без графика{receivedDay && ` · поступили ${dayjs(receivedDay).format('DD.MM.YYYY')}`}
                </Tag>;
                const left = (Date.parse(plan.ready) - clock) / 60000;
                const late = counts.ready < counts.outstanding && left < 0;
                return <Tag color={late ? 'red' : left >= 0 && left <= plan.warning_minutes ? 'orange' : 'blue'}>
                    {dayjs(plan.day).format('DD.MM')} · {plan.ready.slice(11, 16)} / {plan.pickup.slice(11, 16)}
                    {late && ' · срок вышел'}
                </Tag>;
            } },
            { title: 'Собрано на складе', key: 'own', render: (_, { counts: c }) => `${c.own_picked} / ${c.own_ordered}` },
            { title: 'Поставщики', key: 'supplier', render: (_, { counts: c }) => <>
                Получено {c.received} · ожидаем {c.supplier_waiting || 0}
                <div>{c.supplier_refused > 0 && <Tag color="red">Отказ поставщика · {c.supplier_refused}</Tag>}
                    {c.reordered > 0 && <Tag color="blue">Перезаказ · {c.reordered}</Tag>}</div>
            </> },
            { title: 'К реализации', key: 'ready', render: (_, { counts: c, check }) => <>
                <Tag color={check ? 'red' : !c.outstanding ? 'default' : c.ready === c.outstanding ? 'green' : 'orange'}>
                    {check ? 'Проверить источник' : !c.outstanding ? 'Нет к отгрузке' : `Готово ${c.ready} из ${c.outstanding}`}
                </Tag>
                {c.rejected > 0 && <div>Отказ клиенту · {c.rejected}</div>}
            </> },
            { title: '', key: 'open', render: (_, r) => <Button size="small" disabled={loading}
                type={selected === r.key ? 'primary' : 'default'} onClick={() => onSelect(r)}>
                {selected === r.key ? 'Выбрано' : 'Открыть'}
            </Button> },
        ]} />;
}
