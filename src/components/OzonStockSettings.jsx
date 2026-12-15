import { useEffect, useState } from 'react';
import { Alert, Button, Form, Input, Modal, Radio, Select, Space, Spin, message } from 'antd';
import { getOzonStockConfig, getOzonStockSources, setOzonStockConfig } from '../api/ozon';

function offersFromText(value = '') {
    return [...new Set(value.split(/[,\n]+/).map((token) => token.trim()).filter(Boolean))];
}

function errorText(error) {
    const detail = error.response?.data?.detail;
    return typeof detail === 'string' ? detail : 'Не удалось сохранить или загрузить настройки остатков.';
}

export default function OzonStockSettings({ selectedOffers, onClose }) {
    const [form] = Form.useForm();
    const mode = Form.useWatch('mode', form);
    const [config, setConfig] = useState(null);
    const [sources, setSources] = useState([]);
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;
        Promise.all([getOzonStockConfig(), getOzonStockSources()]).then(([settings, options]) => {
            if (!active) return;
            setConfig(settings.data);
            setSources(options.data);
            form.setFieldsValue({
                mode: settings.data.mode,
                provider_config_id: settings.data.provider_config_id ?? undefined,
                offers: settings.data.offer_ids.join('\n'),
            });
        }).catch((failure) => {
            if (active) setError(errorText(failure));
        });
        return () => { active = false; };
    }, [form]);

    async function save(values) {
        setSaving(true);
        setError(null);
        try {
            await setOzonStockConfig({
                mode: values.mode,
                provider_config_id: values.mode === 'pricelist' ? values.provider_config_id : null,
                offer_ids: offersFromText(values.offers),
            });
            message.success('Настройки автообновления остатков сохранены');
            onClose();
        } catch (failure) {
            setError(errorText(failure));
        } finally {
            setSaving(false);
        }
    }

    return <Modal open title="Автообновление остатков Ozon" onCancel={onClose}
        width={620} okText="Сохранить" cancelText="Закрыть" onOk={() => form.submit()}
        maskClosable={!saving} keyboard={!saving} closable={!saving}
        okButtonProps={{ disabled: !config }} confirmLoading={saving}>
        <Space direction="vertical" style={{ width: '100%' }}>
            {error && <Alert showIcon type="error" message={error} />}
            {!config && !error && <Spin size="small" />}
            {config && !config.automatic && <Alert showIcon type="warning"
                message="Автообновление отключено на сервере. Настройки можно сохранить." />}
            <Form form={form} layout="vertical" onFinish={save}
                style={config ? undefined : { display: 'none' }} disabled={saving}>
                <Form.Item name="mode" label="Источник остатков">
                    <Radio.Group options={[
                        { value: 'warehouse', label: 'Склад DragonZap' },
                        { value: 'pricelist', label: 'Входящий прайс' },
                    ]} />
                </Form.Item>
                {mode === 'pricelist' && <>
                    <Form.Item name="provider_config_id" label="Прайс поставщика"
                        rules={[{ required: true, message: 'Выберите прайс' }]}>
                        <Select showSearch optionFilterProp="label" options={sources.map((row) => ({
                            value: row.id, label: `${row.provider} · ${row.name || 'Прайс'} · №${row.id}`,
                        }))} />
                    </Form.Item>
                    <Alert showIcon type="info" style={{ marginBottom: 16 }}
                        message="Обычные товары берут остаток из актуального прайса. Комплекты рассчитываются по свободным компонентам склада DragonZap."
                        description="Товары вне прайса получают остаток 0. Просрочка или проверка новой версии прайса обнуляет остатки, рассчитанные из него." />
                </>}
                <Form.Item name="offers" label="Артикулы Ozon" extra="По одному на строку или через запятую. Пустой список приостанавливает автообновление.">
                    <Input.TextArea autoSize={{ minRows: 4, maxRows: 9 }} />
                </Form.Item>
                {selectedOffers.length > 0 && <Button onClick={() => form.setFieldValue('offers',
                    [...new Set([...offersFromText(form.getFieldValue('offers')), ...selectedOffers])].join('\n'))}>
                    Добавить выбранные ({selectedOffers.length})
                </Button>}
            </Form>
        </Space>
    </Modal>;
}
