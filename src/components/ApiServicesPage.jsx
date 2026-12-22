import React from 'react';
import { Tabs, Typography } from 'antd';
import TissPanel from './TissPanel';
import SupplierApiPanel from './SupplierApiPanel';
import { SUPPLIER_APIS } from '../api/supplierApi';

// Каждый внешний сервис — своя вкладка.
export default function ApiServicesPage() {
    return <>
        <Typography.Title level={4}>API сервисы</Typography.Title>
        <Tabs items={[
            { key: 'tiss', label: 'TISS', children: <TissPanel /> },
            ...Object.entries(SUPPLIER_APIS).map(([service, { title }]) => (
                { key: service, label: title, children: <SupplierApiPanel service={service} /> })),
        ]} />
    </>;
}
