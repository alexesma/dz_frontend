import { useEffect, useState } from 'react';
import { Alert, Button, DatePicker, Form, Input, Modal, Select, Space, Table, Tag, message } from 'antd';
import dayjs from 'dayjs';
import { applyOzonPayoutPlan, downloadOzonPayouts, getOzonPayoutAccounts, previewOzonPayoutPlan } from '../api/ozon';

const issue = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail : 'Не удалось обработать выплаты Ozon.';

export default function OzonPayout({ row, onClose, refresh }) {
    const [form] = Form.useForm();
    const [accounts, setAccounts] = useState([]);
    const [plan, setPlan] = useState(null);
    const [params, setParams] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const activeAccount = Form.useWatch('bank_account_id', form);
    const hasMatches = Object.values(row.workflow || {}).some((item) => !item.changed);

    useEffect(() => {
        let active = true;
        getOzonPayoutAccounts().then(({ data }) => { if (active) setAccounts(data); })
            .catch((err) => { if (active) setError(issue(err)); });
        return () => { active = false; };
    }, []);

    async function run(action) {
        setBusy(true);
        setError('');
        try { await action(); } catch (err) { setError(issue(err)); } finally { setBusy(false); }
    }

    async function preview(values) {
        const payload = {
            bank_account_id: values.bank_account_id, payer_inn: values.payer_inn.trim(),
            start: values.period[0].format('YYYY-MM-DD'), end: values.period[1].format('YYYY-MM-DD'),
        };
        setPlan(null);
        const { data } = await previewOzonPayoutPlan(row.id, payload);
        setParams(payload);
        setPlan(data);
    }

    const ready = (plan || []).filter((item) => item.status === 'ready');
    async function apply() {
        const matches = ready.map(({ payment_index, transaction_id }) => ({ payment_index, transaction_id }));
        const { data } = await applyOzonPayoutPlan(row.id, { ...params, matches });
        message.success(`Сверено выплат: ${data.matched}.`);
        refresh();
        onClose();
    }

    async function saveFile() {
        const { data } = await downloadOzonPayouts(row.id, activeAccount);
        const url = URL.createObjectURL(data);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'ozon-payouts-1c.txt';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
    }

    return <Modal open width={760} title="Сверка выплат Ozon с банком"
        footer={null} onCancel={() => { if (!busy) onClose(); }}>
        <Space direction="vertical" style={{ width: '100%' }}>
            {error && <Alert showIcon type="error" message={error} />}
            <Form layout="vertical" form={form} disabled={busy}
                initialValues={{ period: row.data.date_from && row.data.date_to
                    ? [dayjs(row.data.date_from), dayjs(row.data.date_to)] : undefined }}
                onValuesChange={() => { setPlan(null); setParams(null); }}
                onFinish={(values) => run(() => preview(values))}>
                <Form.Item name="bank_account_id" label="Расчётный счёт получателя" rules={[{ required: true }]}>
                    <Select options={accounts.map((bank) => ({ value: bank.id, label: `${bank.name} · ${bank.number}` }))}
                        placeholder="Выберите счёт из загруженных банковских выписок" />
                </Form.Item>
                <Space wrap>
                    <Form.Item name="payer_inn" label="ИНН плательщика из выписки"
                        rules={[{ required: true, pattern: /^(?:\d{10}|\d{12})$/ }]}>
                        <Input maxLength={12} />
                    </Form.Item>
                    <Form.Item name="period" label="Даты банковских поступлений" rules={[{ required: true }]}>
                        <DatePicker.RangePicker />
                    </Form.Item>
                </Space>
                <Space wrap>
                    <Button type="primary" htmlType="submit" loading={busy}>Подобрать поступления</Button>
                    {hasMatches && <Button disabled={busy || !activeAccount} onClick={() => run(saveFile)}>
                        Скачать сверенные выплаты для 1С
                    </Button>}
                </Space>
            </Form>
            {plan && <>
                <Table size="small" rowKey="payment_index" dataSource={plan} pagination={{ hideOnSinglePage: true }}
                    columns={[
                        { title: 'Выплата', render: (_, item) => {
                            const payment = row.data.payments[item.payment_index];
                            return `${payment ? Math.abs(Number(payment.payment)) : '—'} ${payment?.currency_code || ''}`;
                        } },
                        { title: 'Статус', dataIndex: 'status', render: (status) => <Tag color={status === 'ready' ? 'green' : 'orange'}>
                            {{ ready: 'Одно совпадение', missing: 'Нет поступления', ambiguous: 'Нужна ручная сверка' }[status]}
                        </Tag> },
                        { title: 'Поступление', render: (_, item) => item.transaction_id
                            ? [item.date, item.number, `#${item.transaction_id}`].filter(Boolean).join(' · ') : '—' },
                    ]} />
                <Button type="primary" disabled={!ready.length || busy} onClick={() => Modal.confirm({
                    title: `Сохранить совпадения по ${ready.length} выплатам?`,
                    okText: 'Сверить выплаты', cancelText: 'Отмена', onOk: () => run(apply),
                })}>Подтвердить совпадения ({ready.length})</Button>
            </>}
        </Space>
    </Modal>;
}
