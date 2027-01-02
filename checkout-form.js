// The order of fields and the selectable regions come from the games sheet.
const checkoutFieldLabels = {
    server: 'Сервер', nickname: 'Игровой никнейм', uid: 'Ваш UID',
    login: 'Почта (логин)', password: 'Пароль игрового аккаунта', code_time: 'Когда удобно передать код?',
    comment: 'Комментарий (необязательно)'
};
const checkoutFieldLimits = {nickname: 128, uid: 64, login: 254, password: 256, code_time: 160, comment: 500};
let checkoutSchemaRequest;

function createServerPicker(method, servers) {
    const group = document.createElement('fieldset');
    group.className = 'checkout-servers ym-disable-keys ym-hide-content';
    group.id = method + '-server';
    const legend = document.createElement('legend');
    legend.textContent = checkoutFieldLabels.server;
    const options = document.createElement('div');
    options.className = 'server-options';
    const error = document.createElement('small');
    error.id = group.id + '-error';
    error.textContent = 'Выберите сервер вашего аккаунта.';
    error.hidden = true;
    for (const server of servers) {
        const label = document.createElement('label');
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = group.id;
        radio.value = server;
        radio.required = true;
        const text = document.createElement('span');
        text.textContent = server;
        label.append(radio, text);
        options.append(label);
    }
    group.append(legend, options, error);
    group.addEventListener('change', () => {
        error.hidden = true;
        group.removeAttribute('aria-describedby');
        group.removeAttribute('aria-invalid');
    });
    return group;
}

// IDs remain strings until the provider adapter. Never round a long ID with
// Number(), remove leading zeros from a zone or silently truncate pasted IDs.
const uidRules = {
    number: {
        valid: s => /^[1-9][0-9]{0,18}$/.test(s) && (s.length < 19 || s <= '9223372036854775807'),
        error: 'Скопируйте числовой ID из игры. В начале не должно быть нуля.'
    },
    digits: {
        valid: s => /^[0-9]{1,64}$/.test(s) && /[1-9]/.test(s),
        error: 'Скопируйте ID игрока целиком. Нужны только цифры.'
    },
    new_state: {
        valid: s => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s) && /[1-9a-f]/i.test(s),
        error: 'Для NEW STATE нужен Account ID из 36 символов вместе с дефисами.'
    },
    zepeto: {
        valid: s => /^[a-z0-9_]{1,64}$/i.test(s) && /[a-z1-9]/i.test(s),
        error: 'Проверьте ZEPETO ID. Допустимы латинские буквы, цифры и знак _ без @.'
    },
    zone: {
        valid: s => /^[0-9]{1,32}$/.test(s),
        error: 'Введите только цифры, без скобок и пробелов.'
    }
};

function bindUidRule(input, rule, label, placeholder) {
    const wrapper = input.closest('.input-field');
    wrapper.querySelector('label').textContent = label;
    input.dataset.uidRule = rule;
    input.inputMode = ['new_state', 'zepeto'].includes(rule) ? 'text' : 'numeric';
    input.placeholder = placeholder;
    input.autocomplete = 'off';
    input.autocapitalize = 'none';
    input.spellcheck = false;
    input.removeAttribute('maxlength');
    const error = document.createElement('small');
    error.id = input.id + '-error';
    error.hidden = true;
    error.className = 'uid-error';
    error.setAttribute('role', 'alert');
    input.setAttribute('aria-describedby', error.id);
    wrapper.append(error);
    input.addEventListener('input', () => {
        input.removeAttribute('aria-invalid');
        error.hidden = true;
    });
    input.addEventListener('blur', () => {
        if (input.value.trim()) validUidField(input);
    });
}

function validUidField(input) {
    const rule = uidRules[input.dataset.uidRule];
    const valid = rule.valid(input.value.trim());
    const error = document.getElementById(input.id + '-error');
    error.hidden = valid;
    input.setAttribute('aria-invalid', String(!valid));
    if (!valid) error.textContent = input.value.trim() ? rule.error : 'Заполните это поле.';
    return valid;
}

