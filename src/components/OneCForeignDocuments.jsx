import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Checkbox, Modal, Table, Tag, Typography, message } from 'antd';
import OneCCompactText from './OneCCompactText';

import { listOneCForeignDocuments, markOneCForeignDocumentReviewed, getOneCForeignDocumentSource } from '../api/oneC';
import { describeApiError } from '../utils/apiError';

const { Text } = Typography;

const REASONS = {
    not_ours: { label: 'заведён в УНФ', color: 'orange' },
    unknown_type: { label: 'тип не разбирается', color: 'red' },
};

// Документы УНФ, которых нет в DragonZap. Обмен из-за них не останавливается,
// но каждый нужно разобрать вручную: в DragonZap такой документ не попал.
const OneCForeignDocuments = () => {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [includeReviewed, setIncludeReviewed] = useState(false);
    const [source, setSource] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await listOneCForeignDocuments({ include_reviewed: includeReviewed });
            setRows(data || []);
        } catch (error) {
            message.error(describeApiError(error, 'Не удалось загрузить журнал документов УНФ'));
        } finally {
            setLoading(false);
        }
    }, [includeReviewed]);
    useEffect(() => { void load(); }, [load]);

    const markReviewed = async (row) => {
        try {
            await markOneCForeignDocumentReviewed(row.id);
            await load();
        } catch (error) {
            message.error(describeApiError(error, 'Не удалось отметить документ'));
        }
    };

    const openSource = async row => {
        try {
            const { data } = await getOneCForeignDocumentSource(row.id);
            setSource(data.xml);
        } catch (error) {
            message.error(describeApiError(error, 'Не удалось получить исходный XML'));
        }
    };

    if (!rows.length && !includeReviewed) return null;

    return (
        <Card
            title={`Документы УНФ, которых нет в DragonZap${rows.length ? ` (${rows.length})` : ''}`}
            extra={(
                <Checkbox checked={includeReviewed} onChange={(event) => setIncludeReviewed(event.target.checked)}>
                    Показывать разобранные
                </Checkbox>
            )}
        >
            <Text type="secondary">
                Обмен из-за этих документов не останавливается, но в DragonZap они не загружены.
                Исходные данные доступны для проверки.
            </Text>
            <Table
                style={{ marginTop: 12 }}
                size="small"
                rowKey="id"
                loading={loading}
                dataSource={rows}
                pagination={{ pageSize: 20, hideOnSinglePage: true }}
                tableLayout="fixed"
                columns={[
                    { title: 'Пакет', dataIndex: 'message_no', width: '9%' },
                    { title: 'Тип', dataIndex: 'object_type', width: '23%',
                        render: (value) => <OneCCompactText value={value} /> },
                    { title: 'Номер', dataIndex: 'number', width: '12%',
                        render: (value) => <OneCCompactText value={value} /> },
                    { title: 'Дата', dataIndex: 'document_date', width: '15%',
                        render: (value) => <OneCCompactText value={value} /> },
                    {
                        title: 'Причина',
                        dataIndex: 'reason',
                        width: '17%',
                        render: (reason) => (
                            <Tag color={REASONS[reason]?.color}>{REASONS[reason]?.label || reason}</Tag>
                        ),
                    },
                    { title: 'Файл', dataIndex: 'archive_file', width: '12%',
                        render: (value, row) => row.has_source_xml ? <Button type="link" size="small"
                            onClick={() => openSource(row)}>XML</Button> :
                            <OneCCompactText value={value} title="Архив исходного сообщения" /> },
                    {
                        title: '',
                        width: '12%',
                        render: (_, row) => (row.reviewed_at
                            ? <Tag color="green">разобран</Tag>
                            : <Button size="small" onClick={() => void markReviewed(row)}>Разобран</Button>),
                    },
                ]}
            />
            <Modal open={source !== null} title="Исходный XML УНФ" width={850}
                onCancel={() => setSource(null)} footer={null}>
                <Typography.Paragraph copyable={{ text: source || '' }}>
                    <pre style={{ maxHeight: 450, overflow: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{source}</pre>
                </Typography.Paragraph>
            </Modal>
        </Card>
    );
};

export default OneCForeignDocuments;
