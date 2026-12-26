import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert, Button, Collapse, Empty, Input, Modal, Pagination, Popconfirm, Segmented,
    Select, Spin, Tag, Typography, message,
} from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import {
    excludeOneCEnterpriseEvent,
    getOneCControl,
    restoreOneCEnterpriseEvent,
    retryOneCEnterpriseErrors,
    retryOneCEnterpriseEvent,
    sendOneCEnterpriseDataEvent,
} from '../api/oneC';
import { describeApiError } from '../utils/apiError';
import OneCExchangeTroubleshooter from './OneCExchangeTroubleshooter';
import OpenInOneC from './OpenInOneC';
import './OneCControl.css';

const { Text, Paragraph } = Typography;

const TYPES = {
    supplier_receipt: ['Приход', (id) => `/documents/incoming?openId=${id}`],
    shipment: ['Реализация', (id) => `/warehouse/shipments/${id}`],
    customer_order: ['Заказ клиента', (id) => `/customer-orders/${id}`],
    supplier_order: ['Заказ поставщику', (id) => `/customer-orders/suppliers/${id}`],
    customer_return: ['Возврат от клиента', (id) => `/warehouse/returns/customer/${id}`],
    supplier_return: ['Возврат поставщику', (id) => `/warehouse/returns/supplier/${id}`],
    stock_document: ['Складской документ', (id) => `/warehouse/stock-documents/${id}`],
};

const PAGE_SIZE = 20;
const isSevere = (row) => ['posting', 'unconfirmed'].includes(row.category);
const when = (value) => (value ? dayjs(value).format('DD.MM.YYYY HH:mm') : '—');

function DocumentLink({ row }) {
    const [label, path] = TYPES[row.entity_type] || [row.entity_type];
    const text = `${label} № ${row.document_number || row.ed_unf_number || row.entity_id}`;
    return path
        ? <Link className="occ-doc__title" to={path(row.entity_id)}>{text}</Link>
        : <span className="occ-doc__title">{text}</span>;
}

function Party({ row }) {
    if (!row.party_id) return null;
    const base = row.party_role === 'customer' ? 'customers' : 'providers';
    return <Link to={`/${base}/${row.party_id}/edit`}>{row.party_name || `№${row.party_id}`}</Link>;
}

