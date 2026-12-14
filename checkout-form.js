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

function createCheckoutField(method, field, servers) {
    if (field === 'server') return createServerPicker(method, servers);
    let wrapper = document.createElement('div');
    wrapper.className = 'input-field';
    let input;
    if (field === 'uid' && method === 'uid') {
        // Preserve the existing UID lookup and the buyer's remembered UID.
        input = document.getElementById('uid-input');
        wrapper = input.closest('.input-field');
    } else {
        input = document.createElement('input');
        input.id = method + '-' + field;
        const label = document.createElement('label');
        label.textContent = checkoutFieldLabels[field];
        label.htmlFor = input.id;
        wrapper.append(label, input);
        input.type = field === 'password' ? 'password' : 'text';
        input.maxLength = checkoutFieldLimits[field];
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
            if (currentMethod !== method || !Object.keys(cart).length) return;
            if (!fields.dataset.ready) {
                const widgets = config[method].map(field => createCheckoutField(method, field, config.servers));
                fields.replaceChildren(...widgets);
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
        if (control.required && !value) {
            toast('Заполните поле «' + checkoutFieldLabels[control.name] + '».', 'error');
            control.focus();
            return null;
        }
        values[control.name] = value;
    }
    return values;
}
