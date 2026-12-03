import { useEffect, useState } from 'react';
import { Alert, Button, Form, Input, InputNumber, Modal, Select, Space, Tag, message } from 'antd';
import { Link } from 'react-router-dom';
import { searchAutopartsByOem } from '../api/autoparts';
import {
    createOzonReturn, cancelOzonPosting, getOzonCancelReasons, getOzonCarriageDocument, getOzonLabel, getOzonOfferSuggestions, getOzonPayoutCandidates, getOzonSetup, mapOzonOffer, matchOzonPayout, ozonPostingAction,
} from '../api/ozon';

const titles = {
    import: 'Создать складской заказ',
    map: 'Сопоставить артикул',
    payout: 'Сверить выплату с выпиской',
};

function errorText(error) {
    return typeof error.response?.data?.detail === 'string'
        ? error.response.data.detail
        : 'Не удалось получить подтверждение. Проверьте статус отправления и повторите проверку.';
}

async function download(request, filename) {
    const { data } = await request;
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Окно открываем сразу по клику: после ожидания ответа браузер блокирует всплывающие окна.
async function openPdf(request) {
    const popup = window.open('', '_blank');
    try {
        const { data } = await request;
        const url = URL.createObjectURL(data);
        if (popup) popup.location.href = url; else window.location.assign(url);
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
        if (popup) popup.close();
        throw error;
    }
}

const LABEL_STATUSES = ['awaiting_deliver'];

function CancelDialog({ row, onClose, refresh }) {
    const [reasons, setReasons] = useState([]);
    const [reason, setReason] = useState(null);
    const [text, setText] = useState('');
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        getOzonCancelReasons().then(({ data }) => setReasons(data.items)).catch((error) => message.error(errorText(error)));
    }, []);
    async function cancel() {
        setSaving(true);
        try {
            await cancelOzonPosting(row.id, { reason_id: reason, message: text });
            message.success('Отправление отменено в Ozon.');
            refresh();
            onClose();
        } catch (error) {
            message.error(errorText(error));
        } finally {
            setSaving(false);
        }
    }
    return <Modal open title={`Отменить отправление ${row.id} в Ozon`} okText="Отменить отправление"
        okButtonProps={{ danger: true, disabled: !reason }} cancelText="Назад" confirmLoading={saving}
        onOk={cancel} onCancel={onClose}>
        <Alert showIcon type="warning" style={{ marginBottom: 12 }}
            message="Отмена необратима. Покупатель получит уведомление, Ozon может учесть отмену в рейтинге." />
        <Select style={{ width: '100%', marginBottom: 12 }} placeholder="Причина отмены" value={reason}
            onChange={setReason} options={reasons.map((item) => ({ value: item.id, label: item.title }))} />
        <Input.TextArea rows={2} maxLength={255} placeholder="Комментарий (если Ozon требует для причины)"
            value={text} onChange={(event) => setText(event.target.value)} />
    </Modal>;
}

