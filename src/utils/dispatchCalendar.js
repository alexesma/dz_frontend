export const validateCalendar = async (_, value) => {
    if (!value) return;
    if (!Object.keys(value.week).length) throw new Error('Выберите дни отгрузки');
    for (const slot of [...Object.values(value.week), ...Object.values(value.exceptions || {})]) {
        if (slot && !(slot.cutoff && slot.ready && slot.pickup &&
            slot.cutoff <= slot.ready && slot.ready <= slot.pickup)) {
            throw new Error('Проверьте время приёма, сборки и приезда машины');
        }
    }
};
