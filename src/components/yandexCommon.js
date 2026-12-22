import { message } from 'antd';

const errorText = async (error) => {
    let data = error.response?.data;
    if (data instanceof Blob) {
        try { data = JSON.parse(await data.text()); } catch { data = null; }
    }
    return typeof data?.detail === 'string' ? data.detail : 'Не удалось выполнить действие';
};
export const fail = async (error) => message.error(await errorText(error));
