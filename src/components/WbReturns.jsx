import React, { useCallback, useEffect, useState } from 'react';
import { Button, Image, Input, Modal, Popconfirm, Segmented, Space, Table, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { answerWbReturn, getWbReturns } from '../api/wb';
import { fail } from './yandexCommon';

// Набор доступных ответов присылает сам WB по каждой заявке.
const ACTIONS = {
    approve1: 'Одобрить', approve2: 'Одобрить (вариант 2)', autorefund1: 'Вернуть деньги без товара',
    reject1: 'Отклонить: нет дефекта', reject2: 'Отклонить: следы использования',
    reject3: 'Отклонить (вариант 3)', rejectcustom: 'Отклонить со своей причиной',
    approvecc1: 'Одобрить (самовывоз)', confirmreturngoodcc1: 'Товар получен',
};
const url = (value) => (value.startsWith('//') ? `https:${value}` : value);

const WbReturns = () => {
    const [archive, setArchive] = useState(false);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [custom, setCustom] = useState(null);
    const [comment, setComment] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setItems((await getWbReturns(archive)).data);
        } catch (error) {
            setItems([]);
            await fail(error);
        }
        setLoading(false);
    }, [archive]);
    useEffect(() => { load(); }, [load]);

    const answer = async (id, action, text) => {
        try {
            await answerWbReturn({ id, action, comment: text || null });
            message.success('Ответ отправлен в WB');
            setCustom(null);
            setComment('');
            await load();
        } catch (error) {
            await fail(error);
        }
    };

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Segmented value={archive} onChange={setArchive} options={[
                { value: false, label: 'Ждут ответа' }, { value: true, label: 'Архив' },
            ]} />
            <Table size="small" rowKey="id" tableLayout="fixed" loading={loading} dataSource={items}
                pagination={{ pageSize: 20, hideOnSinglePage: true }}
                locale={{ emptyText: 'Заявок нет' }}
                columns={[
                    { title: 'Заявка', render: (_, row) => <div style={{ overflowWrap: 'anywhere' }}>
                        {row.name} · {row.price} ₽
                        <div><Typography.Text type="secondary">
                            {row.created_at ? dayjs(row.created_at).format('DD.MM HH:mm') : ''}
                            {row.nm_id ? ` · ${row.nm_id}` : ''}</Typography.Text></div>
                        <div>{row.comment}</div>
                        {row.answer && <div><Typography.Text type="secondary">
                            Наш ответ: {row.answer}</Typography.Text></div>}
                        <Image.PreviewGroup><Space wrap>{row.photos.map((photo) => (
                            <Image key={photo} src={url(photo)} width={56} />
                        ))}</Space></Image.PreviewGroup>
                    </div> },
                    { title: 'Ответ', width: 280, render: (_, row) => <Space direction="vertical" size={4}>
                        {row.actions.map((action) => (action === 'rejectcustom'
                            ? <Button key={action} size="small" onClick={() => setCustom(row.id)}>
                                {ACTIONS[action]}</Button>
                            : <Popconfirm key={action} okText="Отправить" cancelText="Назад"
                                title={`${ACTIONS[action] || action}? Отменить ответ нельзя.`}
                                onConfirm={() => answer(row.id, action)}>
                                <Button size="small">{ACTIONS[action] || action}</Button>
                            </Popconfirm>))}
                    </Space> },
                ]} />
            <Modal open={!!custom} title="Причина отказа" okText="Отклонить заявку" cancelText="Назад"
                okButtonProps={{ danger: true, disabled: comment.trim().length < 10 }}
                onCancel={() => setCustom(null)} onOk={() => answer(custom, 'rejectcustom', comment.trim())}>
                <Input.TextArea rows={4} maxLength={1000} value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder="Покупатель увидит этот текст. Не короче 10 символов" />
            </Modal>
        </Space>
    );
};

export default WbReturns;