function createCheckoutField(method, field, config) {
    const zone = method === 'uid' && field === 'server' && config.uid_server_id;
    if (field === 'server' && !zone) {
        const servers = method === 'uid' ? config.uid_servers ?? config.servers : config.servers;
        if (!servers?.length) throw new Error('Missing server list');
        return createServerPicker(method, servers);
    }
    let wrapper = document.createElement('div');
    wrapper.className = 'input-field';
    let input;
    if (field === 'uid' && method === 'uid') {
        // Keep the remembered UID and its change listener.
        input = document.getElementById('uid-input');
        wrapper = input.closest('.input-field');
        const format = config.uid_format || 'number';
        const label = format === 'zepeto' ? 'ZEPETO ID' : config.uid_label || 'UID';
        const hint = format === 'new_state' ? 'ID вместе с дефисами' :
            GAME_NAME === 'Mobile Legends' ? 'Цифры до скобок' : 'Вставьте ' + label;
        bindUidRule(input, format, label, hint);
    } else {
        input = document.createElement('input');
        input.id = method + '-' + field;
        const label = document.createElement('label');
        label.textContent = checkoutFieldLabels[field];
        label.htmlFor = input.id;
        wrapper.append(label, input);
        input.type = field === 'password' ? 'password' : 'text';
        if (zone) {
            const mobile = GAME_NAME === 'Mobile Legends';
            bindUidRule(input, 'zone', mobile ? 'Номер зоны (Server ID)' : 'Номер сервера (Server ID)',
                mobile ? 'Цифры в скобках' : 'Введите номер сервера');
        } else input.maxLength = checkoutFieldLimits[field];
        if (field === 'login' || field === 'password') {
            input.autocomplete = 'off';
            input.autocapitalize = 'none';
            input.spellcheck = false;
        }
        if (field === 'login') input.inputMode = 'email';
        if (field === 'code_time') input.placeholder = 'Например, после 18:00 МСК';
    }
    input.classList.add('ym-disable-keys', 'ym-hide-content');
    input.name = field;
    input.required = field !== 'comment';
    return wrapper;
}

function prevStep() {
    document.getElementById('step-details').classList.remove('active');
    document.getElementById('step-cart').classList.add('active');
}

async function nextStep() {
    const method = currentMethod;
    const valueOrder = window.genshinValue?.active;
    if (valueOrder && !window.genshinValue.ready()) return;
    const fields = document.querySelector('#form-' + method + ' [data-checkout-fields]');
    if (!fields.dataset.ready) {
        try {
            checkoutSchemaRequest ??= catalogJSON('checkout_forms').catch(error => {
                checkoutSchemaRequest = null;
                throw error;
            });
            const config = (await checkoutSchemaRequest)[GAME_NAME];
            if (!config?.[method]?.length || !config[method].every(key => Object.hasOwn(checkoutFieldLabels, key))) {
                throw new Error('Missing checkout configuration');
            }
            if (currentMethod !== method || !Object.keys(cart).length ||
                valueOrder !== window.genshinValue?.active ||
                (valueOrder && !window.genshinValue.ready())) return;
            if (!fields.dataset.ready) {
                if (method === 'uid' && (!config.uid.includes('uid') ||
                    !Object.hasOwn(uidRules, config.uid_format || 'number'))) throw new Error('Invalid UID configuration');
                const widgets = config[method].map(field => createCheckoutField(method, field, config));
                fields.replaceChildren(...widgets);
                if (method === 'uid') {
                    const note = document.createElement('small');
                    note.className = 'uid-check';
                    note.textContent = document.querySelector('[data-uid-restriction]')?.textContent ||
                        (config.uid.includes('server') ? 'Сверьте ID и сервер с профилем в игре перед оплатой.'
                            : 'Перед оплатой проверьте, что ID совпадает с профилем в игре.');
                    fields.append(note);
                }
                fields.dataset.ready = 'true';
            }
        } catch {
            checkoutSchemaRequest = null;
            toast('Не удалось загрузить поля заказа. Нажмите «Продолжить» ещё раз.', 'error');
            return;
        }
    }
    document.getElementById('step-cart').classList.remove('active');
    document.getElementById('step-details').classList.add('active');
    refreshCheckoutButton();
    showCartTop();
    document.querySelector('#step-details .back-step-btn').focus({preventScroll:true});
}

