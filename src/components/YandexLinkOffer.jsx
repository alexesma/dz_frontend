import React, { useState } from 'react';
import { Modal, Select } from 'antd';
import { searchAutopartsByOem } from '../api/autoparts';
import { linkYandexOffer } from '../api/yandex';
import { fail } from './yandexCommon';

const LinkOffer = ({ offer, onClose, onDone }) => {
    const [options, setOptions] = useState([]);
    const [value, setValue] = useState();
    const search = async (text) => {
        if (text.trim().length < 3) return;
        try {
            const { data } = await searchAutopartsByOem(text.trim(), 30);
            setOptions(data.map((part) => ({
                value: part.id, label: `${part.brand} ${part.oem_number} — ${part.name || ''}`,
            })));
        } catch (error) {
            await fail(error);
        }
    };
    const save = async () => {
        try {
            await linkYandexOffer({ offer_id: offer, autopart_id: value });
            onDone();
        } catch (error) {
            await fail(error);
        }
    };
    return (
        <Modal open title={`Карточка для «${offer}»`} onCancel={onClose} onOk={save}
            okText="Сопоставить" cancelText="Отмена" okButtonProps={{ disabled: !value }}>
            <Select showSearch filterOption={false} onSearch={search} value={value}
                onChange={setValue} options={options} style={{ width: '100%' }}
                placeholder="Начните вводить артикул" />
        </Modal>
    );
};

export default LinkOffer;
