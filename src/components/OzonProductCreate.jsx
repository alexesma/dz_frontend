import { useEffect, useState } from 'react';
import { Alert, Button, Form, Input, InputNumber, Modal, Select, Space, Tag, message } from 'antd';
import { searchAutopartsByOem } from '../api/autoparts';
import {
    createOzonProduct, findOzonTypes, getOzonAttributes, getOzonAttributeValues,
    getOzonImportStatus, getOzonProductDraft,
} from '../api/ozon';

const errorText = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Не удалось выполнить запрос. Повторите позже.';

function useSearch(load) {
    const [options, setOptions] = useState([]);
    const [query, setQuery] = useState('');
    useEffect(() => {
        let active = true;
        const timer = setTimeout(() => {
            load(query.trim()).then((items) => { if (active) setOptions(items); })
                .catch((error) => { if (active) message.error(errorText(error)); });
        }, 300);
        return () => { active = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [query]);
    return [options, setQuery];
}

function AttributeField({ attribute, category, type }) {
    const dictionary = attribute.dictionary_id > 0;
    const [options, setQuery] = useSearch(async (q) => {
        if (!dictionary) return [];
        const { data } = await getOzonAttributeValues(category, type, attribute.id, q);
        return data.items.map((item) => ({ value: item.id, label: item.value }));
    });
    return <Form.Item
        name={['attributes', String(attribute.id)]}
        label={attribute.name}
        tooltip={attribute.description}
        rules={[{ required: attribute.is_required, message: 'Обязательное поле Ozon' }]}
    >
        {dictionary
            ? <Select showSearch labelInValue filterOption={false} onSearch={setQuery} options={options}
                placeholder="Начните вводить значение" />
            : <Input />}
    </Form.Item>;
}

export default function OzonProductCreate({ onClose, writesEnabled }) {
    const [form] = Form.useForm();
    const [category, setCategory] = useState(null);
    const [attributes, setAttributes] = useState([]);
    const [saving, setSaving] = useState(false);
    const [task, setTask] = useState(null);
    const [result, setResult] = useState(null);
    const [parts, searchParts] = useSearch(async (q) => {
        if (q.length < 3) return [];
        const { data } = await searchAutopartsByOem(q, 20);
        return data.map((part) => ({ value: part.id, label: `${part.brand} ${part.oem_number} · ${part.name}` }));
    });
    const [types, searchTypes] = useSearch(async (q) => {
        if (q.length < 3) return [];
        const { data } = await findOzonTypes(q);
        return data.items.map((item) => ({
            value: `${item.category_id}:${item.type_id}`,
            label: `${item.path ? `${item.path} / ` : ''}${item.name}`,
        }));
    });

    async function pickPart(id) {
        try {
            const { data } = await getOzonProductDraft(id);
            form.setFieldsValue({
                offer_id: data.offer_id,
                name: data.name,
                price: data.price,
                vat_rate: data.vat_rate,
                width: data.width,
                height: data.height,
                length: data.length,
                weight_kg: data.weight_kg,
                images: data.images.join('\n'),
            });
        } catch (error) {
            message.error(errorText(error));
        }
    }

    async function pickType(value) {
        const [categoryId, typeId] = value.split(':').map(Number);
        setCategory({ categoryId, typeId });
        setAttributes([]);
        try {
            const { data } = await getOzonAttributes(categoryId, typeId);
            setAttributes(data.items.filter((item) => item.is_required));
        } catch (error) {
            message.error(errorText(error));
        }
    }

    async function save(values) {
        const entered = values.attributes || {};
        const list = attributes.flatMap((attribute) => {
            const raw = entered[String(attribute.id)];
            if (raw == null || raw === '') return [];
            const entry = typeof raw === 'object'
                ? { dictionary_value_id: raw.value, value: String(raw.label) }
                : { value: String(raw) };
            return [{ id: attribute.id, values: [entry] }];
        });
        setSaving(true);
        try {
            const { data } = await createOzonProduct({
                offer_id: values.offer_id,
                name: values.name,
                price: String(values.price),
                vat_rate: String(values.vat_rate),
                category_id: category.categoryId,
                type_id: category.typeId,
                images: values.images.split('\n').map((url) => url.trim()).filter(Boolean),
                length: values.length,
                width: values.width,
                height: values.height,
                weight_kg: values.weight_kg,
                attributes: list,
            });
            setTask(data.task_id);
            message.success('Ozon принял задачу на создание товара.');
        } catch (error) {
            message.error(errorText(error));
        } finally {
            setSaving(false);
        }
    }

    async function check() {
        try {
            const { data } = await getOzonImportStatus(task);
            setResult(data.items);
        } catch (error) {
            message.error(errorText(error));
        }
    }

    return <Modal open width={760} title="Создать товар в Ozon" onCancel={onClose}
        okText="Отправить в Ozon" cancelText="Закрыть" confirmLoading={saving}
        okButtonProps={{ disabled: !writesEnabled || task != null }}
        onOk={() => form.submit()}>
        {!writesEnabled && <Alert showIcon type="warning" style={{ marginBottom: 12 }}
            message="Создание товаров отключено на сервере (OZON_ALLOW_PRODUCT_WRITES)." />}
        <Form form={form} layout="vertical" onFinish={save}>
            <Form.Item label="Номенклатура DragonZap" name="autopart_id" rules={[{ required: true }]}>
                <Select showSearch filterOption={false} onSearch={searchParts} options={parts}
                    onChange={pickPart} placeholder="Введите артикул (от 3 символов)" />
            </Form.Item>
            <Form.Item label="Тип товара Ozon" name="type" rules={[{ required: true }]}>
                <Select showSearch filterOption={false} onSearch={searchTypes} options={types}
                    onChange={pickType} placeholder="Например: свечи зажигания" />
            </Form.Item>
            <Form.Item label="Артикул Ozon (БРЕНД+артикул)" name="offer_id" rules={[{ required: true }]}>
                <Input />
            </Form.Item>
            <Form.Item label="Название" name="name" rules={[{ required: true }]}><Input /></Form.Item>
            <Space wrap>
                <Form.Item label="Цена, ₽" name="price" rules={[{ required: true }]}>
                    <InputNumber stringMode min={0} precision={2} />
                </Form.Item>
                <Form.Item label="НДС, %" name="vat_rate" rules={[{ required: true }]}>
                    <InputNumber stringMode min={0} max={100} />
                </Form.Item>
                <Form.Item label="Длина, мм" name="length" rules={[{ required: true }]}><InputNumber min={1} precision={0} /></Form.Item>
                <Form.Item label="Ширина, мм" name="width" rules={[{ required: true }]}><InputNumber min={1} precision={0} /></Form.Item>
                <Form.Item label="Высота, мм" name="height" rules={[{ required: true }]}><InputNumber min={1} precision={0} /></Form.Item>
                <Form.Item label="Вес, кг" name="weight_kg" rules={[{ required: true }]}><InputNumber min={0.001} precision={3} /></Form.Item>
            </Space>
            <Form.Item label="Ссылки на фото (по одной в строке)" name="images" rules={[{ required: true }]}>
                <Input.TextArea rows={3} />
            </Form.Item>
            {category && attributes.map((attribute) => (
                <AttributeField key={attribute.id} attribute={attribute}
                    category={category.categoryId} type={category.typeId} />
            ))}
        </Form>
        {task != null && <Space direction="vertical" style={{ width: '100%' }}>
            <Button onClick={check}>Проверить результат (задача {task})</Button>
            {result?.map((row) => <div key={row.offer_id}>
                <Tag color={row.status === 'imported' ? 'green' : 'orange'}>{row.status}</Tag>
                {row.offer_id}
                {row.errors.map((error) => <div key={error.code}>{error.code}: {error.message}</div>)}
            </div>)}
        </Space>}
    </Modal>;
}
