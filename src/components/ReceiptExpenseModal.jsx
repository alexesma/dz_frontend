import { useCallback, useEffect, useState } from 'react';
import { Button, Checkbox, Form, Input, InputNumber, List, Modal, Tag, message } from 'antd';
import { addReceiptExpense, getReceiptExpenses } from '../api/oneC';

const ReceiptExpenseModal = ({ receiptId, onClose }) => {
    const [rows, setRows] = useState([]);
    const [saving, setSaving] = useState(false);
    const [form] = Form.useForm();

    const load = useCallback(() => getReceiptExpenses(receiptId)
        .then((response) => setRows(response.data.items))
        .catch(() => {}), [receiptId]);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        if (!rows.some((row) => row.status === 'pending')) return undefined;
        const timer = window.setInterval(load, 4000);
        return () => window.clearInterval(timer);
    }, [rows, load]);

    const save = (values) => {
        setSaving(true);
        addReceiptExpense(receiptId, values)
            .then(() => { message.success('Расход учтён в себестоимости'); form.resetFields(); load(); })
            .catch((error) => {
                const detail = error.response?.data?.detail;
                message.error(typeof detail === 'string' ? detail : 'Не удалось добавить расход');
            })
            .finally(() => setSaving(false));
    };

    return (
        <Modal open title="Доставка и прочие расходы" footer={null} onCancel={onClose}>
            {rows.length > 0 && (
                <List
                    size="small"
                    dataSource={rows}
                    renderItem={(row) => (
                        <List.Item>
                            <span>{row.amount.toLocaleString('ru-RU')} ₽, ИНН {row.carrier_inn}</span>
                            <Tag color={{ done: 'green', error: 'red' }[row.status] || 'blue'}>
                                {row.status === 'done' && `1С № ${row.number}`}
                                {row.status === 'error' && 'Ошибка 1С'}
                                {row.status === 'pending' && 'Отправляется в 1С'}
                            </Tag>
                            {row.error && <div style={{ color: '#d9363e' }}>{row.error}</div>}
                        </List.Item>
                    )}
                />
            )}
            <Form form={form} layout="vertical" onFinish={save} initialValues={{ vat_included: true }}>
                <Form.Item name="amount" label="Сумма расхода, ₽"
                    rules={[{ required: true, message: 'Укажите сумму' }]}>
                    <InputNumber min={0.01} precision={2} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="carrier_inn" label="ИНН перевозчика (он должен быть в 1С с договором)"
                    rules={[{ required: true, pattern: /^(\d{10}|\d{12})$/, message: '10 или 12 цифр' }]}>
                    <Input />
                </Form.Item>
                <Form.Item name="vat_included" valuePropName="checked">
                    <Checkbox>Сумма с НДС</Checkbox>
                </Form.Item>
                <Button type="primary" htmlType="submit" loading={saving}>Добавить</Button>
            </Form>
        </Modal>
    );
};

export default ReceiptExpenseModal;
