import React from 'react';
import { Tag, Tooltip } from 'antd';

// Ответ 1С по корректировке: номер документа или причина, почему его ещё нет.
export default function OneCCorrectionState({ row }) {
    if (row.one_c_status === 'done') return <Tag color="green">1С № {row.one_c_number}</Tag>;
    if (row.one_c_status === 'error') {
        return <Tooltip title={`${row.one_c_error}. Повторим автоматически.`}><Tag color="red">Ошибка 1С</Tag></Tooltip>;
    }
    if (row.one_c_status === 'pending') return <Tag color="blue">Отправляется в 1С</Tag>;
    return '—';
}
