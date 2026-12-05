/**
 * Выбор страны происхождения по справочнику ОКСМ: «156 — КИТАЙ».
 * Меняет сразу код и название. Значения, которых нет в справочнике (старые
 * документы), остаются видны и не теряются.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Select } from 'antd';
import { getCountries } from '../api/countries';

const CountrySelect = ({ code, name, onChange, size = 'small', style }) => {
    const [countries, setCountries] = useState([]);

    useEffect(() => {
        let alive = true;
        getCountries().then((list) => { if (alive) setCountries(list); }).catch(() => {});
        return () => { alive = false; };
    }, []);

    const options = useMemo(() => {
        const list = countries.map((c) => ({
            value: c.code,
            label: `${c.code} — ${c.name}`,
            name: c.name,
        }));
        if (code && !countries.some((c) => c.code === code)) {
            list.unshift({ value: code, label: [code, name].filter(Boolean).join(' — '), name: name || '' });
        }
        return list;
    }, [countries, code, name]);

    return (
        <Select
            size={size}
            showSearch
            allowClear
            placeholder="Страна"
            style={{ width: '100%', ...style }}
            value={code || undefined}
            options={options}
            optionFilterProp="label"
            popupMatchSelectWidth={320}
            onChange={(value, option) => onChange?.(
                value ? { code: value, name: option?.name || '' } : { code: '', name: '' }
            )}
        />
    );
};

export default CountrySelect;
