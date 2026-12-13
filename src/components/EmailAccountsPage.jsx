import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, message } from 'antd';
import {
    createEmailAccount,
    deleteEmailAccount,
    getEmailAccounts,
    disconnectGoogleOAuth,
    initGoogleOAuth,
    migrateResendAccountsToSelectel,
    saveGoogleOAuthToken,
    testEmailAccount,
    updateEmailAccount,
} from '../api/emailAccounts';

const purposeOptions = [
    { label: 'Прием заказов (IMAP)', value: 'orders_in' },
    { label: 'Рекламации входящие (IMAP)', value: 'reclamation' },
    { label: 'Отправка заказов (исходящая почта)', value: 'orders_out' },
    { label: 'Отчеты (исходящая почта)', value: 'reports_out' },
    { label: 'Прайсы входящие', value: 'prices_in' },
    { label: 'Прайсы исходящие', value: 'prices_out' },
];

const transportOptions = [
    { label: 'Обычная почта (IMAP/SMTP)', value: 'smtp' },
    { label: 'Gmail API', value: 'gmail_api' },
    { label: 'Resend API', value: 'resend_api' },
];

const EmailAccountsPage = () => {
    const [accounts, setAccounts] = useState([]);
    const [loading, setLoading] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [testLoading, setTestLoading] = useState(false);
    const [testResult, setTestResult] = useState(null);
    const [testSendOpen, setTestSendOpen] = useState(false);
    const [tokenLoading, setTokenLoading] = useState(false);
    const [selectelOpen, setSelectelOpen] = useState(false);
    const [selectelLoading, setSelectelLoading] = useState(false);
    const [form] = Form.useForm();
    const [testSendForm] = Form.useForm();
    const [selectelForm] = Form.useForm();
    const imapHost = Form.useWatch('imap_host', form);
    const purposes = Form.useWatch('purposes', form);
    const inboxPriority = Form.useWatch('inbox_priority', form);
    const transport = Form.useWatch('transport', form) || 'smtp';
    const outboundTransport = Form.useWatch('outbound_transport', form)
        || transport;
    const fetchAccounts = async () => {
        setLoading(true);
        try {
            const { data } = await getEmailAccounts();
            setAccounts(data || []);
        } catch {
            message.error('Не удалось загрузить почтовые аккаунты');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAccounts();
    }, []);

    const openModal = (record = null) => {
        form.resetFields();
        setEditing(record);
        setTestResult(null);
        if (record) {
            form.setFieldsValue({
                ...record,
                // Stored credentials are intentionally never returned by the
                // API. Blank means "keep the current secret" on update.
                password: '',
                resend_api_key: '',
                transport: ['gmail_api', 'resend_api'].includes(record.transport)
                    ? record.transport
                    : 'smtp',
                outbound_transport: record.outbound_transport
                    || record.transport
                    || 'smtp',
                smtp_username: record.smtp_username || '',
                smtp_use_ssl: record.smtp_use_ssl !== false,
                smtp_via_relay: record.smtp_via_relay !== false,
                imap_port: record.imap_port || 993,
                smtp_port: record.smtp_port || 465,
                resend_timeout: record.resend_timeout || 20,
                imap_folder: record.imap_folder || 'INBOX',
                imap_additional_folders: record.imap_additional_folders || [],
                google_refresh_token: '',
            });
        } else {
            form.setFieldsValue({
                transport: 'smtp',
                outbound_transport: 'smtp',
                password: '',
                imap_port: 993,
                imap_folder: 'INBOX',
                imap_additional_folders: [],
                smtp_port: 465,
                resend_timeout: 20,
                smtp_use_ssl: true,
                inbox_priority: false,
                smtp_username: '',
                smtp_via_relay: true,
                google_refresh_token: '',
                purposes: [],
                is_active: true,
            });
        }
        setModalOpen(true);
    };

    const openTestSendModal = () => {
        if (!editing) return;
        testSendForm.setFieldsValue({
            to_email: editing.email || '',
        });
        setTestSendOpen(true);
    };

    const handleSubmit = async (values) => {
        try {
            const payload = { ...values };
            delete payload.google_refresh_token;
            if (editing) {
                if (!payload.password) delete payload.password;
                if (!payload.resend_api_key) delete payload.resend_api_key;
                await updateEmailAccount(editing.id, payload);
                message.success('Аккаунт обновлен');
            } else {
                await createEmailAccount(payload);
                message.success('Аккаунт создан');
            }
            setModalOpen(false);
            setEditing(null);
            setTestResult(null);
            form.resetFields();
            fetchAccounts();
        } catch (error) {
            console.error('Save email account failed:', error);
            message.error('Ошибка сохранения аккаунта');
        }
    };

    const applySelectelPreset = () => {
        form.setFieldsValue({
            outbound_transport: 'smtp',
            smtp_host: 'smtp.mail.selcloud.ru',
            smtp_port: 1127,
            smtp_use_ssl: true,
            smtp_via_relay: false,
        });
        message.success('Параметры Selectel заполнены');
    };

    const openSelectelMigration = () => {
        const resendIds = accounts
            .filter((account) => account.transport === 'resend_api')
            .map((account) => account.id);
        selectelForm.setFieldsValue({
            account_ids: resendIds,
            smtp_username: '',
            smtp_password: '',
        });
        setSelectelOpen(true);
    };

    const handleSelectelMigration = async () => {
        try {
            const values = await selectelForm.validateFields();
            setSelectelLoading(true);
            const { data } = await migrateResendAccountsToSelectel(values);
            message.success(
                `Исходящая отправка через Selectel включена: ${data.length}`
            );
            setSelectelOpen(false);
            selectelForm.resetFields();
            await fetchAccounts();
        } catch (error) {
            if (error?.errorFields) return;
            console.error('Selectel migration failed:', error);
            message.error(
                error?.response?.data?.detail
                || 'Не удалось перевести аккаунты на Selectel'
            );
        } finally {
            setSelectelLoading(false);
        }
    };

    const handleSaveGoogleToken = async () => {
        if (!editing) return;
        try {
            const values = await form.validateFields(['google_refresh_token']);
            setTokenLoading(true);
            const { data } = await saveGoogleOAuthToken(editing.id, {
                refresh_token: values.google_refresh_token,
            });
            message.success('Google refresh token сохранен');
            setEditing(data);
            form.setFieldsValue({ google_refresh_token: '' });
            fetchAccounts();
        } catch (error) {
            if (error?.errorFields) {
                return;
            }
            console.error('Save Google refresh token failed:', error);
            message.error(
                error?.response?.data?.detail
                || 'Не удалось сохранить Google refresh token'
            );
        } finally {
            setTokenLoading(false);
        }
    };

    const handleTest = async () => {
        if (!editing) return;
        setTestLoading(true);
        setTestResult(null);
        try {
            const { data } = await testEmailAccount(editing.id, {
                imap: true,
                smtp: true,
            });
            const lines = [];
            const inboundLabel = editing.transport === 'resend_api'
                ? 'Входящая почта (Resend receiving)'
                : 'IMAP';
            if (data.imap_ok) {
                lines.push(`${inboundLabel}: OK`);
            } else if (data.imap_ok === false) {
                lines.push(
                    `${inboundLabel}: Ошибка: `
                    + `${data.imap_error || 'неизвестно'}`
                );
            }
            if (data.inbound_note) {
                lines.push(data.inbound_note);
            }
            const outboundLabel = data.outbound_transport === 'gmail_api'
                ? 'Исходящая почта (Gmail API)'
                : data.outbound_transport === 'resend_api'
                    ? 'Исходящая почта (Resend API)'
                    : 'Исходящая почта (SMTP)';
            if (data.smtp_ok) {
                lines.push(`${outboundLabel}: OK`);
            } else if (data.smtp_ok === false) {
                lines.push(
                    `${outboundLabel}: Ошибка: `
                    + `${data.smtp_error || 'неизвестно'}`
                );
            }
            if (data.outbound_note) {
                lines.push(data.outbound_note);
            }
            setTestResult({
                ...data,
                lines,
                inboundLabel,
                outboundLabel,
            });
            if (data.imap_ok && data.smtp_ok) {
                message.success('Проверка учетной записи пройдена');
            } else {
                Modal.info({
                    title: 'Результат проверки',
                    content: (
                        <div>
                            {lines.map((line) => (
                                <div key={line}>{line}</div>
                            ))}
                        </div>
                    ),
                });
            }
        } catch (error) {
            console.error('Test email account failed:', error);
            const detail = error?.response?.data?.detail || error.message;
            setTestResult({
                request_error: detail || 'Не удалось проверить почту',
                lines: [detail || 'Не удалось проверить почту'],
            });
            message.error('Не удалось проверить почту');
        } finally {
            setTestLoading(false);
        }
    };

    const handleRealSendTest = async () => {
        if (!editing) return;
        try {
            const values = await testSendForm.validateFields();
            setTestLoading(true);
            const { data } = await testEmailAccount(editing.id, {
                imap: false,
                smtp: true,
                real_send: true,
                to_email: values.to_email,
            });
            if (data.smtp_ok) {
                message.success(
                    data.outbound_note || 'Тестовое письмо отправлено'
                );
                setTestSendOpen(false);
                testSendForm.resetFields();
            } else {
                Modal.error({
                    title: 'Тестовая отправка не пройдена',
                    content: data.smtp_error || 'Неизвестная ошибка',
                });
            }
        } catch (error) {
            if (error?.errorFields) {
                return;
            }
            console.error('Real send email test failed:', error);
            message.error('Не удалось отправить тестовое письмо');
        } finally {
            setTestLoading(false);
        }
    };

    const handleGoogleOAuth = async (record) => {
        try {
            const { data } = await initGoogleOAuth(record.id);
            const url = data?.auth_url;
            if (!url) {
                message.error('Не удалось получить ссылку авторизации');
                return;
            }
            window.open(url, '_blank', 'width=600,height=700');
            message.info('Откройте окно авторизации Google и завершите вход');
        } catch (error) {
            console.error('Init Google OAuth failed:', error);
            message.error('Не удалось начать авторизацию Google');
        }
    };

    const handleDisconnectOAuth = async (record) => {
        try {
            await disconnectGoogleOAuth(record.id);
            message.success('Google OAuth отключён');
            fetchAccounts();
        } catch (error) {
            console.error('Disconnect OAuth failed:', error);
            message.error('Не удалось отключить OAuth');
        }
    };

    const handleDelete = async (record) => {
        try {
            await deleteEmailAccount(record.id);
            message.success('Аккаунт удален');
            fetchAccounts();
        } catch {
            message.error('Ошибка удаления аккаунта');
        }
    };

    const columns = [
        { title: 'Название', dataIndex: 'name', key: 'name' },
        { title: 'Email', dataIndex: 'email', key: 'email' },
        { title: 'IMAP host', dataIndex: 'imap_host', key: 'imap_host' },
        {
            title: 'IMAP папка',
            dataIndex: 'imap_folder',
            key: 'imap_folder',
            render: (value) => value || 'INBOX',
        },
        {
            title: 'Доп. папки',
            dataIndex: 'imap_additional_folders',
            key: 'imap_additional_folders',
            render: (value) => {
                const folders = value || [];
                if (folders.length === 0) return '—';
                if (folders.length > 3) return `${folders.length} папок`;
                return folders.join(', ');
            },
        },
        {
            title: 'Транспорт',
            dataIndex: 'transport',
            key: 'transport',
            render: (value, record) => {
                const outgoing = record.outbound_transport || value || 'smtp';
                const incomingLabel = value === 'resend_api'
                    ? 'Resend'
                    : value === 'gmail_api' ? 'Gmail' : 'IMAP';
                const outgoingLabel = outgoing === 'resend_api'
                    ? 'Resend'
                    : outgoing === 'gmail_api'
                        ? 'Gmail'
                        : record.smtp_via_relay === false
                            ? 'Selectel / SMTP напрямую'
                            : 'SMTP через Relay';
                return `Входящие: ${incomingLabel}; исходящие: ${outgoingLabel}`;
            },
        },
        { title: 'SMTP host', dataIndex: 'smtp_host', key: 'smtp_host' },
        {
            title: 'OAuth',
            key: 'oauth',
            render: (_, record) => (
                record.oauth_provider === 'google'
                    ? 'Google'
                    : (record.oauth_provider || '—')
            ),
        },
        {
            title: 'Назначения',
            dataIndex: 'purposes',
            key: 'purposes',
            render: (value) => (value || []).join(', '),
        },
        {
            title: 'Активен',
            dataIndex: 'is_active',
            key: 'is_active',
            render: (value) => (value ? 'Да' : 'Нет'),
        },
        {
            title: 'Действия',
            key: 'actions',
            width: 280,
            render: (_, record) => (
                <Space size="small" wrap className="table-actions">
                    <Button size="small" onClick={() => openModal(record)}>Редактировать</Button>
                    {record.transport === 'gmail_api' && record.oauth_provider ? (
                        <Button size="small" onClick={() => handleDisconnectOAuth(record)}>
                            Отвязать Google
                        </Button>
                    ) : null}
                    {record.transport === 'gmail_api' && !record.oauth_provider ? (
                        <Button size="small" onClick={() => handleGoogleOAuth(record)}>
                            Google OAuth
                        </Button>
                    ) : null}
                    <Popconfirm
                        title="Удалить аккаунт?"
                        description="Это действие необратимо"
                        onConfirm={() => handleDelete(record)}
                        okText="Да"
                        cancelText="Нет"
                    >
                        <Button size="small" danger>Удалить</Button>
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    const testResultType = testResult?.request_error
        || testResult?.imap_ok === false
        || testResult?.smtp_ok === false
        ? 'error'
        : testResult?.imap_ok || testResult?.smtp_ok
            ? 'success'
            : 'info';
    const testResultTitle = testResultType === 'success'
        ? 'Проверка почты пройдена'
        : testResultType === 'error'
            ? 'Проверка почты нашла проблему'
            : 'Результат проверки почты';

    return (
        <div className="page-shell">
        <Card
            title="Почтовые аккаунты"
            extra={(
                <Space wrap>
                    {accounts.some((account) => account.transport === 'resend_api') ? (
                        <Button onClick={openSelectelMigration}>
                            Перевести исходящие с Resend на Selectel
                        </Button>
                    ) : null}
                    <Button type="primary" onClick={() => openModal()}>
                        Добавить аккаунт
                    </Button>
                </Space>
            )}
        >
            <Table
                rowKey="id"
                loading={loading}
                columns={columns}
                dataSource={accounts}
                scroll={{ x: 'max-content' }}
            />
            <Modal
                open={modalOpen}
                title={editing ? 'Редактировать аккаунт' : 'Новый аккаунт'}
                onCancel={() => {
                    setModalOpen(false);
                    setTestResult(null);
                }}
                footer={null}
                destroyOnClose
                width={720}
            >
                <Form
                    form={form}
                    layout="vertical"
                    onFinish={handleSubmit}
                    onFinishFailed={({ errorFields }) => {
                        message.error('Не отправлено: проверьте обязательные поля');
                        if (errorFields?.length) {
                            Modal.error({
                                title: 'Ошибки формы',
                                content: (
                                    <ul style={{ paddingLeft: 18, margin: 0 }}>
                                        {errorFields.map((field) => (
                                            <li key={field.name.join('.')}>
                                                {field.errors?.[0] || field.name.join('.')}
                                            </li>
                                        ))}
                                    </ul>
                                ),
                            });
                            form.scrollToField(errorFields[0].name);
                        }
                    }}
                    scrollToFirstError
                >
                    <Form.Item name="name" label="Название" rules={[{ required: true }]}> 
                        <Input />
                    </Form.Item>
                    <Form.Item name="email" label="Email" rules={[{ required: true }]}> 
                        <Input />
                    </Form.Item>
                    <Form.Item
                        name="password"
                        label="Пароль почты / SMTP"
                        extra={editing?.has_password
                            ? 'Пароль сохранён. Оставьте поле пустым, чтобы не менять его.'
                            : 'Для Gmail API и Resend API можно оставить пустым, если IMAP/SMTP не используется.'}
                    >
                        <Input.Password />
                    </Form.Item>
                    <Form.Item
                        name="transport"
                        label="Получение входящих писем"
                        initialValue="smtp"
                        extra="Selectel не принимает входящие письма. До подключения другого почтового ящика оставьте Resend API для получения ответов."
                    >
                        <Select options={transportOptions} />
                    </Form.Item>
                    <Form.Item
                        name="outbound_transport"
                        label="Отправка исходящих писем"
                        initialValue="smtp"
                        extra="Для Selectel выберите SMTP. Адрес отправителя останется тем же."
                    >
                        <Select options={transportOptions} />
                    </Form.Item>
                    {transport !== 'resend_api' ? (
                        <>
                            <Form.Item name="imap_host" label="IMAP host"> 
                                <Input />
                            </Form.Item>
                            <Form.Item name="imap_port" label="IMAP port" initialValue={993}> 
                                <InputNumber style={{ width: '100%' }} />
                            </Form.Item>
                            <Form.Item name="imap_folder" label="IMAP папка">
                                <Input placeholder="INBOX" />
                            </Form.Item>
                            <Form.Item
                                name="imap_additional_folders"
                                label="Дополнительные IMAP папки"
                                extra="Необязательно. Можно указать несколько папок для поиска заказов и прайсов."
                            >
                                <Select
                                    mode="tags"
                                    tokenSeparators={[',']}
                                    placeholder="Например: Заказы поставщикам, Экзист"
                                    open={false}
                                />
                            </Form.Item>
                        </>
                    ) : (
                        <Form.Item
                            label="Resend receiving"
                            extra="Для входящей почты через Resend достаточно email аккаунта и API key. IMAP не нужен."
                        >
                            <Input value="Входящие письма будут забираться через Resend Receiving API" readOnly />
                        </Form.Item>
                    )}
                    {transport === 'resend_api'
                    || outboundTransport === 'resend_api' ? (
                        <>
                            <Form.Item
                                name="resend_api_key"
                                label="Resend API key"
                                extra={editing?.has_resend_api_key
                                    ? 'API key сохранён. Оставьте поле пустым, чтобы не менять его.'
                                    : 'API key нужен для получения писем через Resend.'}
                            >
                                <Input.Password
                                    placeholder="re_..."
                                    autoComplete="new-password"
                                />
                            </Form.Item>
                            <Form.Item
                                name="resend_timeout"
                                label="Resend timeout (сек)"
                                initialValue={20}
                            >
                                <InputNumber style={{ width: '100%' }} min={5} max={120} />
                            </Form.Item>
                        </>
                    ) : null}
                    {outboundTransport === 'smtp' ? (
                        <>
                            <Alert
                                style={{ marginBottom: 16 }}
                                type="info"
                                showIcon
                                message="Прямая отправка через Selectel"
                                description={(
                                    <Space direction="vertical" size="small">
                                        <span>
                                            Сервер: smtp.mail.selcloud.ru, порт: 1127,
                                            защищённое соединение: включено.
                                        </span>
                                        <Button size="small" onClick={applySelectelPreset}>
                                            Заполнить параметры Selectel
                                        </Button>
                                    </Space>
                                )}
                            />
                            <Form.Item name="smtp_host" label="SMTP host"> 
                                <Input />
                            </Form.Item>
                            <Form.Item name="smtp_port" label="SMTP port" initialValue={465}> 
                                <InputNumber style={{ width: '100%' }} />
                            </Form.Item>
                            <Form.Item
                                name="smtp_username"
                                label="SMTP логин"
                                extra="Логин из почтового ресурса Selectel. Если не заполнен, используется Email выше."
                            >
                                <Input autoComplete="username" />
                            </Form.Item>
                            <Form.Item
                                name="smtp_use_ssl"
                                label="SMTP SSL"
                                valuePropName="checked"
                                initialValue
                            >
                                <Switch />
                            </Form.Item>
                            <Form.Item
                                name="smtp_via_relay"
                                label="Отправлять через Windows Relay"
                                extra="Для Selectel выключите: DragonZap будет отправлять письма прямо с сервера."
                                valuePropName="checked"
                                initialValue
                            >
                                <Switch />
                            </Form.Item>
                        </>
                    ) : outboundTransport === 'gmail_api' ? (
                        <>
                            <Form.Item
                                label="Gmail API"
                                extra="Можно подключить Gmail двумя способами: через кнопку «Google OAuth» при наличии публичного callback URL или вручную вставить Google refresh token."
                            >
                                <Input
                                    value={
                                        editing?.oauth_provider === 'google'
                                            ? 'Google OAuth подключён'
                                            : 'Google OAuth не подключён'
                                    }
                                    readOnly
                                />
                            </Form.Item>
                            <Form.Item
                                name="google_refresh_token"
                                label="Google refresh token"
                                extra="Для режима без поддомена и без HTTPS callback вставьте сюда refresh token, полученный локально один раз."
                            >
                                <Input.Password
                                    placeholder="1//0g..."
                                    autoComplete="new-password"
                                />
                            </Form.Item>
                        </>
                    ) : null}
                    <Form.Item name="purposes" label="Назначения">
                        <Select mode="multiple" options={purposeOptions} />
                    </Form.Item>
                    <Form.Item name="inbox_priority" label="Приоритетный приём заказов"
                        valuePropName="checked"
                        extra="Основная папка IMAP проверяется примерно каждые 5 минут с 08:00 до 19:00 МСК.">
                        <Switch disabled={!inboxPriority && (
                            transport === 'resend_api' || !imapHost?.trim() || !purposes?.includes('orders_in')
                        )} />
                    </Form.Item>
                    <Form.Item name="is_active" label="Активен" valuePropName="checked" initialValue>
                        <Switch />
                    </Form.Item>
                    <Space wrap>
                        {editing && transport === 'gmail_api' ? (
                            <Button
                                onClick={handleSaveGoogleToken}
                                loading={tokenLoading}
                            >
                                Сохранить Google token
                            </Button>
                        ) : null}
                        {editing ? (
                            <Button onClick={handleTest} loading={testLoading}>
                                Проверить входящую и исходящую почту
                            </Button>
                        ) : null}
                        {editing ? (
                            <Button onClick={openTestSendModal} loading={testLoading}>
                                Отправить тестовое письмо
                            </Button>
                        ) : null}
                        <Button type="primary" htmlType="submit">
                            Сохранить
                        </Button>
                    </Space>
                    {testResult ? (
                        <Alert
                            style={{ marginTop: 16 }}
                            type={testResultType}
                            showIcon
                            message={testResultTitle}
                            description={(
                                <div>
                                    {(testResult.lines || []).map((line) => (
                                        <div key={line}>{line}</div>
                                    ))}
                                </div>
                            )}
                        />
                    ) : null}
                </Form>
            </Modal>
            <Modal
                open={selectelOpen}
                title="Перевести исходящую почту на Selectel"
                onCancel={() => setSelectelOpen(false)}
                onOk={handleSelectelMigration}
                confirmLoading={selectelLoading}
                okText="Перевести"
                cancelText="Отмена"
                destroyOnClose
            >
                <Alert
                    style={{ marginBottom: 16 }}
                    type="warning"
                    showIcon
                    message="Входящие письма пока останутся в Resend"
                    description="Selectel работает только на отправку. Адреса отправителей сохранятся, а все выбранные аккаунты будут использовать единый SMTP-ресурс Selectel."
                />
                <Form form={selectelForm} layout="vertical">
                    <Form.Item
                        name="account_ids"
                        label="Адреса для перевода"
                        rules={[{ required: true, message: 'Выберите хотя бы один адрес' }]}
                    >
                        <Select
                            mode="multiple"
                            options={accounts
                                .filter((account) => account.transport === 'resend_api')
                                .map((account) => ({
                                    value: account.id,
                                    label: account.email,
                                }))}
                        />
                    </Form.Item>
                    <Form.Item
                        name="smtp_username"
                        label="Логин ресурса Selectel"
                        rules={[{ required: true, message: 'Укажите логин Selectel' }]}
                    >
                        <Input autoComplete="username" />
                    </Form.Item>
                    <Form.Item
                        name="smtp_password"
                        label="Пароль ресурса Selectel"
                        rules={[{ required: true, message: 'Укажите пароль Selectel' }]}
                    >
                        <Input.Password autoComplete="new-password" />
                    </Form.Item>
                </Form>
            </Modal>
            <Modal
                open={testSendOpen}
                title="Тестовая отправка"
                onCancel={() => setTestSendOpen(false)}
                onOk={handleRealSendTest}
                confirmLoading={testLoading}
                okText="Отправить"
                cancelText="Отмена"
                destroyOnClose
            >
                <Form form={testSendForm} layout="vertical">
                    <Form.Item
                        name="to_email"
                        label="Кому отправить тест"
                        extra="На этот адрес уйдет реальное письмо через выбранный транспорт."
                        rules={[
                            { required: true, message: 'Укажите email' },
                            { type: 'email', message: 'Некорректный email' },
                        ]}
                    >
                        <Input placeholder="name@example.com" />
                    </Form.Item>
                </Form>
            </Modal>
        </Card>
        </div>
    );
};

export default EmailAccountsPage;