export function OzonWorkflowActions({ dataset, row, configuration, edit, refresh }) {
    const [running, setRunning] = useState('');
    const [cancelling, setCancelling] = useState(false);
    const workflow = row.workflow;
    const run = async (name, action, success) => {
        setRunning(name);
        try {
            await action();
            if (success) message.success(success);
            refresh();
        } catch (error) {
            message.error(errorText(error));
            refresh();
        } finally {
            setRunning('');
        }
    };
    if (dataset === 'products') return <Space direction="vertical" size={0} className="ozon-actions">
        <Button onClick={() => edit({ type: 'map', row })}>
            {workflow ? 'Изменить привязку' : 'Сопоставить'}
        </Button>
        {String(row.id).toUpperCase().endsWith('KIT') && <Button type="link" style={{ padding: 0, height: 'auto' }}
            onClick={() => edit({ type: 'kit', row })}>
            {workflow?.kit?.length ? 'Состав комплекта' : 'Создать комплект из Ozon'}
        </Button>}
        {workflow?.stock_error && <Tag color="orange">{workflow.stock_error}</Tag>}
        {workflow?.published_stock != null && <Tag>Передано в Ozon: {workflow.published_stock}</Tag>}
    </Space>;
    if (dataset === 'returns') return workflow
        ? <Link to={`/warehouse/returns/customer/${workflow.return_id}`}>Возврат #{workflow.return_id}</Link>
        : String(row.data.schema).toLowerCase() === 'fbs' && <Button
            loading={running === 'return'}
            onClick={() => run('return', () => createOzonReturn(row.id), 'Создан черновик возврата.')}
        >Черновик возврата</Button>;
    if (dataset === 'carriages') return ['approving', 'submitted'].includes(row.status) && <Button
        loading={running === 'document'} onClick={() => run('document', () => download(
            getOzonCarriageDocument(row.id), `ozon-carriage-${row.data.carriage_id}.pdf`,
        ))}
    >Документы PDF</Button>;
    if (dataset !== 'fbs') return null;
    const cancelButton = configuration.fbs_assembly
        && ['awaiting_packaging', 'awaiting_deliver'].includes(row.status) && <>
        <Button size="small" danger onClick={() => setCancelling(true)}>Отменить в Ozon</Button>
        {cancelling && <CancelDialog row={row} onClose={() => setCancelling(false)} refresh={refresh} />}
    </>;
    const plainLabel = LABEL_STATUSES.includes(row.status) && <Button size="small"
        loading={running === 'print'}
        onClick={() => run('print', () => openPdf(getOzonLabel(row.id)))}
    >Печать этикетки</Button>;
    if (!workflow) return <Space direction="vertical" size={4} align="start" className="ozon-actions">
        {row.status === 'awaiting_packaging' && <Button onClick={() => edit({ type: 'import', row })}>
            Создать складской заказ</Button>}
        {plainLabel}
        {cancelButton}
    </Space>;
    const shipment = workflow.shipment_id;
    const assemble = configuration.fbs_assembly && shipment
        && row.status === 'awaiting_packaging' && workflow.state !== 'pending';
    const handedOff = workflow.state === 'handoff';
    const cancelled = workflow.state === 'cancelled';
    const labelAvailable = shipment && !workflow.split && LABEL_STATUSES.includes(row.status);
    return <Space direction="vertical" size={4} align="start" className="ozon-actions">
        {row.status === 'awaiting_packaging' && ['pending', 'marks_pending'].includes(workflow.state) && <Button
            loading={running === 'reopen'}
            onClick={() => run('reopen', () => ozonPostingAction(row.id, 'reopen'), 'Черновик открыт для исправлений.')}
        >Открыть после ошибки Ozon</Button>}
        {cancelled && <Tag>Отменено в Ozon</Tag>}
        {!handedOff && !cancelled && <Button loading={running === 'refresh'}
            onClick={() => run('refresh', () => ozonPostingAction(row.id, 'refresh'))}
        >Проверить статус в Ozon</Button>}
        {row.status === 'cancelled' && !workflow.split && !handedOff && !cancelled && <Button
            loading={running === 'cancel'}
            onClick={() => Modal.confirm({
                title: 'Отменить складской заказ и снять резервы?',
                okText: 'Отменить заказ', cancelText: 'Назад',
                onOk: () => run('cancel', () => ozonPostingAction(row.id, 'cancel-local'),
                    'Заказ отменён, складские резервы сняты.'),
            })}
        >Снять резервы</Button>}
        <Link to={`/customer-orders/${workflow.order_id}`}>Заказ #{workflow.order_id}</Link>
        {!shipment && row.status === 'awaiting_packaging' && <>
            <Link to={`/customer-orders/stock?customer_group=all&search=${encodeURIComponent(row.id)}`}>Комплектация</Link>
            <Button loading={running === 'draft'} onClick={() => run(
                'draft', () => ozonPostingAction(row.id, 'draft'), 'Создан черновик реализации.',
            )}>Создать реализацию</Button>
        </>}
        {shipment && <Link to={`/warehouse/shipments/${shipment}`}>Реализация #{shipment}</Link>}
        {assemble && !handedOff && <Button
            loading={running === 'assemble'}
            onClick={() => Modal.confirm({
                title: 'Отправить сборку в Ozon?',
                content: 'Проверьте содержимое закрытых коробок. Ozon обработает команду асинхронно.',
                okText: 'Отправить', cancelText: 'Отмена',
                onOk: () => run('assemble', async () => {
                    const { data } = await ozonPostingAction(row.id, 'assemble');
                    message.success(data.state === 'marks_pending'
                        ? 'Коды переданы. После проверки Ozon нажмите «Проверить коды и собрать».'
                        : 'Команда отправлена. Обновите статус из Ozon.');
                }),
            })}
        >{workflow.state === 'marks_pending' ? 'Проверить коды и собрать' : 'Отправить сборку'}</Button>}
        {workflow.split && !workflow.boxes?.length && <Tag>Ожидаем номера коробок Ozon</Tag>}
        {(workflow.boxes || []).map((box) => <Button key={box.id}
            loading={running === `box-${box.id}`}
            title={box.posting_number}
            onClick={() => run(`box-${box.id}`, () => download(
                getOzonLabel(row.id, box.id), `ozon-${box.posting_number}.pdf`,
            ))}
        >Этикетка коробки {box.number}</Button>)}
        {labelAvailable && <Button loading={running === 'label'} onClick={() => run(
            'label', () => download(getOzonLabel(row.id), `ozon-${row.id}.pdf`),
        )
}>Этикетка PDF</Button>}
        {labelAvailable && <Button loading={running === 'print'}
            onClick={() => run('print', () => openPdf(getOzonLabel(row.id)))}>Печать этикетки</Button>}
        {!workflow.split && !labelAvailable && plainLabel}
        {cancelButton}
        {shipment && !handedOff && !cancelled && (workflow.split || row.status !== 'cancelled') && <Button loading={running === 'confirm'} onClick={() => Modal.confirm({
            title: 'Подтвердить передачу и провести реализацию?',
            content: 'DragonZap сверит актуальный статус, состав отправления и коды с Ozon. Проведение спишет товар.',
            okText: 'Проверить и провести', cancelText: 'Отмена',
            onOk: () => run('confirm', () => ozonPostingAction(row.id, 'confirm'), 'Реализация проведена.'),
        })}>Подтвердить передачу</Button>}
        {handedOff && <Tag color="green">Проведено</Tag>}
    </Space>;
}

export function OzonWorkflowDialog({ selection, onClose, refresh }) {
    const { type, row, index } = selection;
    const [form] = Form.useForm();
    const [query, setQuery] = useState('');
    const [options, setOptions] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const payerInn = Form.useWatch('payer_inn', form);
    const [payoutOptions, setPayoutOptions] = useState([]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (type !== 'map') return undefined;
        let active = true;
        getOzonOfferSuggestions(row.id).then(({ data }) => {
            if (!active || !data.items.length) return;
            setOptions(data.items.map((part) => ({
                value: part.id, label: `${part.brand} ${part.oem_number} · ${part.name}`,
            })));
            if (!row.workflow) form.setFieldValue('autopart_id', data.items[0].id);
        }).catch(() => {});
        return () => { active = false; };
    }, [type, row.id, row.workflow, form]);

    useEffect(() => {
        if (type !== 'import' && (type !== 'map' || !query.trim())) return undefined;
        let active = true;
        const timer = setTimeout(async () => {
            try {
                if (type === 'map') {
                    const { data } = await searchAutopartsByOem(query.trim(), 20);
                    if (active) setOptions(data.map((part) => ({
                        value: part.id, label: `${part.brand} ${part.oem_number} · ${part.name}`,
                    })));
                } else {
                    const { data } = await getOzonSetup(query.trim());
                    if (active) {
                        setOptions(data.customers.map((item) => ({ value: item.id, label: item.name })));
                        setWarehouses(data.warehouses.map((item) => ({ value: item.id, label: item.name })));
                    }
                }
            } catch (err) {
                if (active) setError(errorText(err));
            }
        }, 250);
        return () => { active = false; clearTimeout(timer); };
    }, [type, query]);

    useEffect(() => {
        if (type !== 'payout' || !/^(?:[0-9]{10}|[0-9]{12})$/.test(payerInn || '')) return undefined;
        let active = true;
        getOzonPayoutCandidates(row.id, index, payerInn).then(({ data }) => {
            if (active) setPayoutOptions(data.map((txn) => ({
                value: txn.id, label: [txn.date, txn.number, txn.counterparty, txn.purpose].filter(Boolean).join(' · '),
            })));
        }).catch((err) => { if (active) setError(errorText(err)); });
        return () => { active = false; };
    }, [type, row.id, index, payerInn]);

    async function save(values) {
        setSaving(true);
        setError('');
        try {
            if (type === 'map') await mapOzonOffer(row.id, values);
            if (type === 'import') await ozonPostingAction(row.id, 'import', values);
            if (type === 'payout') await matchOzonPayout(row.id, index, values);
            message.success('Связь сохранена.');
            refresh();
            onClose();
        } catch (err) {
            setError(errorText(err));
        } finally {
            setSaving(false);
        }
    }

    return <Modal open title={titles[type]} onCancel={saving ? undefined : onClose}
        okText="Сохранить" cancelText="Отмена" onOk={() => form.submit()} confirmLoading={saving}>
        {error && <Alert showIcon type="error" message={error} style={{ marginBottom: 12 }} />}
        <Form form={form} layout="vertical" onFinish={save}
            initialValues={type === 'map' ? { autopart_id: row.workflow?.autopart_id, vat_rate: row.workflow?.vat_rate } : {}}>
            {type === 'map' && <>
                <Form.Item name="autopart_id" label="Номенклатура DragonZap" rules={[{ required: true }]}>
                    <Select showSearch onSearch={setQuery} filterOption={false} options={options} placeholder="Подсказки уже подставлены; для поиска введите артикул (без бренда)" />
                </Form.Item>
                <Form.Item name="vat_rate" label="Ставка НДС, %" rules={[{ required: true }]}>
                    <InputNumber stringMode min={0} max={100} precision={2} />
                </Form.Item>
            </>}
            {type === 'import' && <>
                <Form.Item name="customer_id" label="Контрагент для заказа Ozon" rules={[{ required: true }]}>
                    <Select showSearch onSearch={setQuery} filterOption={false} options={options} />
                </Form.Item>
                <Form.Item name="warehouse_id" label="Склад DragonZap" rules={[{ required: true }]}>
                    <Select options={warehouses} />
                </Form.Item>
            </>}
            {type === 'payout' && <>
                <Form.Item name="payer_inn" label="ИНН плательщика из банковской выписки"
                    rules={[{ required: true, pattern: /^(?:[0-9]{10}|[0-9]{12})$/ }]}>
                    <Input onChange={() => { form.setFieldValue('transaction_id', undefined); setPayoutOptions([]); }} />
                </Form.Item>
                <Form.Item name="transaction_id" label="Входящий платёж" rules={[{ required: true }]}>
                    <Select options={payoutOptions} notFoundContent="Нет свободных платежей с таким ИНН и суммой" />
                </Form.Item>
            </>}
        </Form>
    </Modal>;
}