export default function OneCControl() {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(null);
    const [view, setView] = useState('problems');
    const [category, setCategory] = useState(undefined);
    const [details, setDetails] = useState(null);
    const [excluding, setExcluding] = useState(null);
    const [reason, setReason] = useState('');
    const [page, setPage] = useState(1);

    const load = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            const response = await getOneCControl();
            setData(response.data);
            setError('');
        } catch (err) {
            setError(describeApiError(err, 'Не удалось получить состояние обмена'));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
        const timer = setInterval(() => void load(true), 30000);
        return () => clearInterval(timer);
    }, [load]);

    const act = async (key, request, done, fallback) => {
        setBusy(key);
        try {
            const response = await request();
            message.success(done(response.data));
            setDetails(null);
            setExcluding(null);
            setReason('');
        } catch (err) {
            message.error(describeApiError(err, fallback));
        } finally {
            setBusy(null);
            await load(true);
        }
    };

    const retry = (id) => act(id, () => retryOneCEnterpriseEvent(id),
        () => 'Проверка пройдена. Документ отправится сам в течение минуты.', 'Пока не получилось');
    const resend = (id) => act(id, () => sendOneCEnterpriseDataEvent(id),
        () => 'Документ отправлен повторно', 'Не удалось отправить');

    const problems = data?.problems || [];
    const counts = data?.counts || {};
    const health = data?.health;
    const categories = [...new Map(problems.map((row) => [row.category, row.title]))]
        .map(([value, label]) => ({
            value,
            label: `${label} · ${problems.filter((row) => row.category === value).length}`,
        }));
    const shown = category && categories.some((item) => item.value === category)
        ? problems.filter((row) => row.category === category) : problems;

    const offline = health?.odata_bridge?.enabled && !health.odata_bridge.online;
    let state = { type: 'success', message: 'Обмен работает, исправлять нечего' };
    if (data && !data.enabled) {
        state = { type: 'error', message: 'Обмен с 1С выключен' };
    } else if (health?.stalled || offline) {
        state = {
            type: 'error',
            message: 'Обмен с 1С стоит',
            description: [
                ...(health.reasons || []),
                offline && 'Нет связи с 1С. Проверьте, что 1С запущена и доступна, или сообщите администратору.',
            ].filter(Boolean).join('. '),
        };
    } else if (counts.problems) {
        state = {
            type: 'warning',
            message: `Обмен работает. Документов, которые нужно исправить: ${counts.problems}`,
        };
    }

    const source = view === 'problems' ? shown : data?.[view] || [];
    const lastPage = Math.max(1, Math.ceil(source.length / PAGE_SIZE));
    const current = Math.min(page, lastPage);
    const rows = source.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
    const show = (next) => { setView(next); setPage(1); };

    const problemBody = (row) => (
        <>
            <div className="occ-row__headline">
                <Tag color={isSevere(row) ? 'red' : 'orange'}>{row.title}</Tag>
                <span>{row.advice}</span>
            </div>
            {row.auto_retry && (
                <div className="occ-muted">Проведение повторяется автоматически каждые несколько минут.</div>
            )}
            {row.ed_last_error && (
                <Paragraph className="occ-muted occ-row__message"
                    ellipsis={{ rows: 1, expandable: true, symbol: 'показать всё' }}>
                    Сообщение: {row.ed_last_error}
                </Paragraph>
            )}
        </>
    );

    const problemActions = (row) => (
        <>
            {row.actions.includes('retry') && (
                <Button type="primary" size="small" loading={busy === row.id}
                    onClick={() => retry(row.id)}>Исправил — повторить</Button>
            )}
            {row.actions.includes('resend') && (
                <Popconfirm title="Отправить этот документ в 1С ещё раз?"
                    okText="Отправить" cancelText="Отмена" onConfirm={() => resend(row.id)}>
                    <Button type="primary" size="small" loading={busy === row.id}>
                        Отправить ещё раз
                    </Button>
                </Popconfirm>
            )}
            {row.ed_unf_number && (
                <OpenInOneC size="small" type={row.entity_type} id={row.entity_id} />
            )}
            <Button size="small" onClick={() => setDetails(row)}>Подробнее</Button>
            {row.actions.includes('exclude') && (
                <Button size="small" type="link"
                    onClick={() => { setExcluding(row); setReason(''); }}>
                    Убрать из списка
                </Button>
            )}
        </>
    );

    const bodyOf = {
        problems: problemBody,
        waiting: (row) => (
            <div className="occ-muted">
                {row.ed_sent_at
                    ? `Передан ${when(row.ed_sent_at)}, ждём проведения`
                    : 'В очереди на отправку'}
            </div>
        ),
        excluded: (row) => <div className="occ-muted">{row.ed_exclusion_reason}</div>,
    }[view];

    const actionsOf = {
        problems: problemActions,
        waiting: () => null,
        excluded: (row) => (
            <Popconfirm title="Вернуть документ в обмен?" okText="Вернуть" cancelText="Отмена"
                onConfirm={() => act(row.id, () => restoreOneCEnterpriseEvent(row.id),
                    () => 'Документ возвращён в обмен', 'Не удалось вернуть')}>
                <Button size="small" loading={busy === row.id}>Вернуть</Button>
            </Popconfirm>
        ),
    }[view];

    const stats = [
        ['problems', 'Нужно исправить', counts.problems, counts.problems ? 'bad' : 'good'],
        ['waiting', 'В пути', counts.waiting, 'plain'],
        [null, 'Новых проведено сегодня', counts.done_today, 'good'],
    ];

    return (
        <div className="occ">
            {error && <Alert showIcon type="error" message={error} />}
            <div className={`occ-hero occ-hero--${data ? state.type : 'loading'}`}>
                <div className="occ-hero__status">
                    <span className="occ-hero__dot" />
                    <div>
                        <div className="occ-hero__title">{data ? state.message : 'Проверяем обмен…'}</div>
                        {state.description && <div className="occ-muted">{state.description}</div>}
                        {counts.rechecking > 0 && (
                            <div className="occ-muted">
                                Старые документы на перепроверке: {counts.rechecking}. Они уже
                                проведены в 1С, делать ничего не нужно.
                            </div>
                        )}
                    </div>
                </div>
                <div className="occ-hero__stats">
                    {stats.map(([target, label, value, tone]) => (
                        <button type="button" key={label} disabled={!target}
                            className={`occ-stat occ-stat--${tone}`} onClick={() => show(target)}>
                            <span className="occ-stat__value">{value ?? '—'}</span>
                            <span className="occ-stat__label">{label}</span>
                        </button>
                    ))}
                </div>
            </div>

            <div className="occ-toolbar">
                <div className="occ-toolbar__views">
                    <Segmented value={view} onChange={show} options={[
                        { value: 'problems', label: `Исправить · ${counts.problems ?? 0}` },
                        { value: 'waiting', label: `В пути · ${counts.waiting ?? 0}` },
                        { value: 'excluded', label: `Убранные · ${counts.excluded ?? 0}` },
                    ]} />
                </div>
                {view === 'problems' && categories.length > 1 && (
                    <Select allowClear placeholder="Все причины" className="occ-toolbar__filter"
                        value={category} onChange={(value) => { setCategory(value); setPage(1); }}
                        options={categories} />
                )}
                <div className="occ-toolbar__buttons">
                    {view === 'problems' && problems.some((row) => row.actions.includes('retry')) && (
                        <Button loading={busy === 'all'} onClick={() => act('all', retryOneCEnterpriseErrors,
                            (result) => `Проверено ${result.checked || 0}: исправлено ${result.requeued || 0}, ещё с ошибкой ${result.still_blocked || 0}`,
                            'Не удалось проверить')}>
                            Проверить все неотправленные
                        </Button>
                    )}
                    <Button icon={<ReloadOutlined />} loading={loading} onClick={() => load()}>
                        Обновить
                    </Button>
                </div>
            </div>

            <Spin spinning={loading && !data}>
                <div className="occ-list">
                    {rows.map((row) => (
                        <div key={row.id} className={`occ-row occ-row--${view === 'problems'
                            ? (isSevere(row) ? 'bad' : 'warn') : 'plain'}`}>
                            <div className="occ-doc">
                                <DocumentLink row={row} />
                                <Party row={row} />
                                <span className="occ-muted">от {when(row.created_at)}</span>
                            </div>
                            <div className="occ-row__body">{bodyOf(row)}</div>
                            <div className="occ-row__actions">{actionsOf(row)}</div>
                        </div>
                    ))}
                    {!rows.length && (
                        <Empty className="occ-empty" image={Empty.PRESENTED_IMAGE_SIMPLE}
                            description={view === 'problems' ? 'Всё проведено, исправлять нечего' : 'Пусто'} />
                    )}
                </div>
            </Spin>
            {source.length > PAGE_SIZE && (
                <Pagination size="small" current={current} pageSize={PAGE_SIZE} total={source.length}
                    showSizeChanger={false} onChange={setPage} />
            )}
            <Collapse size="small" items={[{
                key: 'help',
                label: 'Как исправлять ошибки',
                children: (
                    <ol style={{ margin: 0, paddingLeft: 20 }}>
                        <li>Прочитайте, что случилось, в строке документа.</li>
                        <li>Откройте документ или контрагента по ссылке и исправьте.</li>
                        <li>Нажмите «Исправил — повторить» или «Отправить ещё раз». Через минуту строка исчезнет, если всё в порядке.</li>
                        <li>Если документ не должен попадать в 1С (например, уже заведён там вручную), нажмите «Убрать из списка» и напишите причину. Вернуть можно во вкладке «Убранные».</li>
                    </ol>
                ),
            }]} />
            <OneCExchangeTroubleshooter row={details} onClose={() => setDetails(null)}
                onRetry={retry} onResend={resend} busy={busy !== null && busy === details?.id} />
            <Modal open={Boolean(excluding)} title="Не передавать этот документ в 1С?"
                okText="Убрать из списка" cancelText="Отмена"
                confirmLoading={busy === excluding?.id}
                okButtonProps={{ disabled: reason.trim().length < 3 }}
                onCancel={() => setExcluding(null)}
                onOk={() => act(excluding.id,
                    () => excludeOneCEnterpriseEvent(excluding.id, reason.trim()),
                    () => 'Документ убран из обмена', 'Не удалось убрать')}>
                <Paragraph>Документ останется в программе, но в 1С не пойдёт.</Paragraph>
                <Input.TextArea rows={3} maxLength={1000} value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Причина, например: уже заведён в 1С вручную" />
            </Modal>
        </div>
    );
}
