// The order of fields and the selectable regions come from the games sheet.
const checkoutFieldLabels = {
    server: 'Сервер', nickname: 'Игровой никнейм', uid: 'Ваш UID',
    login: 'Почта (логин)', password: 'Пароль', code_time: 'Когда удобно передать код?',
    comment: 'Комментарий (необязательно)'
};
const checkoutFieldLimits = {nickname: 128, uid: 64, login: 254, password: 256, code_time: 160, comment: 500};
let checkoutSchemaRequest;

function createCheckoutField(method, field, servers) {
    let wrapper = document.createElement('div');
    wrapper.className = 'input-field';
    let input;
    if (field === 'uid' && method === 'uid') {
        // Preserve the existing UID lookup and the buyer's remembered UID.
        input = document.getElementById('uid-input');
        wrapper = input.closest('.input-field');
    } else {
        input = document.createElement(field === 'server' ? 'select' : 'input');
        input.id = method + '-' + field;
        const label = document.createElement('label');
        label.textContent = checkoutFieldLabels[field];
        label.htmlFor = input.id;
        wrapper.append(label, input);
        if (field === 'server') {
            const placeholder = new Option('Выберите сервер', '', true, true);
            placeholder.disabled = true;
            input.add(placeholder);
            for (const server of servers) input.add(new Option(server, server));
        } else {
            input.type = field === 'password' ? 'password' : 'text';
            input.maxLength = checkoutFieldLimits[field];
            if (field === 'password') input.autocomplete = 'off';
            if (field === 'code_time') input.placeholder = 'Например, после 18:00 МСК';
        }
    }
    input.classList.add('ym-disable-keys', 'ym-hide-content');
    input.name = field;
    input.required = field !== 'comment';
    return wrapper;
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
}

function readCheckoutFields(method) {
    const form = document.querySelector('#form-' + method + ' [data-checkout-fields]');
    if (!form.dataset.ready) return null;
    const values = {};
    for (const control of form.querySelectorAll('[name]')) {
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
