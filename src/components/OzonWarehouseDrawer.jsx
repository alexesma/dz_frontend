import { useState } from 'react';
import { Alert, Button, Descriptions, Drawer, Input, Modal, Space, Table, Tag, Typography, message } from 'antd';
import { getOzonDeliveryMethods, getOzonWarehouseOperation, renameOzonWarehouse } from '../api/ozon';

const DAYS = {
    MONDAY: 'Пн', TUESDAY: 'Вт', WEDNESDAY: 'Ср', THURSDAY: 'Чт',
    FRIDAY: 'Пт', SATURDAY: 'Сб', SUNDAY: 'Вс',
};
const MILE = { DROP_OFF: 'Привозим в пункт Ozon', DROPOFF: 'Привозим в пункт Ozon', PICK_UP: 'Забирает курьер', PICKUP: 'Забирает курьер' };
const STATUS = {
    active: ['Активен', 'green'], enabled: ['Активен', 'green'],
    archived: ['В архиве', 'default'], archive: ['В архиве', 'default'],
    disabled: ['Отключён', 'red'], inactive: ['Неактивен', 'default'], new: ['Новый', 'blue'],
    paused: ['Приостановлен', 'orange'], created: ['Создан', 'blue'],
};
const issue = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail : 'Не удалось получить ответ Ozon.';

function warehouseScheme(data) {
    if (data.is_rfbs === true) return data.is_express ? 'rFBS Express' : 'rFBS';
    if (data.is_rfbs === false) return 'FBS';
    return data.warehouse_type || '—';
}

function warehouseMile(data) {
    const value = data.first_mile?.type;
    return MILE[value] || value || '—';
}

export function WarehouseScheme({ data }) {
    return <Tag color={data.is_rfbs ? 'blue' : 'cyan'}>{warehouseScheme(data)}</Tag>;
}

export function WarehouseMile({ data }) {
    return warehouseMile(data);
}

export function WarehouseStatus({ row }) {
    const status = row.data.is_archived ? 'archived' : row.status?.toLowerCase();
    const [label, color] = STATUS[status] || [row.status || '—', 'default'];
    return <Tag color={color} title={row.status}>{label}</Tag>;
}

export default function OzonWarehouseDrawer({ row, onClose, canEdit, onUpdated }) {
    const [methods, setMethods] = useState(null);
    const [name, setName] = useState(row.data.name || '');
    const [editing, setEditing] = useState(false);
    const [working, setWorking] = useState(false);
    const [operation, setOperation] = useState(null);
    const [error, setError] = useState('');
    const { data } = row;
    const mile = data.first_mile;
    const archived = data.is_archived || ['archive', 'archived'].includes(row.status?.toLowerCase());
    const canRename = canEdit && !archived && warehouseScheme(data) === 'FBS';

    async function run(task) {
        setWorking(true);
        setError('');
        try { await task(); } catch (err) { setError(issue(err)); } finally { setWorking(false); }
    }

    async function rename() {
        const { data: result } = await renameOzonWarehouse(row.id, name.trim());
        setOperation({ id: result.operation_id, status: 'IN_PROGRESS' });
        setEditing(false);
    }

    async function check() {
        const { data: result } = await getOzonWarehouseOperation(operation.id);
        setOperation({ ...result, id: operation.id });
        if (result.status === 'SUCCESS') {
            message.success('Ozon подтвердил изменение склада.');
            await onUpdated();
        }
    }

    return <Drawer open className="ozon-order-drawer" width="min(620px, 100vw)"
        title={data.name || `Склад ${row.id}`} onClose={onClose}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            {error && <Alert showIcon type="error" message={error} />}
            <Descriptions column={1} size="small" bordered>
                <Descriptions.Item label="ID склада Ozon">
                    <Typography.Text copyable>{row.id}</Typography.Text>
                </Descriptions.Item>
                <Descriptions.Item label="Схема">{warehouseScheme(data)}</Descriptions.Item>
                <Descriptions.Item label="Статус"><WarehouseStatus row={row} /></Descriptions.Item>
                <Descriptions.Item label="Адрес">{data.address_info?.address || '—'}</Descriptions.Item>
                <Descriptions.Item label="Часовой пояс">{data.address_info?.utc || '—'}</Descriptions.Item>
                <Descriptions.Item label="Передача заказов">{warehouseMile(data)}</Descriptions.Item>
                {mile?.dropoff_point_id && <Descriptions.Item label="ID пункта передачи">{mile.dropoff_point_id}</Descriptions.Item>}
                {mile?.timeslot_from && <Descriptions.Item label="Таймслот">
                    {[mile.timeslot_from, mile.timeslot_to].filter(Boolean).join(' – ')}
                </Descriptions.Item>}
                <Descriptions.Item label="Рабочие дни">
                    {(data.working_days || []).map((day) => DAYS[day] || day).join(', ') || '—'}
                </Descriptions.Item>
                <Descriptions.Item label="Время на отгрузку">
                    {data.cut_in_time != null ? `${data.cut_in_time} мин.` : '—'}
                </Descriptions.Item>
                <Descriptions.Item label="Лимит отправлений">
                    {data.has_postings_limit === false ? 'Без лимита' : data.postings_limit ?? '—'}
                </Descriptions.Item>
            </Descriptions>
            {canRename && <Button disabled={working || operation?.status === 'IN_PROGRESS'} onClick={() => {
                setName(data.name || '');
                setEditing(true);
            }}>Переименовать в Ozon</Button>}
            {operation && <Space wrap>
                <Tag color={operation.status === 'SUCCESS' ? 'green' : operation.status === 'ERROR' ? 'red' : 'blue'}>
                    {operation.status === 'SUCCESS' ? 'Подтверждено' : operation.status === 'ERROR' ? 'Ozon отклонил изменение' : 'Ozon обрабатывает изменение'}
                </Tag>
                {operation.error?.message && <Typography.Text type="danger">{operation.error.message}</Typography.Text>}
                {!['SUCCESS', 'ERROR'].includes(operation.status) && <Button loading={working} onClick={() => run(check)}>Проверить операцию</Button>}
            </Space>}
            {(data.is_rfbs || warehouseScheme(data).startsWith('rFBS')) && <>
                <Button loading={working} onClick={() => run(async () => {
                    const { data: response } = await getOzonDeliveryMethods({ warehouse_id: row.id });
                    setMethods(response.items);
                })}>Загрузить способы доставки rFBS</Button>
                {methods && <Table size="small" rowKey="id" pagination={false} tableLayout="fixed"
                    dataSource={methods} locale={{ emptyText: 'Ozon не вернул способы доставки' }} columns={[
                        { title: 'Способ доставки', dataIndex: 'name' },
                        { title: 'Статус', dataIndex: 'status', width: 120 },
                        { title: 'ID', dataIndex: 'id', width: 140 },
                    ]} />}
            </>}
        </Space>
        {editing && <Modal open title="Переименовать склад FBS в Ozon" okText="Отправить в Ozon" cancelText="Отмена"
            onCancel={() => { if (!working) setEditing(false); }}
            confirmLoading={working} okButtonProps={{ disabled: !name.trim() || name.trim() === data.name }}
            onOk={() => run(rename)}>
            {error && <Alert showIcon type="error" message={error} style={{ marginBottom: 8 }} />}
            <Input aria-label="Новое название склада" maxLength={255} value={name}
                onChange={(event) => setName(event.target.value)} />
        </Modal>}
    </Drawer>;
}
