import React, { useCallback, useEffect, useState } from 'react';
import { Button, Input, Modal, Popconfirm, Select, Space, Table, Tag, Typography, message } from 'antd';
import dayjs from 'dayjs';
import {
    deliverWbSupply, getWbPoints, getWbSupplies, getWbSupplyBarcode, saveWbShipping,
} from '../api/wb';
import { printImages } from '../utils/wbStickers';
import { fail } from './yandexCommon';

const CARGO = { 1: 'обычный груз', 2: 'сверхгабарит', 3: 'крупный груз' };

const ShippingModal = ({ supply, onClose, onDone }) => {
    const [city, setCity] = useState('');
    const [date, setDate] = useState(dayjs().add(1, 'day').format('YYYY-MM-DD'));
    const [points, setPoints] = useState([]);
    const [point, setPoint] = useState();
    const [type, setType] = useState('selfShipping');
    const [busy, setBusy] = useState(false);

    const search = async () => {
        if (city.trim().length < 2) return;
        setBusy(true);
        try {
            const { data } = await getWbPoints(supply.id, { city: city.trim(), date });
            setPoints(data);
            setPoint(undefined);
            if (!data.length) message.warning('Пунктов отгрузки на эту дату не нашлось');
        } catch (error) {
            await fail(error);
        }
        setBusy(false);
    };
    const save = async () => {
        try {
            await saveWbShipping(supply.id, { point_id: point, type, date });
            message.success('Параметры отгрузки сохранены');
            onDone();
        } catch (error) {
            await fail(error);
        }
    };

    return (
        <Modal open title={`Отгрузка поставки ${supply.id}`} onCancel={onClose} onOk={save}
            okText="Сохранить" cancelText="Отмена" okButtonProps={{ disabled: !point }}>
            <Space direction="vertical" style={{ width: '100%' }}>
                <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
                <Input.Search placeholder="Город, например Москва" enterButton="Найти пункты"
                    loading={busy} value={city} onSearch={search}
                    onChange={(event) => setCity(event.target.value)} />
                <Select showSearch optionFilterProp="label" style={{ width: '100%' }} value={point}
                    onChange={setPoint} placeholder="Пункт отгрузки"
                    options={points.map((item) => ({
                        value: item.id, label: `${item.name} · ${item.address}`,
                    }))} />
                <Select style={{ width: '100%' }} value={type} onChange={setType} options={[
                    { value: 'selfShipping', label: 'Везём сами' },
                    { value: 'transportCompany', label: 'Транспортная компания (нужна ЭТрН в кабинете WB)' },
                ]} />
            </Space>
        </Modal>
    );
};

const WbSupplies = () => {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [shipping, setShipping] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setItems((await getWbSupplies()).data);
        } catch (error) {
            await fail(error);
        }
        setLoading(false);
    }, []);
    useEffect(() => { load(); }, [load]);

    const run = async (request, text) => {
        try {
            await request();
            if (text) message.success(text);
            await load();
        } catch (error) {
            await fail(error);
        }
    };

    return (
        <>
            <Button size="small" onClick={load} loading={loading} style={{ marginBottom: 8 }}>
                Обновить поставки</Button>
            <Table size="small" rowKey="id" tableLayout="fixed" loading={loading} dataSource={items}
                pagination={false} locale={{ emptyText: 'Поставок пока нет: они появятся после сборки' }}
                columns={[
                    { title: 'Поставка', render: (_, row) => <>
                        <strong>{row.id}</strong>
                        <div><Typography.Text type="secondary">
                            {row.name} · {CARGO[row.cargo_type] || ''}</Typography.Text></div>
                    </> },
                    { title: 'Заданий', dataIndex: 'count', width: 90 },
                    { title: 'Отгрузка', width: '22%', render: (_, row) => (row.point_id
                        ? `пункт ${row.point_id}${row.shipping_date ? ` · ${dayjs(row.shipping_date).format('DD.MM')}` : ''}`
                        : 'не задана') },
                    { title: '', width: 200, render: (_, row) => (row.done
                        ? <Space direction="vertical" size={4}>
                            <Tag color="green">в доставке</Tag>
                            <Button size="small" onClick={() => run(async () => {
                                const { data } = await getWbSupplyBarcode(row.id);
                                await printImages([data.file]);
                            })}>QR-код поставки</Button>
                        </Space>
                        : <Space direction="vertical" size={4}>
                            <Button size="small" onClick={() => setShipping(row)}>Куда отгружаем</Button>
                            <Popconfirm title="Передать поставку в доставку? Добавить в неё задания после этого нельзя."
                                okText="Передать" cancelText="Назад"
                                onConfirm={() => run(() => deliverWbSupply(row.id), 'Поставка в доставке')}>
                                <Button size="small" type="primary">Передать в доставку</Button>
                            </Popconfirm>
                        </Space>) },
                ]} />
            {shipping && <ShippingModal supply={shipping} onClose={() => setShipping(null)}
                onDone={() => { setShipping(null); load(); }} />}
        </>
    );
};

export default WbSupplies;
