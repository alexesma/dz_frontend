import { useState } from 'react';
import { Alert, Button, DatePicker, Space, Table, Tag } from 'antd';
import dayjs from 'dayjs';
import { getOzonReportFile, listOzonRealizationNumbers, requestOzonRealizationFile } from '../api/ozon';

const issue = (error) => typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail : 'Не удалось получить отчёт о реализации.';

export default function OzonRealizationFiles({ kind }) {
    const [month, setMonth] = useState(dayjs().subtract(1, 'month'));
    const [items, setItems] = useState(null);
    const [files, setFiles] = useState({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function run(task) {
        setBusy(true);
        setError('');
        try { await task(); } catch (err) { setError(issue(err)); } finally { setBusy(false); }
    }

    async function list() {
        const last = month.endOf('month');
        const end = last.isAfter(dayjs(), 'day') ? dayjs() : last;
        const { data } = await listOzonRealizationNumbers({
            start: month.startOf('month').format('YYYY-MM-DD'), end: end.format('YYYY-MM-DD'),
        });
        setItems(data.items);
    }

    async function status(number, code) {
        const { data } = await getOzonReportFile(code);
        setFiles((current) => ({ ...current, [number]: { ...data, code } }));
    }

    async function request(number) {
        const { data } = await requestOzonRealizationFile({ number, kind });
        setFiles((current) => ({ ...current, [number]: data }));
        if (data.code) await status(number, data.code);
    }

    return <Space direction="vertical" style={{ width: '100%' }}>
        <Space>
            <DatePicker picker="month" disabled={busy} value={month} onChange={(value) => { setMonth(value); setItems(null); }}
                format="MM.YYYY" disabledDate={(value) => value.isAfter(dayjs(), 'month')} />
            <Button type="primary" loading={busy} disabled={!month} onClick={() => run(list)}>Найти отчёты</Button>
        </Space>
        {error && <Alert showIcon type="error" message={error} />}
        {items && <Table size="small" rowKey="number" dataSource={items} pagination={false}
            locale={{ emptyText: 'Ozon не вернул отчёты за выбранный месяц' }} columns={[
                { title: 'Отчёт Ozon', dataIndex: 'number' },
                { title: 'Период с', dataIndex: 'from' },
                { title: 'Период по', dataIndex: 'to' },
                { title: 'Файл', render: (_, { number }) => {
                    const report = files[number];
                    if (report?.file && /^https:\/\//i.test(report.file)) {
                        return <a href={report.file} target="_blank" rel="noreferrer">Скачать файл Ozon</a>;
                    }
                    if (report?.status === 'unavailable') return <Tag>Этот вид отчёта не сформирован</Tag>;
                    return <Space wrap>
                        {report?.error && <Tag color="error">{report.error}</Tag>}
                        {['processing', 'waiting'].includes(report?.status) && <Tag>Формируется в Ozon</Tag>}
                        {report?.code && <Button disabled={busy} onClick={() => run(() => status(number, report.code))}>
                            Проверить готовность
                        </Button>}
                        {(!report?.code || report?.error) && <Button disabled={busy} onClick={() => run(() => request(number))}>
                            Запросить файл
                        </Button>}
                    </Space>;
                } },
            ]} />}
    </Space>;
}
