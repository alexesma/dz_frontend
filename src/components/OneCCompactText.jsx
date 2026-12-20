import React, { useState } from 'react';
import { Modal, Typography } from 'antd';

const { Paragraph, Text } = Typography;

export default function OneCCompactText({ value, title = 'Подробности', strong = false }) {
    const [open, setOpen] = useState(false);
    if (value === null || value === undefined || value === '') return <Text type="secondary">—</Text>;
    const text = String(value);
    return (
        <>
            <button type="button" className={`one-c-detail-text${strong ? ' is-strong' : ''}`}
                title="Открыть полный текст" onClick={() => setOpen(true)}>
                {text}
            </button>
            <Modal open={open} onCancel={() => setOpen(false)} title={title} footer={null} width={760}>
                <Paragraph copyable={{ text }} className="one-c-detail-body">
                    {text.replace(/; (?=\[)/g, ';\n')}
                </Paragraph>
            </Modal>
        </>
    );
}
