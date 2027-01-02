// The server decides eligibility and prices. Keep this basket out of the
// regular saved_cart_* keys so that an older page cannot reuse its contents.
window.genshinValue = (() => {
    const byId = id => document.getElementById(id);
    const storageKey = 'yae.genshin.value.basket';
    const money = n => _rub(n).replace(/^(\d)(?=\d{3}[^\d])/, '$1\u00a0');
    let quote, regular, active = false, draft = {}, invalid = false;
    const percent = (base, amount) => {
        if (!(base > amount && amount > 0)) return '';
        const pct = Math.round((base - amount) * 1000 / base) / 10;
        return pct > 0 ? pct.toLocaleString('ru-RU') + '%' : '';
    };

    async function load() {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        try {
            const response = await fetch('/api/genshin/value', {
                cache: 'no-store', signal: controller.signal,
            });
            if (response.ok) return await response.json();
        } catch { /* Keep the regular shop available on network failure. */ }
        finally { clearTimeout(timer); }
        return null;
    }

    function save(items) {
        draft = items;
        if (invalid) return;
        try {
            if (Object.keys(items).length) {
                sessionStorage.setItem(storageKey, JSON.stringify({items, selected: active, ts: Date.now()}));
            } else {
                sessionStorage.removeItem(storageKey);
                byId('gv-accept').checked = false;
            }
        } catch {}
    }

    function select(value) {
        if (checkoutBusy || active === value || (value && invalid)) return;
        prevStep();
        clearCheckoutPassword();
        active = value;
        if (!value) save(draft);
        serverPrices.login = value ? quote.prices : regular;
        document.body.classList.toggle('gv-active', value);
        byId('gv-value').setAttribute('aria-pressed', String(value));
        byId('gv-regular').setAttribute('aria-pressed', String(!value));
        for (const id of ['gv-confirm', 'gv-terms', 'gv-summary']) byId(id).hidden = !value;
        byId('gv-accept').checked = false;
        showMethod('login');
    }

    function init(data, reorder, untouched) {
        const repeat = reorder?.offer === 'genshin_value';
        regular = serverPrices.login;
        if (!data?.version || !(data.minimum > 0) || !data.prices ||
            !Object.keys(data.prices).length ||
            !Object.entries(data.prices).every(([name, p]) =>
                Number.isFinite(p) && p > 0 && regular[name] > p)) {
            if (repeat) toast('Этот способ сейчас недоступен. Заказ не перенесли в обычную корзину.', 'info');
            return;
        }
        quote = data;
        let saved;
        try {
            saved = JSON.parse(sessionStorage.getItem(storageKey));
        } catch {}
        if (saved && Date.now() - saved.ts < 3 * 86400000) draft = saved.items || {};
        byId('gv-minimum').textContent = 'По входу от ' + money(quote.minimum);
        byId('gv-regular').addEventListener('click', () => select(false));
        byId('gv-value').addEventListener('click', () => select(true));
        byId('gv-accept').addEventListener('change', refreshCheckoutButton);
        byId('genshin-offers').hidden = false;
        byId('method-switcher').style.display = 'none';
        if (currentMethod !== 'login') showMethod('login');
        if (reorder && !repeat) save(draft);
        if (repeat) draft = reorder.items || {};
        if (untouched && (repeat || (!reorder && Object.keys(draft).length && saved?.selected !== false))) {
            const wanted = Object.keys(draft);
            select(true);
            if (wanted.some(name => !cart[name])) {
                toast('Некоторых товаров больше нет. Проверьте корзину перед оформлением.', 'info');
            } else if (repeat && wanted.length) {
                toast('Выгодный способ выбран. Проверьте товары и актуальные цены.', 'success');
            }
        }
        const session = getSessionToken();
        window.addEventListener('storage', e => {
            if (!e.key || e.key === 'session_token') location.reload();
        });
        window.addEventListener('pageshow', event => {
            if (event.persisted && getSessionToken() !== session) location.reload();
        });
    }

    function update(sum) {
        if (!quote) return 0;
        const next = byId('btn-continue');
        const mobile = document.querySelector('#cart-float-btn span');
        next.textContent = 'Продолжить';
        mobile.textContent = 'К корзине';
        if (!active) return 0;
        const before = Object.entries(cart).reduce((total, [name, qty]) => total + regular[name] * qty, 0);
        const left = Math.max(0, quote.minimum - sum);
        const saving = byId('gv-saving');
        saving.hidden = before <= sum;
        saving.textContent = saving.hidden ? '' : 'Экономия ' + money(before - sum) + ' (' + percent(before, sum) + ')';
        const meter = byId('gv-meter');
        meter.max = quote.minimum;
        meter.value = Math.min(sum, quote.minimum);
        meter.hidden = !left;
        byId('gv-progress').textContent = !sum
            ? 'Заказ от ' + money(quote.minimum) + ' до скидок и бонусов'
            : left ? 'Осталось добрать ' + money(left) : 'Минимум набран';
        if (left && sum) {
            mobile.textContent = 'Ещё ' + money(left);
            next.textContent = 'Ещё ' + money(left) + ' до минимума';
        }
        if (invalid) {
            next.textContent = 'Обновите страницу';
            byId('gv-progress').textContent = 'Нужно заново проверить цены и доступ.';
            return Infinity;
        }
        return left;
    }

    function ready() {
        return !invalid && active && currentMethod === 'login' &&
            Number(byId('cart-total-price').dataset.val) >= quote.minimum;
    }

    function canSubmit() {
        if (!active) return true;
        if (!ready()) return false;
        if (byId('gv-accept').checked) return true;
        toast('Подтвердите, что вам подходит срок пополнения.', 'info');
        byId('gv-accept').focus();
        return false;
    }

    function invalidate() {
        invalid = true;
        byId('gv-value').disabled = true;
        byId('gv-accept').checked = false;
        clearCheckoutPassword();
        prevStep();
        updateCartUI();
    }

    return {
        load, init, save, update, ready, canSubmit, invalidate, percent,
        get active() { return active; },
        get draft() { return draft; },
        regularPrice: name => active ? regular[name] : 0,
        orderFields: () => ({
            offer: 'genshin_value', offer_version: quote.version,
            offer_terms: byId('gv-accept').checked, is_urgent: false, preorder: false,
        }),
    };
})();
