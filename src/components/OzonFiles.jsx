import { useState } from 'react';
import { Button, DatePicker, InputNumber, Input, Modal, Popconfirm, Space, Table, Typography, message } from 'antd';
import dayjs from 'dayjs';
import {
    createOzonReport, getOzonReportFiles, getOzonRfbsReturns, ozonRfbsAction,
} from '../api/ozon';

const issue = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Сервер не ответил. Повторите позже.';

export function OzonReportFiles() {
    const [items, setItems] = useState(null);
    const [loading, setLoading] = useState(false);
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
        try {
            await createOzonReport({
                kind, start: period?.[0]?.format('YYYY-MM-DD'), end: period?.[1]?.format('YYYY-MM-DD'),
            });
            message.success('Отчёт запрошен. Через минуту обновите список.');
            await load();
        } catch (error) {
            message.error(issue(error));
        }
    }

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Space wrap>
            <DatePicker.RangePicker value={period} onChange={setPeriod}
                disabledDate={(value) => value.isAfter(dayjs(), 'day')} />
            <Button onClick={() => create('postings')}>Отчёт по отправлениям</Button>
            <Button onClick={() => create('products')}>Отчёт по товарам</Button>
            <Button onClick={() => create('marked')}>Продажи с маркировкой (за месяц начала периода)</Button>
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
    const [loading, setLoading] = useState(false);
    const [rejecting, setRejecting] = useState(null);
    const [form, setForm] = useState({ comment: '', reason: null });
    const [refund, setRefund] = useState(null);

    async function load() {
        setLoading(true);
        try {
            const { data } = await getOzonRfbsReturns();
            setItems(data.items);
        } catch (error) {
            message.error(issue(error));
        } finally {
            setLoading(false);
        }
    }

    async function act(id, action, data = {}) {
        try {
            await ozonRfbsAction(id, action, data);
            message.success('Ozon принял команду.');
            setRejecting(null);
            await load();
        } catch (error) {
            message.error(issue(error));
        }
    }

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Button type="primary" loading={loading} onClick={load}>Загрузить возвраты rFBS</Button>
        <Typography.Text type="secondary">Возвраты отправлений, которые доставляет сам продавец. Для доставки Ozon список пуст.</Typography.Text>
        {items && <Table size="small" rowKey="id" className="ozon-table" tableLayout="fixed"
            dataSource={items} pagination={{ pageSize: 30, hideOnSinglePage: true }}
            columns={[
                { title: 'Возврат', dataIndex: 'number', width: 160, render: (v, row) => v || row.id },
                { title: 'Отправление', dataIndex: 'posting_number', width: 200 },
                { title: 'Товар', dataIndex: 'product' },
                { title: 'Статус', dataIndex: 'state', width: 200 },
                ...(writesEnabled ? [{ title: 'Действия', width: 330, render: (_, row) => <Space>
                    <Button size="small" onClick={() => act(row.id, 'receive')}>Принять товар</Button>
                    <Button size="small" onClick={() => setRejecting(row)}>Отклонить</Button>
                    <Popconfirm title="Вернуть деньги покупателю?" description={<InputNumber min={0} precision={2}
                        value={refund} onChange={setRefund} placeholder="Сумма, пусто — полная" />}
                    onConfirm={() => act(row.id, 'money', refund ? { refund_amount: String(refund) } : {})}>
                        <Button size="small">Вернуть деньги</Button>
                    </Popconfirm>
                </Space> }] : []),
            ]} />}
        {rejecting && <Modal open title="Отклонить возврат" okText="Отклонить" cancelText="Отмена"
            onCancel={() => setRejecting(null)}
            onOk={() => act(rejecting.id, 'reject', { comment: form.comment, rejection_reason_id: form.reason })}>
            <Space direction="vertical" style={{ width: '100%' }}>
                <InputNumber style={{ width: '100%' }} placeholder="ID причины отказа Ozon" value={form.reason}
                    onChange={(value) => setForm({ ...form, reason: value })} />
                <Input.TextArea rows={4} placeholder="Комментарий покупателю" value={form.comment}
                    onChange={(event) => setForm({ ...form, comment: event.target.value })} />
            </Space>
        </Modal>}
    </Space>;
}
