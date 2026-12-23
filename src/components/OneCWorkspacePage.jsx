import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Space, Spin, Typography } from 'antd';
import { CloseOutlined, ReloadOutlined, ExportOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import api from '../api';
import { describeApiError } from '../utils/apiError';

const FRAME = 'dragonzap-unf-workspace';
const { Text, Title } = Typography;

function submitLaunch(data, target) {
    const form = document.createElement('form');
    form.action = data.start_url;
    form.method = 'POST';
    form.target = target;
    form.style.display = 'none';
    const ticket = document.createElement('input');
    ticket.type = 'hidden';
    ticket.name = 'ticket';
    ticket.value = data.ticket;
    form.append(ticket);
    document.body.append(form);
    form.submit();
    form.remove();
}

export default function OneCWorkspacePage() {
    const [params, setParams] = useSearchParams();
    const entityType = params.get('type');
    const entityId = params.get('id');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [opened, setOpened] = useState(false);
    const lastLaunch = useRef(null);
    const launchSequence = useRef(0);
    const launch = useCallback(async (target = FRAME, home = false) => {
        const sequence = ++launchSequence.current;
        setLoading(true);
        setError('');
        try {
            const payload = !home && entityType && entityId
                ? { entity_type: entityType, entity_id: Number(entityId) } : {};
            const { data } = await api.post('/1c/workspace/launch', payload);
            if (sequence !== launchSequence.current) return;
            submitLaunch(data, target);
            if (target === FRAME) setOpened(true);
        } catch (err) {
            if (sequence === launchSequence.current) setError(describeApiError(err, 'Не удалось открыть рабочее место 1С'));
        } finally {
            if (sequence === launchSequence.current) setLoading(false);
        }
    }, [entityType, entityId]);
    useEffect(() => {
        const key = `${entityType || ''}:${entityId || ''}`;
        if (lastLaunch.current === key) return;
        lastLaunch.current = key;
        void launch();
    }, [launch, entityId, entityType]);
    const close = async () => {
        ++launchSequence.current;
        try {
            await api.post('/1c/workspace/close');
            setOpened(false);
            setError('');
            document.getElementById(FRAME).src = 'about:blank';
        } catch (err) {
            setError(describeApiError(err, 'Не удалось завершить сеанс'));
        }
    };
    const openTab = () => {
        const name = 'dragonzap-unf-tab';
        const tab = window.open('about:blank', name);
        if (!tab) { setError('Разрешите открытие новой вкладки в браузере.'); return; }
        tab.opener = null;
        void launch(name);
    };
    return <div style={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100vh - 100px)', padding: 12, gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div><Title level={4} style={{ margin: 0 }}>Рабочее место 1С</Title>
                <Text type="secondary">УНФ · войдите своим пользователем 1С</Text></div>
            <Space wrap>
                {entityType && <Button onClick={() => setParams({})}>Главная 1С</Button>}
                <Button icon={<ReloadOutlined />} loading={loading} onClick={() => launch()}>Открыть заново</Button>
                <Button icon={<ExportOutlined />} onClick={openTab}>В отдельной вкладке</Button>
                <Button icon={<CloseOutlined />} disabled={!opened} onClick={close}>Завершить доступ</Button>
            </Space>
        </div>
        {error && <Alert showIcon type="warning" message={error} action={<Button size="small" onClick={() => launch(FRAME, true)}>Открыть 1С</Button>} />}
        {loading && <Space><Spin size="small" /><Text>Подключаем 1С…</Text></Space>}
        <iframe id={FRAME} name={FRAME} title="1С:УНФ" src="about:blank"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals"
            allow="clipboard-read; clipboard-write; fullscreen" referrerPolicy="no-referrer"
            style={{ flex: 1, minHeight: 'calc(100vh - 170px)', border: '1px solid #d9d9d9', borderRadius: 6, background: '#fff' }} />
    </div>;
}