let checkoutBusy = false;

function setCheckoutTotal(amount) {
    const total = document.getElementById('checkout-total-price');
    total.dataset.val = amount;
    total.textContent = _rub(amount);
    refreshCheckoutButton();
}

function refreshCheckoutButton() {
    const btn = document.querySelector('#step-details .checkout-btn');
    const amount = Number(document.getElementById('checkout-total-price').dataset.val);
    const possibleDiscount = getSessionToken() || localStorage.getItem('promo_code_applied');
    let label = 'Выбрать способ оплаты';
    if (Number.isFinite(amount) && amount > 0) {
        label += ' · ' + _rub(amount) + (possibleDiscount ? ' до скидок' : '');
    }
    btn.textContent = checkoutBusy ? 'Оформляем заказ' : label;
    btn.classList.toggle('btn-loading', checkoutBusy);
    btn.disabled = checkoutBusy || !(amount > 0);
}

window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    clearCheckoutPassword();
    checkoutBusy = false;
    refreshCheckoutButton();
});

function clearCheckoutPassword() {
    const field = document.getElementById('login-password');
    if (field) field.value = '';
}

async function submitCheckout(payload) {
    checkoutBusy = true;
    refreshCheckoutButton();
    let leavingPage = false;
    try {
        const response = await fetch('/api/checkout', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        });
        const data = await response.json();
        if (!response.ok || data.status !== 'success') {
            if (payload.offer && [401, 403, 404, 409].includes(response.status)) {
                window.genshinValue?.invalidate();
            }
            toast(data.message || data.detail || 'Не удалось оформить заказ. Попробуйте ещё раз.', 'error');
            return;
        }
        clearCheckoutPassword();
        localStorage.removeItem('promo_code_applied');
        if (data.payment_url) {
            leaveForPayment(data.payment_url, data.order_id, data.pay_token);
            leavingPage = true;
            return;
        }
        cart = {};
        updateCartUI();
        prevStep();
        if (data.methods?.length) openPayModal(data);
        else showPaymentConfirmation(data.order_id, data.pay_token);
    } catch {
        toast('Не удалось получить ответ на оформление заказа. Проверьте его статус перед повторной попыткой.', 'error');
    } finally {
        if (!leavingPage) {
            checkoutBusy = false;
            refreshCheckoutButton();
        }
    }
}

function readCheckoutFields(method) {
    const form = document.querySelector('#form-' + method + ' [data-checkout-fields]');
    if (!form.dataset.ready) return null;
    const values = {};
    for (const control of form.querySelectorAll('.checkout-servers, [name]:not([type="radio"])')) {
        if (control.classList.contains('checkout-servers')) {
            const selected = control.querySelector('input:checked');
            if (!selected) {
                const error = control.querySelector('small');
                error.hidden = false;
                control.setAttribute('aria-invalid', 'true');
                control.setAttribute('aria-describedby', error.id);
                control.querySelector('input')?.focus();
                return null;
            }
            values.server = selected.value;
            continue;
        }
        const value = control.name === 'password' ? control.value : control.value.trim();
        if (control.dataset.uidRule && !validUidField(control)) {
            control.focus();
            return null;
        }
        if (control.required && !value) {
            toast('Заполните поле «' + checkoutFieldLabels[control.name] + '».', 'error');
            control.focus();
            return null;
        }
        values[control.name] = value;
    }
    return values;
}
