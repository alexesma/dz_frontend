import React from 'react';
import { Button } from 'antd';
import { ExportOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';

export default function OpenInOneC({ type, id, size = 'middle' }) {
    const navigate = useNavigate();
    return <Button size={size} icon={<ExportOutlined />} disabled={!id}
        onClick={() => navigate(`/documents/1c/workspace?${new URLSearchParams({ type, id: String(id) })}`)}>
        Открыть в 1С
    </Button>;
}
