import { useEffect, useState } from 'react';
import { Alert, Button, Form, InputNumber, Modal, Select, Space, message } from 'antd';
import { searchAutopartsByOem } from '../api/autoparts';
import { createOzonOfferCard, getOzonOfferSuggestions, saveOzonKit } from '../api/ozon';

const errorText = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Не удалось выполнить запрос. Повторите позже.';
const label = (part) => `${part.brand} ${part.oem_number || part.oem} · ${part.name}`;

export default function OzonKitDialog({ row, onClose, refresh }) {
    const [form] = Form.useForm();
    const [options, setOptions] = useState([]);
    const [query, setQuery] = useState('');
    const [saving, setSaving] = useState(false);
    const existing = row.workflow?.kit?.length > 0;

    useEffect(() => {
        if (existing) {
            setOptions(row.workflow.kit.map((part) => ({ value: part.id, label: label(part) })));
            form.setFieldsValue({ components: row.workflow.kit.map((part) => ({
                autopart_id: part.id, quantity: part.quantity,
            })) });
            return undefined;
        }
        let active = true;
        getOzonOfferSuggestions(row.id).then(({ data }) => {
            if (!active) return;
            setOptions(data.items.map((part) => ({ value: part.id, label: label(part) })));
            form.setFieldsValue({ components: [{
                autopart_id: data.items[0]?.id, quantity: 2,
            }] });
        }).catch(() => form.setFieldsValue({ components: [{}] }));
        return () => { active = false; };
    }, [existing, row, form]);

    useEffect(() => {
        if (query.trim().length < 3) return undefined;
        let active = true;
        const timer = setTimeout(() => {
            searchAutopartsByOem(query.trim(), 20).then(({ data }) => {
                if (active) setOptions((current) => [
                    ...data.map((part) => ({ value: part.id, label: label(part) })),
                    ...current.filter((item) => !data.some((part) => part.id === item.value)),
                ]);
            }).catch(() => {});
        }, 300);
        return () => { active = false; clearTimeout(timer); };
    }, [query]);

    async function save({ components }) {
        setSaving(true);
        try {
            const body = { components: components.map((item) => ({
                autopart_id: item.autopart_id, quantity: item.quantity,
            })) };
            if (existing) {
                await saveOzonKit(row.workflow.autopart_id, body);
                message.success('Состав комплекта сохранён.');
            } else {
                const { data } = await createOzonOfferCard({ offer_id: row.id, ...body });
                message.success(data.created
                    ? `Создана карточка ${data.oem_number} и привязана к Ozon.`
                    : 'Состав добавлен существующей карточке и привязан к Ozon.');
            }
            refresh();
            onClose();
        } catch (error) {
            message.error(errorText(error));
        } finally {
            setSaving(false);
        }
    }

    return <Modal open width={640} onCancel={onClose} confirmLoading={saving}
        title={existing ? `Состав комплекта · ${row.id}` : `Создать комплект из карточки Ozon · ${row.id}`}
        okText={existing ? 'Сохранить состав' : 'Создать карточку'} cancelText="Отмена"
        onOk={() => form.submit()}>
        {!existing && <Alert showIcon type="info" style={{ marginBottom: 12 }}
            message="Название, фото и габариты возьмём из карточки Ozon. Укажите, из каких деталей и в каком количестве состоит комплект: при продаже спишутся именно они." />}
        <Form form={form} layout="vertical" onFinish={save}>
            <Form.List name="components">
                {(fields, { add, remove }) => <>
                    {fields.map((field) => <Space key={field.key} align="baseline" style={{ display: 'flex' }}>
                        <Form.Item name={[field.name, 'autopart_id']} rules={[{ required: true, message: 'Выберите деталь' }]}>
                            <Select showSearch filterOption={false} style={{ width: 420 }} options={options}
                                onSearch={setQuery} placeholder="Деталь (артикул без бренда)" />
                        </Form.Item>
                        <Form.Item name={[field.name, 'quantity']} rules={[{ required: true, message: 'Количество' }]}>
                            <InputNumber min={1} max={1000} precision={0} addonAfter="шт." />
                        </Form.Item>
                        {fields.length > 1 && <Button type="link" danger onClick={() => remove(field.name)}>Убрать</Button>}
                    </Space>)}
                    <Button onClick={() => add({ quantity: 1 })}>Добавить деталь</Button>
                </>}
            </Form.List>
        </Form>
    </Modal>;
}
