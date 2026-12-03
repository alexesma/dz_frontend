import { useState } from 'react';
import { Alert, Button, Input, Modal, Select, Space, Table, Tabs, Typography, message } from 'antd';
import {
    getOzonChatHistory, getOzonPremium, openOzonArbitration, sendOzonText,
} from '../api/ozon';

const issue = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Сервер не ответил. Повторите позже.';

function Section({ section, hint, columns, reply, writesEnabled }) {
    const [items, setItems] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [target, setTarget] = useState(null);
    const [history, setHistory] = useState([]);
    const [text, setText] = useState('');
    const [sending, setSending] = useState(false);

    async function load() {
        setLoading(true);
        setError('');
        try {
            const { data } = await getOzonPremium(section);
            setItems(data.items);
        } catch (err) {
            setItems(null);
            setError(issue(err));
        } finally {
            setLoading(false);
        }
    }

    async function open(row) {
        setTarget(row);
        setText('');
        setHistory([]);
        if (section === 'chats') {
            try {
                const { data } = await getOzonChatHistory(row.chat_id);
                setHistory([...data.items].reverse());
            } catch (err) {
                message.error(issue(err));
            }
        }
    }

    async function send() {
        setSending(true);
        try {
            const id = target.chat_id || target.id;
            await sendOzonText(section, id, { text, sku: target.sku ?? undefined });
            message.success('Отправлено.');
            setTarget(null);
        } catch (err) {
            message.error(issue(err));
        } finally {
            setSending(false);
        }
    }

    const actionColumn = reply && (section === 'chats' || writesEnabled) && {
        title: '', width: 130,
        render: (_, row) => <Button size="small" onClick={() => open(row)}>{reply}</Button>,
    };

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Button type="primary" loading={loading} onClick={load}>Загрузить</Button>
        <Typography.Text type="secondary">{hint}</Typography.Text>
        {error && <Alert showIcon type="warning" message={error} />}
        {items && <Table size="small" className="ozon-table" tableLayout="fixed" dataSource={items}
            rowKey={(row, index) => row.id || row.chat_id || index}
            pagination={{ pageSize: 30, hideOnSinglePage: true }}
            columns={[...columns, ...(actionColumn ? [actionColumn] : [])]} />}
        {target && <Modal open title={reply} okText="Отправить" cancelText="Отмена"
            confirmLoading={sending} okButtonProps={{ disabled: !text.trim() || !writesEnabled }}
            onOk={send} onCancel={() => { if (!sending) setTarget(null); }}>
            <Space direction="vertical" style={{ width: '100%' }}>
                {!writesEnabled && <Alert showIcon type="info" message="Отправка отключена на сервере." />}
                {target.text && <Typography.Paragraph>{target.text}</Typography.Paragraph>}
                {history.map((item) => <div key={item.id}>
                    <b>{item.user === 'Seller' ? 'Мы' : 'Покупатель'}:</b> {item.text}
                </div>)}
                <Input.TextArea rows={4} value={text} maxLength={4000}
                    onChange={(event) => setText(event.target.value)} />
            </Space>
        </Modal>}
    </Space>;
}

function Arbitration({ writesEnabled }) {
    const [numbers, setNumbers] = useState([]);
    const [saving, setSaving] = useState(false);

    async function open() {
        setSaving(true);
        try {
            await openOzonArbitration(numbers);
            message.success('Арбитраж по отправлениям открыт.');
            setNumbers([]);
        } catch (err) {
            message.error(issue(err));
        } finally {
            setSaving(false);
        }
    }

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Typography.Text type="secondary">
            Если Ozon не принял отправления на складе, укажите их номера и откройте арбитраж.
        </Typography.Text>
        <Select mode="tags" style={{ width: '100%' }} value={numbers} onChange={setNumbers}
            tokenSeparators={[' ', ',']} placeholder="Номера отправлений" />
        <Button type="primary" loading={saving} disabled={!writesEnabled || !numbers.length} onClick={open}>Открыть арбитраж</Button>
        {!writesEnabled && <Alert showIcon type="info" message="Изменения отключены на сервере." />}
    </Space>;
}

const text = (title, dataIndex, width) => ({ title, dataIndex, width, ellipsis: true });

const premiumTabs = (writesEnabled) => [
    { key: 'chats', label: 'Чаты', children: <Section section="chats" reply="Открыть" writesEnabled={writesEnabled}
        hint="Чаты с покупателями. Доступны на платном тарифе Ozon."
        columns={[text('Чат', 'chat_id', 260), text('Статус', 'chat_status', 140), text('Тип', 'chat_type', 140),
            text('Создан', 'created_at', 200), text('Непрочитано', 'unread_count', 130)]} /> },
    { key: 'reviews', label: 'Отзывы', children: <Section section="reviews" reply="Ответить" writesEnabled={writesEnabled}
        hint="Отзывы о товарах. Доступны на платном тарифе Ozon."
        columns={[text('SKU', 'sku', 120), text('Оценка', 'rating', 90), text('Текст', 'text'),
            text('Статус', 'status', 130), text('Дата', 'published_at', 200)]} /> },
    { key: 'questions', label: 'Вопросы', children: <Section section="questions" reply="Ответить" writesEnabled={writesEnabled}
        hint="Вопросы покупателей. Доступны на платном тарифе Ozon."
        columns={[text('SKU', 'sku', 120), text('Вопрос', 'text'), text('Статус', 'status', 130),
            text('Ответов', 'answers_count', 100), text('Дата', 'published_at', 200)]} /> },
    { key: 'passes', label: 'Пропуска', children: <Section section="passes"
        hint="Пропуска на въезд для поставок на склады Ozon."
        columns={[text('Водитель', 'driver_name'), text('Номер авто', 'car_number', 160),
            text('Время', 'arrival_time', 200), text('Статус', 'status', 140)]} /> },
    { key: 'arbitration', label: 'Арбитраж', children: <Arbitration writesEnabled={writesEnabled} /> },
];

export default function OzonPremium({ writesEnabled }) {
    return <Tabs size="small" items={premiumTabs(writesEnabled)} />;
}
