import React, { useCallback, useEffect, useState } from 'react';
import { Button, Input, Modal, Segmented, Space, Table, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { answerWbReview, getWbReviews } from '../api/wb';
import { fail } from './yandexCommon';

const WbReviews = () => {
    const [kind, setKind] = useState('feedbacks');
    const [answered, setAnswered] = useState(false);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [target, setTarget] = useState(null);
    const [text, setText] = useState('');
    const [sending, setSending] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setItems((await getWbReviews({ kind, answered })).data);
        } catch (error) {
            setItems([]);
            await fail(error);
        }
        setLoading(false);
    }, [kind, answered]);
    useEffect(() => { load(); }, [load]);

    const send = async () => {
        setSending(true);
        try {
            await answerWbReview({ kind, id: target.id, text: text.trim() });
            message.success('Ответ отправлен в WB');
            setTarget(null);
            await load();
        } catch (error) {
            await fail(error);
        }
        setSending(false);
    };

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Space wrap>
                <Segmented value={kind} onChange={setKind} options={[
                    { value: 'feedbacks', label: 'Отзывы' }, { value: 'questions', label: 'Вопросы' },
                ]} />
                <Segmented value={answered} onChange={setAnswered} options={[
                    { value: false, label: 'Без ответа' }, { value: true, label: 'С ответом' },
                ]} />
            </Space>
            <Table size="small" rowKey="id" tableLayout="fixed" loading={loading} dataSource={items}
                pagination={{ pageSize: 20, hideOnSinglePage: true }}
                locale={{ emptyText: 'Ничего нет' }}
                columns={[
                    { title: kind === 'feedbacks' ? 'Отзыв' : 'Вопрос', render: (_, row) => (
                        <div style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>
                            <Typography.Text type="secondary">
                                {row.created_at ? dayjs(row.created_at).format('DD.MM HH:mm') : ''}
                                {` · ${row.article || ''} ${row.name || ''}`}
                                {row.rating ? ` · оценка ${row.rating}` : ''}
                            </Typography.Text>
                            <div>{row.text || 'Без текста'}</div>
                            {row.answer && <div><Typography.Text type="secondary">
                                Наш ответ: {row.answer}</Typography.Text></div>}
                        </div>
                    ) },
                    { title: '', width: 120, render: (_, row) => !row.answer
                        && <Button size="small" onClick={() => { setTarget(row); setText(''); }}>
                            Ответить</Button> },
                ]} />
            <Modal open={!!target} title="Ответ покупателю" okText="Отправить" cancelText="Отмена"
                confirmLoading={sending} okButtonProps={{ disabled: text.trim().length < 2 }}
                onCancel={() => setTarget(null)} onOk={send}>
                <Typography.Paragraph type="secondary" style={{ whiteSpace: 'pre-line' }}>
                    {target?.text}</Typography.Paragraph>
                <Input.TextArea rows={5} maxLength={5000} value={text}
                    onChange={(event) => setText(event.target.value)} />
            </Modal>
        </Space>
    );
};

export default WbReviews;
