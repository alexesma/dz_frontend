import { useEffect, useState } from 'react';
import { Alert, Form, Input, Modal, Switch, message } from 'antd';
import { getOzonLegalEntity, saveOzonLegalEntity } from '../api/ozon';

const errorText = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'Не удалось сохранить. Проверьте ИНН (10 или 12 цифр) и ОГРН.';

export default function OzonLegalEntityDialog({ onClose }) {
    const [form] = Form.useForm();
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        getOzonLegalEntity().then(({ data }) => form.setFieldsValue(data.legal_entity || {
            is_individual_entrepreneur: true, vat_payer: false,
        })).catch(() => {});
    }, [form]);

    async function save(values) {
        setSaving(true);
        try {
            await saveOzonLegalEntity({
                ...values,
                kpp: values.kpp || null,
                ogrn: values.ogrn || null,
                full_name: values.full_name || null,
            });
            message.success('Юрлицо Ozon сохранено. Документы Ozon уйдут в 1С от его имени.');
            onClose();
        } catch (error) {
            message.error(errorText(error));
        } finally {
            setSaving(false);
        }
    }

    return <Modal open title="Юрлицо продаж Ozon" onCancel={onClose} confirmLoading={saving}
        okText="Сохранить" cancelText="Отмена" onOk={() => form.submit()}>
        <Alert showIcon type="info" style={{ marginBottom: 12 }}
            message="Складские заказы, реализации и возвраты Ozon выгружаются в 1С УНФ от имени этого юрлица, отдельно от остальных документов. Такая же организация (тот же ИНН) должна быть заведена в УНФ." />
        <Form form={form} layout="vertical" onFinish={save}>
            <Form.Item label="Индивидуальный предприниматель" name="is_individual_entrepreneur" valuePropName="checked">
                <Switch />
            </Form.Item>
            <Form.Item label="Краткое название" name="short_name" rules={[{ required: true }]}>
                <Input placeholder="ИП Иванов И. И." />
            </Form.Item>
            <Form.Item label="Полное название" name="full_name"><Input /></Form.Item>
            <Form.Item label="ИНН" name="inn" rules={[{ required: true, pattern: /^(?:[0-9]{10}|[0-9]{12})$/, message: '10 или 12 цифр' }]}>
                <Input maxLength={12} />
            </Form.Item>
            <Form.Item label="ОГРН / ОГРНИП" name="ogrn" rules={[{ pattern: /^(?:[0-9]{13}|[0-9]{15})$/, message: '13 или 15 цифр' }]}>
                <Input maxLength={15} />
            </Form.Item>
            <Form.Item label="КПП (для организаций)" name="kpp" rules={[{ pattern: /^[0-9]{9}$/, message: '9 цифр' }]}>
                <Input maxLength={9} />
            </Form.Item>
            <Form.Item label="Плательщик НДС" name="vat_payer" valuePropName="checked"
                extra="Без НДС: все строки документов Ozon уходят в УНФ как «не облагается НДС».">
                <Switch />
            </Form.Item>
        </Form>
    </Modal>;
}
