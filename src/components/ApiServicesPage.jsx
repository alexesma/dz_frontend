import React from 'react';
import { Tabs, Typography } from 'antd';
import TissPanel from './TissPanel';

// Каждый внешний сервис — своя вкладка.
export default function ApiServicesPage() {
    return <>
        <Typography.Title level={4}>API сервисы</Typography.Title>
        <Tabs items={[{ key: 'tiss', label: 'TISS', children: <TissPanel /> }]} />
    </>;
}
