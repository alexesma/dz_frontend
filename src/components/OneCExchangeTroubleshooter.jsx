import OpenInOneC from './OpenInOneC';
import React, { useEffect, useState } from 'react';
import { Alert, Button, Descriptions, Modal, Popconfirm, Space, Spin, Tag, Typography } from 'antd';
import { Link } from 'react-router-dom';
import { getOneCMappingReport, getOneCPostingStock } from '../api/oneC';
import dayjs from 'dayjs';
import { exchangeProblem } from '../utils/oneCExchangeProblem';

const { Text, Paragraph } = Typography;


const documentPath = (row) => ({
    shipment: `/warehouse/shipments/${row.entity_id}`,
    stock_document: `/warehouse/stock-documents/${row.entity_id}`,
    customer_order: `/customer-orders/${row.entity_id}`,
    supplier_order: `/customer-orders/suppliers/${row.entity_id}`,
    supplier_receipt: `/documents/incoming?openId=${row.entity_id}`,
    customer_return: `/warehouse/returns/customer/${row.entity_id}`,
    supplier_return: `/warehouse/returns/supplier/${row.entity_id}`,
}[row.entity_type]);

export default function OneCExchangeTroubleshooter({ row, onClose, onRetry, onResend, busy }) {
    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(false);
    const [stock, setStock] = useState(null);
    useEffect(() => {
        setReport(null);
        setStock(null);
        if (!row) return undefined;
        let cancelled = false;
        setLoading(true);
        const posting = Boolean(row.ed_message_no);
        const request = posting ? getOneCPostingStock(row.id) : getOneCMappingReport(row.id);
        request.then(({ data }) => {
            if (!cancelled) (posting ? setStock : setReport)(data);
        }).catch(() => {
            if (!cancelled) (posting ? setStock : setReport)({ unavailable: true });
        }).finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [row]);
    if (!row) return null;
    const problem = exchangeProblem(row);
    const path = documentPath(row);
    const canResend = row.ed_transport_confirmed_at && row.ed_unf_posted === false && row.event_type === 'posted';
    return <Modal open onCancel={onClose} title={`Ошибка обмена · документ №${row.entity_id}`} width={760} footer={[
        <Button key="close" onClick={onClose}>Закрыть</Button>,
        !row.ed_message_no && <Button key="retry" type="primary" loading={busy} onClick={() => onRetry(row.id)}>Проверить и вернуть в очередь</Button>,
        canResend && <Popconfirm key="resend" title="Повторно передать тот же документ в УНФ?" description="Используйте после исправления причины непроведения." onConfirm={() => onResend(row.id)}><Button type="primary" loading={busy}>Повторно отправить в УНФ</Button></Popconfirm>,
    ].filter(Boolean)}>
        <Alert type={row.ed_message_no ? 'error' : 'warning'} showIcon message={problem.title} description={problem.advice} />
        <Descriptions size="small" column={1} style={{ marginTop: 16 }}>
            <Descriptions.Item label="Документ DragonZap">{path ? <Link to={path}>Открыть №{row.entity_id}</Link> : row.entity_id}</Descriptions.Item>
            {row.document_number && <Descriptions.Item label="Исходный номер">{row.document_number}</Descriptions.Item>}
            {row.party_id && <Descriptions.Item label="Контрагент"><Link to={`/${row.party_role === 'customer' ? 'customers' : 'providers'}/${row.party_id}/edit`}>{row.party_name || `№${row.party_id}`}</Link></Descriptions.Item>}
            <Descriptions.Item label="Событие">{row.id}</Descriptions.Item>
            <Descriptions.Item label="Номер УНФ">{row.ed_unf_number || 'Не получен'} {row.ed_message_no && <OpenInOneC size="small" type={row.entity_type} id={row.entity_id} />}</Descriptions.Item>
            <Descriptions.Item label="Пакет">{row.ed_message_no || 'Ещё не отправлен'}</Descriptions.Item>
            <Descriptions.Item label="Исходное сообщение"><Text copyable>{row.ed_last_error}</Text></Descriptions.Item>
        </Descriptions>
        {loading && <Spin size="small" />}
        {report?.unavailable && <Text type="secondary">Не удалось получить дополнительную проверку полей.</Text>}
        {report?.problems?.length > 0 && <Space direction="vertical" size={4} style={{ width: '100%' }}>
            <Text strong>Проверка реквизитов сейчас</Text>
            {report.problems.map((item, index) => <Paragraph key={index} style={{ margin: 0 }}><Tag color={item.severity === 'error' ? 'red' : 'gold'}>{item.field_title}</Tag>{item.line && `Строка ${item.line}: `}{item.message}</Paragraph>)}
        </Space>}
        {row.ed_odata_audit?.issues?.length > 0 && <Space direction="vertical" size={4} style={{ width: '100%' }}>
            <Text strong>Расхождения по данным OData</Text>
            {row.ed_odata_audit.issues.map((issue, index) => <Paragraph key={index} style={{ margin: 0 }}>
                {issue.field === 'posted' ? 'Проведение: ожидается проведённый документ, УНФ сообщает, что он не проведён.' : issue.message || `${issue.field}: ${issue.expected ?? '—'} → ${issue.actual ?? '—'}`}
            </Paragraph>)}
        </Space>}
        {stock?.available && <Alert type={stock.items.length ? 'warning' : 'info'} showIcon
            style={{ marginTop: 12 }} message={stock.items.length ? 'Недостаточно товара по текущим остаткам УНФ' : 'По текущему снимку общего остатка хватает'}
            description={<><Text type="secondary">Снимок {dayjs(stock.snapshot_at).format('DD.MM.YYYY HH:mm')}, суммарно по складам{stock.organization_scoped ? ' организации' : ' и организациям'}. Остаток на дату документа требуется проверить в УНФ.</Text>
                {stock.items.map(item => <div key={item.ref}><Text strong>{item.article || item.name || item.ref}</Text> · требуется {item.required}, в наличии {item.available}</div>)}
            </>} />}
        {stock?.available === false && row.entity_type === 'shipment' && row.ed_unf_posted === false && <Text type="secondary">Нет точного исходного XML или полного снимка складских остатков для проверки.</Text>}
        {stock?.unavailable && <Text type="secondary">Не удалось получить остатки УНФ.</Text>}
        {row.ed_message_no && <Paragraph type="secondary" style={{ marginTop: 12 }}>Подтверждение проведения обновляется автоматически через OData. Если 1С успешно проведёт уже созданный документ, повторная отправка не потребуется.</Paragraph>}
    </Modal>;
}
