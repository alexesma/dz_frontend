import { useState } from 'react';
import { Button, DatePicker, InputNumber, Input, Modal, Select, Space, Table, Typography, message } from 'antd';
import dayjs from 'dayjs';
import {
    createOzonReport, getOzonReportFiles, getOzonRfbsReturn, getOzonRfbsReturns, ozonRfbsAction,
} from '../api/ozon';

const issue = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Сервер не ответил. Повторите позже.';

export function OzonReportFiles() {
    const [items, setItems] = useState(null);
    const [loading, setLoading] = useState(false);
    const [creating, setCreating] = useState('');
    const [period, setPeriod] = useState([dayjs().subtract(30, 'day'), dayjs()]);

    async function load() {
        setLoading(true);
        try {
            const { data } = await getOzonReportFiles();
            setItems(data.items);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }

    async function create(kind) {
        setCreating(kind);
        try {
            await createOzonReport({
                kind, start: period?.[0]?.format('YYYY-MM-DD'), end: period?.[1]?.format('YYYY-MM-DD'),
            });
            message.success('Отчёт запрошен. Через минуту обновите список.');
            await load();
        } catch (error) {
            message.error(issue(error));
        } finally {
            setCreating('');
        }
    }

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Space wrap>
            <DatePicker.RangePicker value={period} onChange={setPeriod}
                disabledDate={(value) => value.isAfter(dayjs(), 'day')} />
            <Button loading={creating === 'postings'} disabled={Boolean(creating) || !period} onClick={() => create('postings')}>Отчёт по отправлениям</Button>
            <Button loading={creating === 'products'} disabled={Boolean(creating)} onClick={() => create('products')}>Отчёт по товарам</Button>
            <Button loading={creating === 'marked'} disabled={Boolean(creating) || !period} onClick={() => create('marked')}>Продажи с маркировкой (за месяц начала периода)</Button>
            <Button type="primary" loading={loading} onClick={load}>Обновить список</Button>
        </Space>
        <Typography.Text type="secondary">Ozon формирует отчёт не мгновенно. Готовый файл скачивается по ссылке.</Typography.Text>
        {items && <Table size="small" rowKey="code" className="ozon-table" tableLayout="fixed"
            dataSource={items} pagination={{ pageSize: 30, hideOnSinglePage: true }}
            columns={[
                { title: 'Код', dataIndex: 'code', width: 260 },
                { title: 'Тип', dataIndex: 'report_type', width: 200 },
                { title: 'Статус', dataIndex: 'status', width: 140 },
                { title: 'Создан', dataIndex: 'created_at', width: 200 },
                { title: 'Файл', dataIndex: 'file',
                    render: (url, row) => url
                        ? <a href={url} target="_blank" rel="noreferrer">Скачать</a>
                        : (row.error || '—') },
            ]} />}
    </Space>;
}

export function RfbsReturns({ writesEnabled }) {
    const [items, setItems] = useState(null);
    const [nextId, setNextId] = useState(null);
    const [loading, setLoading] = useState(false);
    const [target, setTarget] = useState(null);
    const [details, setDetails] = useState(null);
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);

    async function load(lastId) {
        setLoading(true);
        try {
            const { data } = await getOzonRfbsReturns(lastId ? { last_id: lastId } : {});
            setItems((previous) => lastId ? [...previous, ...data.items] : data.items);
            setNextId(data.next_id);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }

    async function open(row) {
        setTarget(row.id);
        setDetails(null);
        setForm({});
        try {
            const { data } = await getOzonRfbsReturn(row.id);
            setDetails(data);
        } catch (error) {
            message.error(issue(error));
            setTarget(null);
        }
    }

    async function act() {
        setSaving(true);
        try {
            await ozonRfbsAction(target, form);
            message.success('Ozon принял команду.');
            setTarget(null);
            await load();
        } catch (error) {
            message.error(issue(error));
        } finally {
            setSaving(false);
        }
    }

    const rejection = [-1, -10].includes(form.id);
    const compensation = form.id === 1020;
    const valid = form.id != null && (!rejection || (form.rejection_reason_id && form.comment?.trim()))
        && (!compensation || Number(form.compensation_amount) > 0);
    return <Space direction="vertical" style={{ width: '100%' }}>
        <Button type="primary" loading={loading} onClick={() => load()}>Загрузить возвраты rFBS</Button>
        <Typography.Text type="secondary">Возвраты отправлений, которые доставляет сам продавец.</Typography.Text>
        {items && <Table size="small" rowKey="id" className="ozon-table" tableLayout="fixed"
            dataSource={items} pagination={{ pageSize: 25, hideOnSinglePage: true }}
            columns={[
                { title: 'Возврат', dataIndex: 'number', width: 160, render: (v, row) => v || row.id },
                { title: 'Отправление', dataIndex: 'posting_number', width: 200 },
                { title: 'Товар', dataIndex: 'product' },
                { title: 'Статус', dataIndex: 'state', width: 200 },
                ...(writesEnabled ? [{ title: 'Действия', width: 200, render: (_, row) =>
                    <Button size="small" disabled={Boolean(target)} onClick={() => open(row)}>Открыть заявку</Button>,
                }] : []),
            ]} />}
        {nextId && <Button loading={loading} onClick={() => load(nextId)}>Загрузить ещё</Button>}
        {target && <Modal open title="Действие по возврату rFBS" okText="Отправить в Ozon" cancelText="Отмена"
            confirmLoading={saving} okButtonProps={{ disabled: !valid }}
            closable={Boolean(details) && !saving} maskClosable={false}
            cancelButtonProps={{ disabled: !details || saving }}
            onCancel={() => { if (details && !saving) setTarget(null); }} onOk={act}>
            <Space direction="vertical" style={{ width: '100%' }}>
                <Select style={{ width: '100%' }} placeholder="Выберите действие" loading={!details}
                    notFoundContent="Ozon не предлагает действий для этой заявки"
                    value={form.id} onChange={(id) => setForm({ id })}
                    options={details?.actions.map(({ id, name }) => ({ value: id, label: name }))} />
                {rejection && <Select style={{ width: '100%' }} placeholder="Причина отклонения"
                    value={form.rejection_reason_id}
                    onChange={(id) => setForm({ ...form, rejection_reason_id: id })}
                    options={details?.reasons.map(({ id, name }) => ({ value: id, label: name }))} />}
                {compensation && <InputNumber stringMode min="0.01" precision={2}
                    style={{ width: '100%' }} placeholder="Сумма частичной компенсации"
                    value={form.compensation_amount}
                    onChange={(value) => setForm({ ...form, compensation_amount: value })} />}
                {form.id != null && <Input.TextArea rows={3} maxLength={1000} placeholder="Комментарий"
                    value={form.comment} onChange={(event) => setForm({ ...form, comment: event.target.value })} />}
            </Space>
        </Modal>}
    </Space>;
}
