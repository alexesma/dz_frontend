import { useEffect, useState } from 'react';
import { Alert, Button, DatePicker, Modal, Space, message } from 'antd';
import dayjs from 'dayjs';
import { createOneCAct, getOneCAct, getOneCActPrintUrl } from '../api/oneC';
import { usePrintDelivery } from '../utils/usePrintDelivery';

const OneCActModal = ({ party, onClose }) => {
    const [period, setPeriod] = useState([dayjs().startOf('year'), dayjs()]);
    const [act, setAct] = useState(null);
    const [sending, setSending] = useState(false);
    const { printUrl } = usePrintDelivery('a4');

    useEffect(() => {
        if (act?.status !== 'pending') return undefined;
        const timer = window.setInterval(() => getOneCAct(act.id)
            .then((response) => setAct(response.data))
            .catch(() => {}), 3000);
        return () => window.clearInterval(timer);
    }, [act]);

    const request = () => {
        setSending(true);
        createOneCAct({
            party_ref: party.ref,
            party_name: party.name,
            date_from: period[0].format('YYYY-MM-DD'),
            date_to: period[1].format('YYYY-MM-DD'),
        })
            .then((response) => setAct(response.data))
            .catch((error) => message.error(
                error.response?.data?.detail || 'Не удалось запросить акт',
            ))
            .finally(() => setSending(false));
    };

    const print = () => printUrl(getOneCActPrintUrl(act.id), `Акт сверки ${party.name}`)
        .catch((error) => message.error(
            error.response?.data?.detail || error.message || 'Не удалось напечатать акт',
        ));

    return (
        <Modal open title={`Акт сверки: ${party.name}`} footer={null} onCancel={onClose}>
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                <DatePicker.RangePicker
                    style={{ width: '100%' }}
                    format="DD.MM.YYYY"
                    allowClear={false}
                    value={period}
                    onChange={(value) => { setPeriod(value); setAct(null); }}
                />
                {act?.status === 'error' && <Alert type="error" showIcon message={act.error} />}
                <Space>
                    <Button type="primary" loading={sending || act?.status === 'pending'} onClick={request}>
                        Собрать из 1С
                    </Button>
                    {act?.status === 'done' && <Button onClick={print}>Открыть и напечатать</Button>}
                </Space>
            </Space>
        </Modal>
    );
};

export default OneCActModal;
