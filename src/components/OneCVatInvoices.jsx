import { useCallback, useEffect, useState } from 'react';
import { Card, DatePicker, Space, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { getOneCVatInvoices, saveOneCVatInvoices } from '../api/oneC';

const KINDS = { shipment: 'Реализация', supplier_receipt: 'Поступление' };

const OneCVatInvoices = () => {
    const [state, setState] = useState({ since: null, counts: {}, errors: [] });
    const [saving, setSaving] = useState(false);

    const load = useCallback(() => getOneCVatInvoices()
        .then((response) => setState(response.data))
        .catch(() => {}), []);

    useEffect(() => {
        load();
    }, [load]);

    const save = (value) => {
        setSaving(true);
        saveOneCVatInvoices(value ? value.format('YYYY-MM-DD') : null)
            .then((response) => setState(response.data))
            .catch((error) => message.error(
                error.response?.data?.detail || 'Не удалось сохранить',
            ))
            .finally(() => setSaving(false));
    };

    return (
        <Card size="small" title="Счета-фактуры в 1С" style={{ marginBottom: 16 }}>
            <Typography.Paragraph type="secondary">
                По проведённым реализациям и поступлениям с НДС создаются счета-фактуры.
                У реализации номер тот же, что в УПД, у поступления — номер поставщика.
                Пустая дата выключает создание.
            </Typography.Paragraph>
            <Space wrap>
                <span>Для документов с даты</span>
                <DatePicker format="DD.MM.YYYY" disabled={saving} onChange={save}
                    value={state.since ? dayjs(state.since) : null} />
                {state.since && (
                    <Typography.Text type="secondary">
                        Создано: {state.counts.done || 0}, не требуется: {state.counts.skipped || 0},
                        ошибок: {state.counts.error || 0}
                    </Typography.Text>
                )}
            </Space>
            {state.errors.map((row) => (
                <Typography.Paragraph type="danger" style={{ marginTop: 8, marginBottom: 0 }}
                    key={`${row.kind}-${row.source_id}`}>
                    {KINDS[row.kind]} #{row.source_id}: {row.error}
                </Typography.Paragraph>
            ))}
        </Card>
    );
};

export default OneCVatInvoices;
