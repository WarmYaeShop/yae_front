// --- СЕССИЯ: токен автоматически уходит со всеми /api-запросами ---
function getSessionToken() { return localStorage.getItem('session_token') || ''; }
(function () {
    const _fetch = window.fetch;
    window.fetch = function (input, init) {
        try {
            const url = typeof input === 'string' ? input : (input && input.url) || '';
            const token = getSessionToken();
            if (token && url.indexOf('/api/') !== -1 && url.indexOf('//') === -1) {
                init = init || {};
                init.headers = new Headers(init.headers || {});
                if (!init.headers.has('Authorization')) init.headers.set('Authorization', 'Bearer ' + token);
            }
        } catch (e) {}
        return _fetch(input, init);
    };
})();

// --- ПЕРЕХОД ПО СТРАНИЦАМ ---
function goToPage(url) {
    document.body.classList.add('fade-out'); 
    setTimeout(() => { window.location.href = url; }, 150); 
}
window.addEventListener('pageshow', (e) => {
    if (e.persisted || document.body.classList.contains('fade-out')) document.body.classList.remove('fade-out');
    if (e.persisted) hidePreloader();
});

// --- Прелоадер ---
// Раньше ждали событие load — это ВСЕ картинки и виджет Telegram, до 4 с на главной.
// Теперь прячем, как только разметка готова и шрифты подгрузились (логотип не
// «перепрыгивает» на другой шрифт), но не дольше 1.2 с. Картинки догружаются
// уже при открытом сайте — у карточек и баннера для этого есть свои фоны.
function hidePreloader() { const p = document.getElementById('preloader'); if (p) p.classList.add('hidden'); }
(function () {
    function whenReady() {
        const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
        Promise.race([fonts, new Promise(r => setTimeout(r, 1200))]).then(() => setTimeout(hidePreloader, 120));
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', whenReady);
    else whenReady();
    window.addEventListener('load', hidePreloader);
    setTimeout(hidePreloader, 2500); // подстраховка
})();

// --- МЕНЮ И МОДАЛКИ ---
function toggleMobileMenu() { 
    const open = document.getElementById('side-menu').classList.toggle('active'); 
    document.getElementById('menu-overlay').classList.toggle('active', open); 
    document.getElementById('hamburger-btn').classList.toggle('active', open); 
    // Пока меню открыто — сайт под ним не листается (на телефоне свайп крутил страницу)
    if (open) _lockPageScroll(); else _unlockPageScroll();
}
// Пока открыта модалка — сайт под ней не листается (особенно важно на iPhone).
// body фиксируется на текущей позиции, при закрытии позиция возвращается.
let _modalScrollY = 0;
function _lockPageScroll() {
    if (document.body.classList.contains('modal-open')) return;
    _modalScrollY = window.scrollY || document.documentElement.scrollTop || 0;
    document.body.style.top = (-_modalScrollY) + 'px';
    document.body.classList.add('modal-open');
}
function _unlockPageScroll() {
    if (document.querySelector('.modal-overlay.active')) return; // открыта другая модалка
    if (document.querySelector('.side-menu.active')) return;     // открыто боковое меню
    if (!document.body.classList.contains('modal-open')) return;
    document.body.classList.remove('modal-open');
    document.body.style.top = '';
    window.scrollTo(0, _modalScrollY);
}
function showModal(id) {
    document.getElementById(id).classList.add('active');
    _lockPageScroll();
    if (id === 'support-modal') {
        document.getElementById('ticket-order').hidden = true;
        loadTickets();
    }
}
function closeModal(id, e) {
    if (!e || e.target.id === id || e.target.classList.contains('close-modal-btn')) {
        document.getElementById(id).classList.remove('active');
        if (id === 'payment-return-modal') stopPaymentConfirmation();
        _unlockPageScroll();
    }
}
function toggleFaq(button) {
    const item = button.closest('.faq-item');
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    const start = panel.getBoundingClientRect().height;
    if (panel.getAnimations) panel.getAnimations().forEach(animation => animation.cancel());
    const open = item.classList.toggle('active');
    button.setAttribute('aria-expanded', String(open));
    panel.setAttribute('aria-hidden', String(!open));
    if (panel.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches &&
        !document.body.classList.contains('low-end-mode')) {
        const end = open ? panel.scrollHeight : 0;
        panel.animate([{height: start + 'px'}, {height: end + 'px'}],
            {duration: 260, easing: 'cubic-bezier(.25,.65,.3,1)'});
    }
}

// Плашка «Магазин» в меню: быстрый переход к товарам (каталог игры или сетка игр).
// Если на странице нет ни каталога, ни сетки — уходим на главную к выбору игр.
function goToShop() {
    // Вызов из бокового меню: страница пока заблокирована — скроллим после того,
    // как toggleMobileMenu() закроет меню и вернёт прокрутку
    if (document.querySelector('.side-menu.active')) { setTimeout(goToShop, 0); return; }
    const el = document.getElementById('products-grid') || document.querySelector('.game-grid');
    if (!el) { goToPage('/'); return; }
    const head = document.querySelector('header');
    const offset = (head ? head.offsetHeight : 0) + 12;
    const y = el.getBoundingClientRect().top + window.pageYOffset - offset;
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
}

// ================= Подарочные карты =================
let giftAmount = 1000;
function openGiftModal() {
    showModal('gift-modal');
    switchGiftTab('buy');
    const v = document.getElementById('gift-card-view'); if (v) { v.style.display = 'none'; v.innerHTML = ''; }
    const tabs = document.querySelector('#gift-modal .auth-tabs'); if (tabs) tabs.style.display = '';
}
function switchGiftTab(t) {
    document.getElementById('gift-tab-buy').classList.toggle('active', t === 'buy');
    document.getElementById('gift-tab-redeem').classList.toggle('active', t === 'redeem');
    document.getElementById('gift-pane-buy').style.display = t === 'buy' ? '' : 'none';
    document.getElementById('gift-pane-redeem').style.display = t === 'redeem' ? '' : 'none';
    const v = document.getElementById('gift-card-view'); if (v) v.style.display = 'none';
}
function giftPickAmount(el, amt) {
    giftAmount = amt;
    document.querySelectorAll('#gift-amounts .gift-amt').forEach(b => b.classList.remove('active'));
    if (el) el.classList.add('active');
    const c = document.getElementById('gift-amount-custom'); if (c) c.value = '';
}
function giftCustomAmount() {
    const v = parseInt(document.getElementById('gift-amount-custom').value || '0');
    document.querySelectorAll('#gift-amounts .gift-amt').forEach(b => b.classList.remove('active'));
    if (v > 0) giftAmount = v;
}
async function giftCheckout(btn) {
    if (!getSessionToken()) { showModal('auth-modal'); return; }
    const msg = document.getElementById('gift-buy-msg');
    if (!giftAmount || giftAmount < 100 || giftAmount > 50000) { msg.style.color = '#ff7eb3'; msg.innerText = 'Сумма подарка — от 100 до 50000 ₽'; return; }
    const from = document.getElementById('gift-from').value.trim();
    const message = document.getElementById('gift-message').value.trim();
    const orig = btn.innerText; btn.disabled = true; btn.classList.add('btn-loading'); btn.innerText = 'Создаём ссылку...';
    try {
        const r = await fetch('/api/gift/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: giftAmount, from_name: from, message }) });
        const d = await r.json();
        if (d.status === 'success' && d.payment_url) {
            localStorage.setItem('pending_gift', d.gift_id);
            window.location.href = d.payment_url;
            return;
        }
        msg.style.color = '#ff7eb3'; msg.innerText = d.detail || 'Не удалось создать оплату';
    } catch (e) { msg.style.color = '#ff7eb3'; msg.innerText = 'Ошибка соединения с сервером'; }
    btn.disabled = false; btn.classList.remove('btn-loading'); btn.innerText = orig;
}
async function giftRedeem(btn) {
    if (!getSessionToken()) { showModal('auth-modal'); return; }
    const code = (document.getElementById('gift-code-input').value || '').trim().toUpperCase();
    const msg = document.getElementById('gift-redeem-msg');
    if (!code) { msg.style.color = '#ff7eb3'; msg.innerText = 'Введите код подарка'; return; }
    const orig = btn.innerText; btn.disabled = true; btn.classList.add('btn-loading'); btn.innerText = 'Проверяем...';
    try {
        const r = await fetch('/api/gift/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
        const d = await r.json();
        if (d.status === 'success') {
            msg.style.color = '#4dff88';
            msg.innerHTML = '✅ Подарок активирован! На баланс зачислено <b>' + Number(d.amount).toLocaleString('ru-RU') + ' ₽</b> — потратится на ваши заказы 🌸';
            document.getElementById('gift-code-input').value = '';
        } else { msg.style.color = '#ff7eb3'; msg.innerText = d.detail || 'Не удалось активировать код'; }
    } catch (e) { msg.style.color = '#ff7eb3'; msg.innerText = 'Ошибка соединения с сервером'; }
    btn.disabled = false; btn.classList.remove('btn-loading'); btn.innerText = orig;
}
function giftCopyCode(code) {
    navigator.clipboard.writeText(code).then(() => { try { toast('Код скопирован 📋', 'success'); } catch (e) {} });
}
function renderGiftCard(d) {
    document.getElementById('gift-pane-buy').style.display = 'none';
    document.getElementById('gift-pane-redeem').style.display = 'none';
    const tabs = document.querySelector('#gift-modal .auth-tabs'); if (tabs) tabs.style.display = 'none';
    const from = d.from_name ? ('От <b>' + _escHtml(d.from_name) + '</b> с любовью 💜') : 'С любовью 💜';
    const view = document.getElementById('gift-card-view');
    view.style.display = '';
    view.innerHTML =
        '<div class="gift-card">' +
        '<span class="gc-sakura tr">' + icon('sakura', 'ic-fill') + '</span><span class="gc-sakura bl">' + icon('sakura', 'ic-fill') + '</span>' +
        '<div class="gc-top"><div class="gc-brand">' + icon('gift', 'ic-in ic-gc') + 'Подарочная карта</div><div class="gc-label">Yae&nbsp;Shop</div></div>' +
        '<div class="gc-amount">' + Number(d.amount).toLocaleString('ru-RU') + '<small> ₽</small></div>' +
        '<div class="gc-sub">На баланс — потратится на любой заказ</div>' +
        (d.message ? '<div class="gc-msg">«' + _escHtml(d.message) + '»</div>' : '') +
        '<div class="gc-code-label">Код подарка</div>' +
        '<div class="gc-code">' + _escHtml(d.code || '') + '</div>' +
        '<div class="gc-foot"><div class="gc-from">' + from + '</div><div class="gc-fox">🦊</div></div>' +
        '</div>' +
        '<button class="auth-btn-primary" onclick="giftCopyCode(\'' + _escHtml(d.code || '') + '\')" style="margin-top:14px;">' + icon('copy', 'ic-in') + 'Скопировать код</button>' +
        '<p style="color:#a097b0;font-size:12px;text-align:center;margin-top:10px;">Перешлите код второй половинке — она введёт его в «Активировать код» 💜</p>';
}
async function checkPendingGift(tries) {
    const gid = localStorage.getItem('pending_gift');
    if (!gid || !getSessionToken()) return;
    tries = tries || 0;
    try {
        const r = await fetch('/api/gift/' + gid);
        const d = await r.json();
        if (d.code && (d.status === 'active' || d.status === 'redeemed')) {
            localStorage.removeItem('pending_gift');
            showModal('gift-modal');
            renderGiftCard(d);
            return;
        }
    } catch (e) {}
    // Оплата могла ещё не подтвердиться вебхуком — подождём и повторим
    if (tries < 8) setTimeout(() => checkPendingGift(tries + 1), 2500);
    else localStorage.removeItem('pending_gift');
}
document.addEventListener('DOMContentLoaded', function () { try { checkPendingGift(0); } catch (e) {} });

// --- ИСТОРИЯ ЗАКАЗОВ ---
// --- Повтор заказа («Заказать снова») ---
const REORDER_PAGES = {
    'Genshin Impact': '/genshin',
    'Honkai: Star Rail': '/hsr',
    'Wuthering Waves': '/wuwa',
    'Zenless Zone Zero': '/zzz',
    'Silver Palace': '/silver-palace',
    'Petit Planet': '/petit-planet',
    'Arknights: Endfield': '/endfield',
    'Brawl Stars': '/brawl-stars',
    'Love and Deepspace': '/love-and-deepspace',
    'Aniimo': '/aniimo',
    'Identity V': '/identity-v',
    'AFK Journey': '/afk-journey',
    'Silver and Blood': '/silver-and-blood',
    'Light and Night': '/light-and-night',
    'Where Winds Meet': '/where-winds-meet',
    'Farlight 84': '/farlight-84',
    'Marvel Rivals': '/marvel-rivals',
    'Mobile Legends': '/mobile-legends',
    'PUBG Mobile': '/pubg-mobile',
    'Arena Breakout': '/arena-breakout',
    'Blood Strike': '/blood-strike',
    'State of Survival': '/state-of-survival',
    'Delta Force': '/delta-force',
    'Honor of Kings': '/honor-of-kings',
    'ZEPETO': '/zepeto',
    'NEW STATE Mobile': '/new-state-mobile'
};
const VALUE_REORDER_KEY = 'yae.reorder.genshin_value';
function isValueOrder(order) {
    // В ответе /orders/status есть способ, но нет названия игры.
    return order.offer === 'genshin_value' && order.method === 'login' &&
        (!order.game || order.game === 'Genshin Impact');
}
function reorder(game, method, items, offer) {
    const page = REORDER_PAGES[game];
    if (!page) { toast('Эту игру пока нельзя заказать повторно', 'info'); return; }
    const request = { game, method: method || 'login', items: items || {} };
    if (offer === 'genshin_value') {
        // Старый каталог из кэша не должен подставить товары по обычным ценам.
        sessionStorage.setItem(VALUE_REORDER_KEY, JSON.stringify({ ...request, offer, ts: Date.now() }));
    } else {
        if (game === 'Genshin Impact') sessionStorage.removeItem(VALUE_REORDER_KEY);
        localStorage.setItem('reorder', JSON.stringify(request));
    }
    goToPage(page);
}
function reorderById(id) {
    const o = (window.__ordersHistory || []).find(x => x.id === id);
    if (!o) return;
    const value = isValueOrder(o);
    let items = value ? o.offer_items : o.items;
    if (typeof items === 'string') { try { items = JSON.parse(items); } catch (e) { items = {}; } }
    reorder(o.game, o.method, items, value ? o.offer : undefined);
}
// «Оплатить» в истории заказов: свежая ссылка на оплату для заказов,
// которые ждут оплаты или завершились ошибкой (старая ссылка могла протухнуть)
// ================= Оплата: выбор способа (СБП / карта) =================
// Сервер после оформления не создаёт ссылку сразу, а присылает способы и суммы
// (для карты — уже с комиссией). Клиент выбирает — запрашиваем ссылку на этот
// способ. pay_token — подпись заказа: гость без входа может оплатить только свой.
let _pay = null, _payTimer = null;
function _rub(v) { return Number(v).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ₽'; }
const valueFirstTime = 'После входа с кодом мы ждём, пока в игре станет доступна покупка. Обычно это занимает около 20 минут, иногда до часа.';
const valueRepeatTime = 'Уже пополняли этот аккаунт «Выгодным способом» с 1 января? В личке мы называли его тестовым. Если наше устройство осталось в списке доверенных, в рабочее время без очереди обычно хватает 5 минут.';
function openPayModal(d) {
    _pay = { id: d.order_id, token: d.pay_token, methods: d.methods || [], chosen: null, offer: d.offer,
             deadline: d.expires_in != null ? Date.now() + d.expires_in * 1000 : null };
    _pay.attempt = savedPayment(_pay);
    document.getElementById('pay-go').classList.remove('loading');
    document.getElementById('pay-renew').disabled = false;
    document.getElementById('pay-modal').dataset.supportOrder = d.order_id;
    document.getElementById('pay-title').textContent = 'Заказ #S' + d.order_id + ' оформлен';
    const note = document.querySelector('#pay-modal .pay-note:not(#pay-sbp-help)');
    if (note) note.textContent = (getSessionToken()
        ? 'Позже этот заказ можно оплатить в разделе «Мои заказы».'
        : 'Сохраните номер заказа. Оставьте это окно открытым до оплаты.')
        + ' Если деньги уже списались, не платите повторно.';
    if (note && _pay.offer === 'genshin_value') {
        note.prepend(valueRepeatTime, document.createElement('br'));
    }
    const base = _pay.methods.find(m => !m.fee);
    document.getElementById('pay-methods').innerHTML = _pay.methods.map(m => {
        // kind — что это за способ (sbp / card / sberpay), provider — чья касса.
        // Старый сервер kind не присылает — тогда угадываем по id, как раньше.
        const kind = m.kind || (m.id === 'card' ? 'card' : 'sbp');
        const isCard = kind === 'card';
        const backup = m.id === 'p_sbp' || m.id === 'p_card';
        const sub = (isCard ? 'На защищённой странице банка или платёжного сервиса' : kind === 'sberpay' ? 'Через СберБанк Онлайн' : 'Через приложение банка')
            + (backup ? ' · если основной не проходит' : '');
        const extra = m.fee_amount ?? (base ? Math.round((m.amount - base.amount) * 100) / 100 : 0);
        const recommended = m.recommended ?? (m.id === 'sbp' && !m.fee);
        const hint = recommended ? 'Рекомендуем · ' + sub : sub;
        const tag = m.fee
            ? `<span class="pm-tag warn">комиссия +${Number(m.fee).toLocaleString('ru-RU')}%${extra ? ' · ' + _rub(extra) : ''}</span>`
            : '<span class="pm-tag ok">без комиссии</span>';
        return `<button class="pay-method pm-${m.id}" data-m="${m.id}" onclick="choosePay('${m.id}')">
                <span class="pm-check">${icon('check', 'pm-check-ic')}</span>
                <span class="pm-ic">${icon(isCard ? 'card' : 'bolt')}</span>
                <span class="pm-body"><b>${_escHtml(m.title)}</b><small>${hint}</small>${tag}</span>
                <span class="pm-sum">${_rub(m.amount)}</span>
            </button>`;
    }).join('');
    showPayMethods(!_pay.attempt);
    clearInterval(_payTimer);
    _payTimer = setInterval(_payTick, 1000);
    _payTick();
    showModal('pay-modal');
}
// A checkout URL belongs to one order and one tab. Keep it out of the page URL and analytics.
function savedPayment(pay) {
    try {
        const key = 'yae.pay.' + pay.id;
        const a = JSON.parse(sessionStorage.getItem(key));
        if (a && a.token === pay.token && a.until > Date.now() &&
            new URL(a.url).protocol === 'https:' &&
            pay.methods.some(m => m.id === a.method && Number(m.amount) === a.amount)) return a;
        sessionStorage.removeItem(key);
    } catch {}
    return null;
}
function showPayMethods(selecting) {
    const pay = _pay;
    pay.selecting = selecting;
    document.getElementById('pay-methods').hidden = !selecting;
    document.getElementById('pay-switch').hidden = selecting;
    const details = document.getElementById('pay-link-help');
    details.hidden = selecting;
    details.open = false;
    const value = pay.offer === 'genshin_value';
    document.getElementById('pay-sub').textContent = value
        ? 'Выгодный способ ✦ ' + (selecting ? 'Выберите, чем оплатить' : 'Продолжите оплату по прежней ссылке')
        : (selecting ? 'Выберите способ оплаты' : 'Можно продолжить с того места, где вы остановились.');
    choosePay(pay.attempt?.method || null);
}
// Способ выбирается явно — только после этого кнопка оплаты становится активной
function _payVerb(m) {
    const kind = m.kind || (m.id === 'card' ? 'card' : 'sbp');
    return kind === 'card' ? 'картой' : kind === 'sberpay' ? 'через SberPay' : 'через СБП';
}
function choosePay(id) {
    if (!_pay) return;
    _pay.chosen = id;
    document.querySelectorAll('#pay-methods .pay-method').forEach(b => {
        b.classList.toggle('chosen', b.dataset.m === id);
    });
    const go = document.getElementById('pay-go');
    if (!go) return;
    const m = _pay.methods.find(x => x.id === id);
    const help = document.getElementById('pay-sbp-help');
    if (help) help.hidden = !(m && (m.kind === 'sbp' || m.id === 'sbp' || m.id === 'p_sbp'));
    go.disabled = !m;
    go.classList.toggle('ready', !!m);
    if (m && _pay.attempt?.method === m.id) {
        const verb = _pay.attempt.reuseUntil <= Date.now() ? 'Получить новую ссылку на ' : 'Продолжить оплату ';
        go.textContent = verb + _rub(m.amount) + ' ' + _payVerb(m) + ' →';
        return;
    }
    go.innerHTML = m
        ? `Оплатить ${_rub(m.amount)} ${_payVerb(m)} →`
        : 'Выберите способ оплаты';
}
function _payTick() {
    const el = document.getElementById('pay-timer');
    if (!el || !_pay) return;
    if (_pay.deadline == null) { el.innerHTML = ''; return; }
    const left = Math.max(0, Math.round((_pay.deadline - Date.now()) / 1000));
    if (left <= 0) {
        clearInterval(_payTimer);
        el.classList.add('expired');
        el.innerHTML = icon('clock', 'ic-in') + 'Время на оплату вышло — заказ отменён. Оформите его заново.';
        document.querySelectorAll('#pay-methods .pay-method').forEach(b => b.disabled = true);
        const go = document.getElementById('pay-go');
        document.getElementById('pay-renew').disabled = true;
        if (go) { go.disabled = true; go.classList.remove('ready'); go.textContent = 'Время вышло'; }
        return;
    }
    el.classList.remove('expired');
    if (!_pay.busy && _pay.attempt && !_pay.attempt.expiryShown && _pay.attempt.reuseUntil <= Date.now()) {
        _pay.attempt.expiryShown = true;
        choosePay(_pay.chosen);
    }
    const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0');
    el.innerHTML = icon('clock', 'ic-in') + `Заказ отменится через <b>${mm}:${ss}</b>, если его не оплатить`;
}
async function paymentOptions(id, token) {
    const res = await fetch('/api/orders/pay_options', {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({order_id: id, pay_token: token})
    });
    return {res, data: await res.json()};
}

async function payNow(btn, renew = false) {
    const pay = _pay;
    if (!pay?.chosen || pay.busy || (pay.deadline && pay.deadline <= Date.now())) return;
    if (renew && !confirm('Создать новую ссылку на тот же заказ? Если деньги уже списались, нажмите «Отмена» и дождитесь подтверждения.')) return;
    const method = pay.chosen;
    const m = pay.methods.find(item => item.id === method);
    const attempt = pay.attempt?.method === method ? pay.attempt : null;
    const modal = document.getElementById('pay-modal');
    const active = () => _pay === pay && modal.classList.contains('active');
    pay.busy = true;
    const controls = modal.querySelectorAll('#pay-methods button, #pay-go, #pay-switch, #pay-renew');
    controls.forEach(b => b.disabled = true);
    const go = document.getElementById('pay-go');
    go.classList.add('loading');
    go.textContent = attempt ? 'Проверяем заказ…' : 'Создаём ссылку на оплату…';
    try {
        if (attempt) {
            const {res, data} = await paymentOptions(pay.id, pay.token);
            if (!active()) return;
            if (res.status === 400) {
                closeModal('pay-modal');
                showPaymentConfirmation(pay.id, pay.token);
                return;
            }
            if (!res.ok || !Array.isArray(data.methods)) throw new Error();
            if (!data.methods.some(x => x.id === method && Number(x.amount) === attempt.amount)) {
                openPayModal(data);
                toast('Условия оплаты изменились. Проверьте сумму и способ.', 'error');
                return;
            }
            if (!renew && attempt.reuseUntil > Date.now()) {
                leaveForPayment(attempt.url, pay.id, pay.token);
                return;
            }
        }
        const res = await fetch('/api/orders/pay', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({order_id: pay.id, pay_token: pay.token, method})
        });
        const data = await res.json();
        if (!res.ok || !data.payment_url) {
            if (active()) toast(data.message || data.detail || 'Не удалось создать ссылку на оплату', 'error');
            return;
        }
        const url = new URL(data.payment_url);
        if (url.protocol !== 'https:' || url.username || url.password) throw new Error();
        const until = pay.deadline || Date.now() + 3600000;
        const reuseUntil = m.provider === 'platega' ? Math.min(until, Date.now() + 15 * 60000) : until;
        pay.attempt = {url: url.href, method, amount: Number(data.amount ?? m.amount),
            token: pay.token, until, reuseUntil};
        try { sessionStorage.setItem('yae.pay.' + pay.id, JSON.stringify(pay.attempt)); } catch {}
        if (active()) leaveForPayment(url.href, pay.id, pay.token);
    } catch {
        if (active()) toast('Не удалось связаться с платёжным сервисом. Попробуйте ещё раз.', 'error');
    } finally {
        pay.busy = false;
        if (_pay === pay) {
            controls.forEach(b => b.disabled = false);
            go.classList.remove('loading');
            choosePay(pay.chosen);
            _payTick();
        }
    }
}

window.addEventListener('pageshow', event => {
    if (new URLSearchParams(location.search).has('paid')) return;
    if (!event.persisted && performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') return;
    try {
        const a = JSON.parse(sessionStorage.getItem(paymentAttemptKey));
        if (!a?.back || a.page !== location.pathname || Date.now() - a.saved >= 86400000) return;
        a.back = false;
        sessionStorage.setItem(paymentAttemptKey, JSON.stringify(a));
        openPayForOrder(a.orderId, a.token);
    } catch {}
});

async function openPayForOrder(id, token, btn) {
    if (btn) btn.disabled = true;
    try {
        const {res, data} = await paymentOptions(id, token);
        if (btn && (res.status === 405 || (res.status === 404 && data.detail === 'Not Found'))) {
            return await repayOrder(id, btn);
        }
        if (res.ok && data.methods) {
            closeModal('orders-modal');
            closeModal('payment-return-modal');
            openPayModal(data);
            document.getElementById('pay-title').textContent = 'Оплата заказа #S' + data.order_id;
        } else if (res.status === 400) {
            closeModal('orders-modal');
            closeModal('pay-modal');
            showPaymentConfirmation(id, token);
            toast(data.detail || 'Проверьте статус заказа', 'info');
        } else toast(data.message || data.detail || 'Не удалось открыть оплату', 'error');
    } catch {
        toast('Ошибка соединения. Попробуйте ещё раз', 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function repayOrder(id, btn, skipConfirm) {
    // Защита от случайной двойной оплаты: если человек уже оплатил, а статус
    // ещё не дошёл (колбэк платёжки может запоздать на пару минут) — предупреждаем
    if (!skipConfirm && !confirm('Если вы УЖЕ оплатили этот заказ — не оплачивайте повторно: статус обновится сам в течение пары минут.\n\nЕщё не оплачивали? Тогда жмите «ОК» — создадим новую ссылку на оплату.')) return;
    if (btn) { btn.disabled = true; btn.innerText = 'Создаём ссылку на оплату…'; }
    try {
        const res = await fetch('/api/orders/repay', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order_id: id })
        });
        const data = await res.json();
        if (data.payment_url) { leaveForPayment(data.payment_url, id, data.pay_token); return; }
        toast(data.message || data.detail || 'Не удалось создать ссылку на оплату', 'error');
    } catch (e) {
        toast('Ошибка соединения. Попробуйте ещё раз', 'error');
    }
    if (btn) { btn.disabled = false; btn.innerHTML = icon('card', 'ic-in ic-white') + 'Оплатить'; }
}

// Вызывается на странице игры: возвращает данные повтора, если они для этой игры
function consumeReorder(gameName, supportsOffers = false) {
    try {
        if (supportsOffers && gameName === 'Genshin Impact') {
            const pending = sessionStorage.getItem(VALUE_REORDER_KEY);
            if (pending) {
                sessionStorage.removeItem(VALUE_REORDER_KEY);
                const value = JSON.parse(pending);
                if (value?.game === gameName && isValueOrder(value) && Date.now() - value.ts < 300000) return value;
            }
        }
        const r = JSON.parse(localStorage.getItem('reorder') || 'null');
        if (r && r.game === gameName) { localStorage.removeItem('reorder'); return r; }
    } catch (e) {}
    return null;
}

// Трекер статуса: Оплата → Выполняется → Готово
function orderStatusLabel(order, paidLabel = 'Оплата получена') {
    if (order.status === 'Оплачен') {
        return order.method === 'login' && order.manager_received === true ? 'Заказ у менеджера' : paidLabel;
    }
    return order.status || 'В обработке';
}

function orderTrackerHTML(order) {
    const {status, method, manager_received} = order;
    // step: сколько шагов пройдено (0..3); fail — заказ отменён/ошибка
    let step = 0, fail = false;
    if (status === 'Оплачен') step = method === 'login' && manager_received === true ? 2 : 1;
    else if (status === 'Уточняем данные') step = 1;
    else if (status === 'Выполнен') step = 3;
    else if (status === 'Отменён' || status === 'Отменен' || status === 'Ошибка оплаты') { step = 1; fail = true; }
    const showHandoff = method === 'login' && (status !== 'Выполнен' || manager_received === true);
    const labels = ['Оплата', showHandoff ? 'Передача менеджеру' : 'Выполнение', 'Готово'];
    const dots = labels.map((l, i) => {
        const done = !fail && step > i;
        const cls = fail && i === 0 ? 'ot-dot ot-fail' : (done ? 'ot-dot ot-done' : 'ot-dot');
        return `<div class="ot-step"><span class="${cls}">${fail && i === 0 ? '✕' : (done ? '✓' : i + 1)}</span><small>${l}</small></div>`;
    }).join('<div class="ot-line' + '"></div>');
    return `<div class="order-tracker${fail ? ' ot-tracker-fail' : ''}">${dots}</div>`;
}

let _ordersRefreshTimer = null;
async function showEpicReminder() {
    const main = document.querySelector('main');
    if (!main || !getSessionToken() || document.getElementById('epic-reminder')) return;
    try {
        const res = await fetch('/api/orders/epic', { cache: 'no-store' });
        if (!res.ok || !(await res.json()).pending) return;
        const btn = document.createElement('button');
        btn.id = 'epic-reminder';
        btn.className = 'epic-choice';
        btn.textContent = '🌸 Есть вопрос по вашему заказу Genshin · Выбрать вариант →';
        btn.onclick = openOrdersModal;
        main.prepend(btn);
    } catch { /* The full offer is still available in order history. */ }
}

function epicOrderHTML(order) {
    const offer = order.epic;
    const id = Number(order.id);
    if (!offer || !Number.isSafeInteger(id) || !/^[a-f0-9]{12}$/.test(offer.token)) return '';
    const buttons = offer.choices.filter(([action]) => ['refund', 'wait', 'faster', 'back', 'switch', 'resume', 'sbp', 'p_card', 'card', 'p_site_card', 'p_sberpay', 'p_sbp'].includes(action))
        .map(([action, label]) => `<button type="button" class="epic-choice" data-action="${action}"
            onclick="chooseEpicOrder(this,${id},'${offer.token}')">${_escHtml(label)}</button>`).join('');
    const checkout = typeof offer.url === 'string' && /^https:\/\//i.test(offer.url)
        ? `<a class="epic-choice" data-action="pay" rel="noopener noreferrer" href="${_escHtml(offer.url).replace(/"/g, '&quot;')}">Перейти к доплате →</a>` : '';
    return `<div id="epic-order-${id}" class="epic-order"><div>${_escHtml(offer.text)}</div>${checkout}${buttons}
        <a href="https://t.me/donate_oper" target="_blank" rel="noopener noreferrer">Написать менеджеру</a></div>`;
}

async function chooseEpicOrder(btn, order_id, token) {
    const action = btn.dataset.action;
    if (action === 'refund' && !confirm('Запросить возврат? Сначала менеджер проверит заказ.')) return;
    const buttons = btn.parentElement.querySelectorAll('button');
    buttons.forEach(b => b.disabled = true);
    const previousLink = btn.parentElement.querySelector('[data-action=pay]');
    if (previousLink) previousLink.removeAttribute('href');
    try {
        const res = await fetch('/api/orders/epic', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order_id, token, action })
        });
        if (res.ok) {
            const data = await res.json();
            if (data.result && data.result !== 'Принято') toast(data.result, 'info');
            else if (!['switch', 'resume'].includes(action)) toast('Выбор сохранён', 'success');
        }
        else if (res.status === 503 && action !== 'refund') toast('Касса пока не ответила. Если деньги списались, не платите ещё раз. Напишите менеджеру.', 'error');
        else if (res.status === 409) toast('Заказ уже изменился. Проверьте статус.', 'error');
        else throw new Error();
    } catch {
        toast('Не удалось подтвердить выбор. Проверьте заказ или напишите менеджеру.', 'error');
    } finally {
        await refreshOrdersList();
    }
}

async function openOrdersModal() {
    showModal('orders-modal');
    // Автообновление статусов, пока окно открыто (раз в 20 секунд)
    clearInterval(_ordersRefreshTimer);
    _ordersRefreshTimer = setInterval(() => {
        const m = document.getElementById('orders-modal');
        if (!m || !m.classList.contains('active')) { clearInterval(_ordersRefreshTimer); return; }
        refreshOrdersList();
    }, 20000);
    await refreshOrdersList();
}
async function refreshOrdersList() {
    const container = document.getElementById('orders-list');
    // История берётся по токену сессии (уходит с запросом автоматически)
    if (!getSessionToken()) {
        container.innerHTML = '<div style="color: #a097b0; text-align: center; padding: 20px;">Пожалуйста, войдите (через Telegram или почту), чтобы видеть свои заказы.</div>';
        return;
    }

    // «Загрузку» показываем только при первом открытии — фоновое обновление не мигает
    if (!window.__ordersHistory) {
        container.innerHTML = '<div style="text-align:center; color:#a097b0; padding: 20px;">⏳ Загрузка заказов...</div>';
    }

    try {
        const res = await fetch('/api/orders/history', { cache: 'no-store' });
        if (res.status === 401) {
            window.__ordersHistory = null;
            container.innerHTML = '<p>Сессия истекла. Чтобы увидеть свои заказы, войдите снова тем же способом.</p><button class="auth-btn-primary" onclick="logout()">Выйти из старой сессии</button>';
            return;
        }
        if (!res.ok) throw new Error('orders history unavailable');
        const data = await res.json();
        if (!Array.isArray(data.orders)) throw new Error('invalid orders history');
        
        if (data.orders.length > 0) {
            if (!data.orders.some(o => o.epic?.url || o.epic?.choices?.some(([a]) => a === 'wait' || a === 'back' || a === 'resume'))) {
                document.getElementById('epic-reminder')?.remove();
            }
            window.__ordersHistory = data.orders;
            container.innerHTML = '';
            data.orders.forEach(o => {
                let statusColor = '#a097b0';
                if (o.status === 'Оплачен' || o.status === 'Выполнен') statusColor = '#4dff88';
                if (o.status === 'Ожидает оплаты' || o.status === 'В обработке') statusColor = '#ffcc00';
                if (o.status === 'Ошибка оплаты' || o.status === 'Отменен') statusColor = '#ff4d4d';
                const canPay = o.status === 'Ожидает оплаты' || o.status === 'Ошибка оплаты';
                const value = isValueOrder(o);
                const items = value ? o.offer_items : o.items;
                const pending = (o.method === 'uid' || value) && !['Выполнен', 'Отменён', 'Отменен'].includes(o.status);
                const canReorder = !canPay && !pending && REORDER_PAGES[o.game] && items && Object.keys(items).length;

                container.innerHTML += `
                    <div style="background: rgba(20, 15, 25, 0.8); border: 1px solid #3a2b4d; border-radius: 12px; padding: 15px; margin-bottom: 10px; transition: 0.3s;" onmouseover="this.style.borderColor='#ff7eb3'" onmouseout="this.style.borderColor='#3a2b4d'">
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div>
                                <div style="font-weight: bold; color: #fff; margin-bottom: 5px;">Заказ #S${o.id} <span style="color: #a097b0; font-size: 12px; margin-left: 5px;">${_escHtml(o.game)}</span></div>
                                ${value ? '<div style="color:#e9b7d3;font-size:13px;margin-bottom:5px">Выгодный способ</div>' : ''}
                                <div style="color: #ff7eb3; font-weight: bold; font-size: 16px;">${o.total_price} ₽</div>
                            </div>
                            <div style="color: ${statusColor}; font-weight: bold; font-size: 13px; background: rgba(0,0,0,0.3); padding: 5px 10px; border-radius: 8px;">
                                ${_escHtml(orderStatusLabel(o, 'Оплачен'))}
                            </div>
                        </div>
                        ${orderTrackerHTML(o)}
                        ${epicOrderHTML(o)}
                        ${o.status === 'Уточняем данные' || (pending && o.status === 'Оплачен') ? '<p>' + paymentStatusMessage(o) + '</p>' : ''}
                        ${canPay && o.pay_expires_in ? `<div class="order-pay-left">${icon('clock', 'ic-in')}На оплату осталось ~${Math.max(1, Math.ceil(o.pay_expires_in / 60))} мин</div>` : ''}
                        ${canPay ? `<button onclick="${o.pay_token ? `openPayForOrder(${o.id}, '${o.pay_token}', this)` : `repayOrder(${o.id}, this)`}" style="margin-top: 12px; width: 100%; background: linear-gradient(90deg, #ff4dff, #b300b3); border: none; color: #fff; padding: 10px; border-radius: 9px; font-weight: bold; cursor: pointer; transition: 0.2s; box-shadow: 0 4px 12px rgba(255, 77, 255, 0.25);">${icon('card', 'ic-in ic-white')}Оплатить</button>` : ''}
                        ${canReorder ? `<button onclick="reorderById(${o.id})" style="margin-top: 12px; width: 100%; background: transparent; border: 1px solid #ff7eb3; color: #ff7eb3; padding: 9px; border-radius: 9px; font-weight: bold; cursor: pointer; transition: 0.2s;" onmouseover="this.style.background='rgba(255,126,179,0.12)'" onmouseout="this.style.background='transparent'">${icon('repeat', 'ic-in')}Заказать снова</button>` : ''}
                    </div>
                `;
            });
        } else {
            container.innerHTML = '<div style="color: #a097b0; text-align: center; padding: 20px;">У вас пока нет заказов. Выберите игру в каталоге, чтобы оформить первую покупку!</div>';
        }
    } catch (e) {
        container.innerHTML = '<div style="color: #ff4d4d; text-align: center; padding: 20px;">Ошибка при загрузке. Попробуйте позже.</div>';
    }
}

// --- ЛОГИКА ОТЗЫВОВ ---
// Отзывы приходят с НАШЕГО сервера (/api/reviews — кэш комментариев из ТГ):
// виджет Telegram у части посетителей не грузится, поэтому рендерим сами.
// Если сервер ничего не отдал — фолбэк на виджет Telegram.
function _tgWidgetFallback(container) {
    const link = document.createElement('a');
    link.className = 'tg-reviews-link';
    link.href = 'https://t.me/donatsgenshin/1363';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Прочитать отзывы в Telegram';
    container.replaceChildren(link);
}
async function renderTgReviews(container) {
    try {
        const data = await (await fetch('/api/reviews')).json();
        // Telegram отдаёт комментарии по возрастанию даты — переворачиваем,
        // чтобы новые отзывы были сверху
        const list = (data.reviews || []).slice().reverse().slice(0, 30);
        if (!list.length) { _tgWidgetFallback(container); return; }
        container.innerHTML = list.map(r => {
            const name = (r.author || 'Гость').trim() || 'Гость';
            let date = '';
            try {
                if (r.date) date = new Date(r.date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
            } catch (e) {}
            return `<a class="rv-item" href="https://t.me/donatsgenshin/1363" target="_blank" rel="noopener" title="Открыть комментарии в Telegram">
                <div class="rv-ava">${_escHtml(name.charAt(0).toUpperCase())}</div>
                <div class="rv-body">
                    <div class="rv-name">${_escHtml(name)}</div>
                    <div class="rv-text">${_escHtml(r.text)}</div>
                    ${date ? `<div class="rv-date">${_escHtml(date)}</div>` : ''}
                </div>
            </a>`;
        }).join('');
    } catch (e) {
        _tgWidgetFallback(container);
    }
}
function openReviewsModal() {
    showModal('reviews-modal');
    const container = document.getElementById('reviews-list');
    if (container.dataset.loaded) return;
    container.dataset.loaded = '1';
    container.innerHTML = '<div style="text-align:center; color:#a097b0; padding: 30px;">⏳ Загрузка отзывов...</div>';
    renderTgReviews(container);
}

// --- ЧАСЫ РАБОТЫ ---
function openScheduleModal() {
    showModal('schedule-modal');
    loadSchedule();
}
async function loadSchedule() {
    const list = document.getElementById('schedule-list');
    if (!list) return;
    list.innerHTML = '<div style="color:#a097b0;text-align:center;padding:14px;">Загрузка…</div>';
    try {
        const s = await (await fetch('/api/schedule')).json();
        const tz = document.getElementById('schedule-tz');
        if (tz) tz.innerText = 'Часовой пояс: ' + (s.timezone || '—');
        const days = [['mon', 'Понедельник'], ['tue', 'Вторник'], ['wed', 'Среда'], ['thu', 'Четверг'], ['fri', 'Пятница'], ['sat', 'Суббота'], ['sun', 'Воскресенье']];
        const todayIdx = (new Date().getDay() + 6) % 7; // 0 = Пн
        list.innerHTML = days.map((d, i) => {
            const val = (s.days && s.days[d[0]]) || '';
            const today = i === todayIdx;
            return `<div class="sched-row${today ? ' today' : ''}"><span>${d[1]}${today ? ' <span class="sched-today">сегодня</span>' : ''}</span><b>${val || 'Выходной'}</b></div>`;
        }).join('');
        const note = document.getElementById('schedule-note');
        if (note) {
            if (s.note) { note.style.display = 'block'; note.innerText = '📌 ' + s.note; }
            else { note.style.display = 'none'; }
        }
    } catch (e) {
        list.innerHTML = '<div style="color:#ff4d4d;text-align:center;padding:14px;">Не удалось загрузить график</div>';
    }
}

// --- АКЦИИ И НОВОСТИ (управляются через бота) ---
function openPromosModal() {
    showModal('promos-modal');
    loadPromos();
}
async function loadPromos() {
    const grid = document.getElementById('promo-grid');
    if (!grid) return;
    grid.innerHTML = '<p style="grid-column:1/-1;color:#a097b0;text-align:center;padding:20px;">Загрузка…</p>';
    try {
        const promos = await (await fetch('/api/promos')).json();
        if (!promos.length) {
            grid.innerHTML = '<p style="grid-column:1/-1;color:#a097b0;text-align:center;padding:20px;">Пока нет акций — загляни позже 🌸</p>';
            return;
        }
        grid.innerHTML = promos.map(p => `
            <div class="promo-card">
                <span class="promo-tag ${p.type || 'sale'}">${p.tag || ''}</span>
                <div class="promo-icon">${p.icon || '🔥'}</div>
                <h3>${p.title || ''}</h3>
                <p>${p.text || ''}</p>
            </div>`).join('');
    } catch (e) {
        grid.innerHTML = '<p style="grid-column:1/-1;color:#ff4d4d;text-align:center;padding:20px;">Не удалось загрузить акции</p>';
    }
}

// --- ПОПАП-ОБЪЯВЛЕНИЕ (вкл/выкл через бота: подписка на канал и т.п.) ---
async function initAnnounce() {
    if (!document.getElementById('announce-modal')) return;
    try {
        const a = await (await fetch('/api/announce')).json();
        if (!a || !a.enabled) return;
        const sig = (a.title || '') + '|' + (a.text || '') + '|' + (a.link || '');
        if (sessionStorage.getItem('announce_seen') === sig) return; // раз за сессию (пока не изменили текст)
        document.getElementById('announce-title').innerText = a.title || 'Новости';
        document.getElementById('announce-text').innerText = a.text || '';
        const link = document.getElementById('announce-link');
        link.href = a.link || '#';
        link.innerText = a.button || 'Подписаться';
        setTimeout(() => showModal('announce-modal'), 1300);
        sessionStorage.setItem('announce_seen', sig);
    } catch (e) {}
}

// --- ЛОГИКА ТИКЕТОВ ---
function openPaymentSupport(modalId) {
    const orderId = document.getElementById(modalId).dataset.supportOrder;
    closeModal(modalId);
    showModal('support-modal');
    const label = document.getElementById('ticket-order');
    if (orderId) {
        label.textContent = 'Заказ #S' + orderId;
        label.hidden = false;
    }
    document.getElementById('ticket-form-section').style.display = 'block';
    document.getElementById('ticket-text').focus();
}

function toggleTicketForm() {
    const form = document.getElementById('ticket-form-section');
    form.style.display = form.style.display === 'none' ? 'block' : 'none';
}

async function submitTicket() {
    const text = document.getElementById('ticket-text').value;
    if (!text.trim()) return alert('Пожалуйста, опишите проблему.');
    
    const label = document.getElementById('ticket-order');
    const message = label.hidden ? text : label.textContent + '\n' + text;
    const tgUser = JSON.parse(localStorage.getItem('tg_user') || '{}');
    const firstName = tgUser.first_name || 'Гость';

    const btn = document.querySelector('#ticket-form-section button');
    const oldText = btn.innerText; btn.innerText = "Отправка ⏳..."; btn.disabled = true;

    try {
        const res = await fetch('/api/tickets/create', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ message, first_name: firstName })
        });
        const data = await res.json();
        if (data.status === 'success') {
            document.getElementById('ticket-text').value = '';
            toggleTicketForm();
            loadTickets();
            alert('Тикет отправлен! Ожидайте ответа от поддержки.');
        } else { alert('Ошибка: ' + data.detail); }
    } catch (e) { alert('Ошибка сети. Проверьте интернет.'); }
    
    btn.innerText = oldText; btn.disabled = false;
}

async function loadTickets() {
    const container = document.getElementById('tickets-history');
    if (!container) return;

    try {
        const res = await fetch('/api/tickets/history');
        if (res.status === 401) {
            container.textContent = 'Сессия истекла. Войдите снова, чтобы увидеть обращения.';
            return;
        }
        if (!res.ok) throw new Error('Ошибка загрузки обращений');
        const data = await res.json();
        
        if (data.tickets && data.tickets.length > 0) {
            container.innerHTML = '';
            data.tickets.forEach(t => {
                const isResolved = t.is_resolved === 1;
                const statusColor = isResolved ? '#4dff88' : '#ff7eb3';
                const statusText = isResolved ? '✅ Отвечен' : '⏳ В обработке';
                
                let replyHtml = '';
                if (isResolved && t.admin_reply) {
                    replyHtml = `<div style="margin-top: 10px; background: rgba(77, 255, 136, 0.1); padding: 10px; border-radius: 8px; border-left: 3px solid #4dff88; font-size: 13px; color: #d8c3e0; text-align: left;">
                                    <b style="color: #4dff88;">Ответ поддержки:</b><br>${_escHtml(t.admin_reply)}
                                 </div>`;
                }

                container.innerHTML += `
                    <div style="background: rgba(20, 15, 25, 0.8); border: 1px solid #3a2b4d; border-radius: 12px; padding: 12px; margin-bottom: 10px; text-align: left;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 12px;">
                            <span style="color: #a097b0;">Тикет #${t.id}</span>
                            <span style="color: ${statusColor}; font-weight: bold;">${statusText}</span>
                        </div>
                        <div style="color: #fff; font-size: 14px; line-height: 1.4;">${_escHtml(t.message)}</div>
                        ${replyHtml}
                    </div>
                `;
            });
        } else {
            container.innerHTML = '<div style="color: #a097b0; text-align: center; font-size: 13px; padding: 20px 0;">У вас пока нет тикетов.</div>';
        }
    } catch (e) { console.warn('Не удалось загрузить историю тикетов'); }
}

// --- КАЧЕСТВО ЭФФЕКТОВ: max / mid / low ---
// Пользователь выбирает в настройках; режим «Авто» меряет FPS и решает сам.
function fxMode() {
    const v = localStorage.getItem('setting_fx');
    if (v === 'max' || v === 'mid' || v === 'low') return v;
    return localStorage.getItem('fx_auto') || 'mid'; // результат авто-замера (до замера — средний)
}
function updateFx(mode) {
    if (mode === 'auto') {
        localStorage.removeItem('setting_fx');
        localStorage.removeItem('fx_auto'); // перемерим при следующей загрузке
        toast('Авто-режим: качество подберётся при следующей загрузке страницы', 'info');
    } else {
        localStorage.setItem('setting_fx', mode);
    }
    applySettings();
    if (typeof highlightFxButtons === 'function') highlightFxButtons();
}
// Замер FPS (только в режиме «Авто» и если ещё не меряли)
function initAutoFx() {
    // миграция со старого тумблера «Слабое устройство»
    if (localStorage.getItem('setting_lowend') === 'true' && !localStorage.getItem('setting_fx')) {
        localStorage.setItem('setting_fx', 'low');
        localStorage.removeItem('setting_lowend');
    }
    if (localStorage.getItem('setting_fx') || localStorage.getItem('fx_auto')) return;
    let frames = 0;
    let start = null;
    function tick(ts) {
        if (document.hidden) { start = null; frames = 0; requestAnimationFrame(tick); return; }
        if (start === null) { start = ts; frames = 0; }
        frames++;
        const elapsed = ts - start;
        if (elapsed >= 2500) {
            const fps = frames / (elapsed / 1000);
            const mode = fps >= 50 ? 'max' : (fps >= 32 ? 'mid' : 'low');
            localStorage.setItem('fx_auto', mode);
            applySettings();
            if (mode === 'low') toast('⚡ Включён экономный режим для плавной работы. Изменить можно в настройках.', 'info');
            return;
        }
        requestAnimationFrame(tick);
    }
    window.addEventListener('load', () => setTimeout(() => requestAnimationFrame(tick), 2000));
}
initAutoFx();

// --- НАСТРОЙКИ ---
function applySettings() {
    const isTreeOff = localStorage.getItem('setting_tree') === 'false';
    const isPetalsOff = localStorage.getItem('setting_petals') === 'false';
    const fx = fxMode();
    document.body.classList.toggle('no-tree', isTreeOff);
    document.body.classList.toggle('no-petals', isPetalsOff);
    document.body.classList.toggle('low-end-mode', fx === 'low');
    document.body.classList.toggle('fx-max', fx === 'max');
    renderWeather();
}
function updateSetting(key, val) { localStorage.setItem('setting_' + key, val); applySettings(); }
function highlightFxButtons() {
    const chosen = localStorage.getItem('setting_fx') || 'auto';
    document.querySelectorAll('.fx-btn').forEach(b => b.classList.toggle('active', b.dataset.fx === chosen));
    const hint = document.getElementById('fx-auto-hint');
    if (hint) {
        const auto = localStorage.getItem('fx_auto');
        const names = { max: 'Максимум', mid: 'Средний', low: 'Эконом' };
        hint.innerText = (chosen === 'auto' && auto) ? ('Авто выбрал: ' + names[auto]) : '';
    }
}
function openSettingsModal() {
    document.getElementById('toggle-tree').checked = localStorage.getItem('setting_tree') !== 'false';
    renderWeather();
    highlightFxButtons();
    showModal('settings-modal');
}

// --- АНИМАЦИЯ САКУРЫ ---
const PETAL_PALETTES = [
    'linear-gradient(135deg, #ffe0ee 0%, #ffb0d4 100%)', // светлый
    'linear-gradient(135deg, #ffb7d5 0%, #ff7eb3 100%)', // основной
    'linear-gradient(135deg, #ff9ec7 0%, #ff5fa2 100%)'  // насыщенный
];
// --- Лепестки внутри иконок игр (главная) ---
// На самих иконках сакура нарисована, но стоит на месте. Поверх пускаем несколько
// живых лепестков — та же форма, палитра и покачивание (petal-sway), что у
// лепестков по всему сайту, поэтому они выглядят как часть одного «ветра».
// Выключаются вместе с остальными: «Лепестки» в настройках, «Эконом», reduced-motion.
function initGameIconPetals() {
    const boxes = document.querySelectorAll('.game-icon-container');
    boxes.forEach((box, bi) => {
        if (box.querySelector('.gi-petals')) return;
        const layer = document.createElement('div');
        layer.className = 'gi-petals';
        layer.setAttribute('aria-hidden', 'true');
        const n = 4;
        for (let i = 0; i < n; i++) {
            const col = document.createElement('span');
            col.className = 'gi-col';
            const dur = 6 + Math.random() * 3;                       // 6–9 с на пролёт
            col.style.left = (8 + (84 / n) * i + Math.random() * 12).toFixed(1) + '%';
            col.style.animationDuration = dur.toFixed(1) + 's';
            // отрицательная задержка — к моменту открытия лепестки уже «в полёте»,
            // и у соседних карточек они не синхронны
            col.style.animationDelay = (-(Math.random() * dur) - bi * 0.7).toFixed(2) + 's';
            const p = document.createElement('span');
            p.className = 'gi-petal';
            const size = 10 + Math.random() * 5;                      // 10–15 px
            p.style.width = size.toFixed(1) + 'px';
            p.style.height = (size * 0.8).toFixed(1) + 'px';
            p.style.background = PETAL_PALETTES[(i + bi) % PETAL_PALETTES.length];
            p.style.setProperty('--petal-opacity', (0.7 + Math.random() * 0.25).toFixed(2));
            p.style.setProperty('--sway', (6 + Math.random() * 8).toFixed(0) + 'px');
            p.style.setProperty('--sway-duration', (2.2 + Math.random() * 1.4).toFixed(1) + 's');
            col.appendChild(p);
            layer.appendChild(col);
        }
        box.appendChild(layer);
    });
}
// Пока выключено — решаем, как должно выглядеть. Вернуть: раскомментировать строку ниже.
// document.addEventListener('DOMContentLoaded', initGameIconPetals);

function createPetal() {
    const fx = fxMode();
    if (localStorage.getItem('setting_petals') === 'false' || fx === 'low') return;
    if (document.hidden) return; // вкладка не видна — не плодим лепестки
    const container = document.getElementById('sakura-container');
    if (!container) return;
    // Лимит живых лепестков: максимум — как раньше (много), средний — умеренно
    const isMobile = window.innerWidth <= 768;
    const cap = fx === 'max' ? (isMobile ? 18 : 40) : (isMobile ? 8 : 16);
    if (container.childElementCount >= cap) return;

    const petal = document.createElement('div');
    petal.classList.add('petal');
    const inner = document.createElement('div');
    inner.classList.add('petal-inner');

    // Размер (6–15px), форма чуть вытянутая как настоящий лепесток
    const size = Math.random() * 9 + 6;
    petal.style.width = size + 'px';
    petal.style.height = (size * 0.85) + 'px';

    // По всей ширине экрана
    petal.style.left = (Math.random() * 100) + 'vw';

    // Случайный оттенок сакуры
    inner.style.background = PETAL_PALETTES[Math.floor(Math.random() * PETAL_PALETTES.length)];

    // Падение: ровная скорость вниз
    const duration = Math.random() * 6 + 9; // 9–15с
    petal.style.setProperty('--fall-duration', duration + 's');

    // Покачивание: плавное, со своей амплитудой и скоростью
    inner.style.setProperty('--petal-opacity', (Math.random() * 0.4 + 0.5).toFixed(2)); // 0.5–0.9 (глубина)
    inner.style.setProperty('--sway', (Math.random() * 25 + 15).toFixed(0) + 'px');     // 15–40px
    inner.style.setProperty('--sway-duration', (Math.random() * 1.5 + 2.5).toFixed(1) + 's'); // 2.5–4с

    petal.appendChild(inner);
    container.appendChild(petal);
    setTimeout(() => petal.remove(), duration * 1000);
}
// Общий выбор на устройстве. Учитываем старое отключение лепестков.
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const compactWeather = matchMedia('(max-width: 768px)');
let petalTimer;
function weatherChoice() {
    if (localStorage.getItem('setting_petals') === 'false') return 'off';
    const value = localStorage.getItem('setting_weather');
    return value === 'snow' || value === 'petals' ? value : 'auto';
}
function renderWeather() {
    const layer = document.getElementById('sakura-container');
    if (!layer) return;
    const choice = weatherChoice();
    const fx = fxMode();
    const hints = {
        auto: 'Снег в Genshin Impact, лепестки в остальных разделах',
        snow: 'Снег на главной и во всех играх',
        petals: 'Лепестки сакуры на главной и во всех играх',
        off: 'Снег и лепестки выключены'
    };
    const effect = choice === 'auto' ? document.body.dataset.weather || 'petals' : choice;
    const paused = motionPreference.matches || fx === 'low';
    const hint = document.getElementById('weather-hint');
    if (hint) {
        hint.textContent = !paused || choice === 'off' ? hints[choice] : motionPreference.matches
            ? 'Анимация отключена в настройках устройства'
            : 'В режиме «Эконом» снег и лепестки не показываются';
    }
    const option = document.querySelector('input[name="weather"][value="' + choice + '"]');
    if (option) option.checked = true;

    const active = paused ? 'off' : effect;
    const small = compactWeather.matches;
    const state = active + '-' + fx + '-' + small;
    if (layer.dataset.state === state) return;
    layer.dataset.state = state;
    clearInterval(petalTimer);
    layer.replaceChildren();
    layer.classList.toggle('snowfall', active === 'snow');
    if (active === 'off') return;
    if (active === 'petals') {
        petalTimer = setInterval(createPetal, (small ? 600 : 330) * (fx === 'max' ? 1 : 2));
        return;
    }
    // Один набор на экран. У разных снежинок разная глубина и начальная высота.
    const count = fx === 'max' ? (small ? 30 : 54) : (small ? 18 : 32);
    const flakes = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
        const flake = document.createElement('span');
        const crystal = i % 7 === 0;
        const depth = Math.random();
        const duration = 10 + (1 - depth) * 10;
        const size = crystal ? 10 + depth * 5 : 2 + depth * 3;
        flake.className = crystal ? 'snowflake crystal' : 'snowflake';
        flake.style.left = (i + Math.random()) * 100 / count + '%';
        flake.style.width = size + 'px';
        flake.style.setProperty('--drift', (Math.random() * 56 - 28) + 'px');
        flake.style.opacity = .35 + depth * .5;
        flake.style.animationDuration = duration + 's';
        flake.style.animationDelay = -Math.random() * duration + 's';
        flakes.appendChild(flake);
    }
    layer.appendChild(flakes);
}
document.querySelector('.weather-options')?.addEventListener('change', event => {
    const value = event.target.value;
    if (value === 'auto') localStorage.removeItem('setting_weather');
    else if (value !== 'off') localStorage.setItem('setting_weather', value);
    updateSetting('petals', value !== 'off');
});
motionPreference.addEventListener?.('change', renderWeather);
compactWeather.addEventListener?.('change', renderWeather);
window.addEventListener('pageshow', event => { if (event.persisted) applySettings(); });
window.addEventListener('storage', event => {
    if (['setting_petals', 'setting_weather'].includes(event.key)) applySettings();
});

// --- ПРОФИЛЬ И АВТОРИЗАЦИЯ ---
function getCurrentUser() {
    return JSON.parse(localStorage.getItem('tg_user') || 'null') || JSON.parse(localStorage.getItem('email_user') || 'null');
}
function openProfile() {
    const user = getCurrentUser();
    const loginView = document.getElementById('auth-login-view');
    const accView = document.getElementById('auth-account-view');
    if (user) {
        loginView.style.display = 'none';
        accView.style.display = 'block';
        document.getElementById('auth-account-name').innerText = user.first_name || 'Гость';
        loadReferral();
        _restorePromoUI();
    } else {
        loginView.style.display = 'block';
        accView.style.display = 'none';
    }
    showModal('auth-modal');
}
function switchAuthTab(tab) {
    const isEmail = tab === 'email';
    document.getElementById('auth-tab-email').classList.toggle('active', isEmail);
    document.getElementById('auth-tab-tg').classList.toggle('active', !isEmail);
    document.getElementById('auth-pane-email').style.display = isEmail ? 'block' : 'none';
    document.getElementById('auth-pane-tg').style.display = isEmail ? 'none' : 'block';
    // Сдвигает плавающую подсветку вкладок (см. #auth-modal .auth-tabs::before)
    const tabs = document.querySelector('#auth-modal .auth-tabs');
    if (tabs) tabs.classList.toggle('tg-active', !isEmail);
}
// --- СОХРАНЕНИЕ КОРЗИНЫ (переживает перезагрузку страницы, живёт 3 дня) ---
function saveCartState(game, method, cart) {
    try {
        if (cart && Object.keys(cart).length) {
            localStorage.setItem('saved_cart_' + game, JSON.stringify({ method, cart, ts: Date.now() }));
        } else {
            localStorage.removeItem('saved_cart_' + game);
        }
    } catch (e) {}
}
function loadCartState(game) {
    try {
        const d = JSON.parse(localStorage.getItem('saved_cart_' + game) || 'null');
        if (d && d.cart && Date.now() - (d.ts || 0) < 3 * 24 * 3600 * 1000) return d;
        localStorage.removeItem('saved_cart_' + game);
    } catch (e) {}
    return null;
}

// --- ПРОМОКОД ---
async function applyPromoCode() {
    const input = document.getElementById('promo-code-input');
    const msg = document.getElementById('promo-apply-msg');
    const btn = document.getElementById('promo-apply-btn');
    if (!input || !msg) return;
    const code = (input.value || '').trim().toUpperCase();
    if (!code) { msg.style.color = '#ff4d4d'; msg.innerText = 'Введите промокод'; return; }
    const oldText = btn.innerText; btn.innerText = '⏳...'; btn.disabled = true;
    try {
        const res = await fetch('/api/promo/check?code=' + encodeURIComponent(code));
        const data = await res.json();
        if (res.ok && data.valid) {
            localStorage.setItem('promo_code_applied', code);
            if (typeof refreshCheckoutButton === 'function') refreshCheckoutButton();
            const discText = data.discount_type === 'percent'
                ? `−${data.discount_value}%`
                : `−${data.discount_value}₽`;
            msg.style.color = '#4dff88';
            msg.innerText = `✅ Применён! Скидка ${discText} на следующий заказ`;
            btn.innerText = 'Изменить';
            btn.disabled = false;
        } else {
            msg.style.color = '#ff4d4d';
            msg.innerText = data.detail || 'Промокод не действителен';
            btn.innerText = oldText; btn.disabled = false;
        }
    } catch (e) {
        msg.style.color = '#ff4d4d'; msg.innerText = 'Ошибка сети';
        btn.innerText = oldText; btn.disabled = false;
    }
}
function clearPromoCode() {
    localStorage.removeItem('promo_code_applied');
    if (typeof refreshCheckoutButton === 'function') refreshCheckoutButton();
    const input = document.getElementById('promo-code-input');
    const msg = document.getElementById('promo-apply-msg');
    if (input) input.value = '';
    if (msg) { msg.style.color = ''; msg.innerText = ''; }
}
function _restorePromoUI() {
    const saved = localStorage.getItem('promo_code_applied');
    const input = document.getElementById('promo-code-input');
    const msg = document.getElementById('promo-apply-msg');
    const btn = document.getElementById('promo-apply-btn');
    if (!saved || !input) return;
    input.value = saved;
    if (msg) { msg.style.color = '#4dff88'; msg.innerText = `✅ Промокод активен: ${saved}`; }
    if (btn) btn.innerText = 'Изменить';
}

// --- РЕФЕРАЛЬНАЯ ПРОГРАММА ---
function myRefCode() {
    const tg = JSON.parse(localStorage.getItem('tg_user') || 'null');
    const em = JSON.parse(localStorage.getItem('email_user') || 'null');
    if (tg && tg.id) return 't' + tg.id;
    if (em && em.id) return 'e' + em.id;
    return '';
}
async function loadReferral() {
    const code = myRefCode();
    const linkEl = document.getElementById('ref-link');
    if (!code || !linkEl) return;
    linkEl.value = location.origin + '/index.html?ref=' + code;
    try {
        const d = await (await fetch('/api/referral/info?code=' + encodeURIComponent(code))).json();
        document.getElementById('ref-invited').innerText = d.invited;
        renderTier(d.tier);
    } catch (e) {}
}
function renderTier(t) {
    if (!t || !document.getElementById('tier-name')) return;
    document.getElementById('tier-icon').innerText = t.icon || '🌱';
    document.getElementById('tier-name').innerText = t.name || 'Новичок';
    document.getElementById('tier-disc').innerText = t.discount ? ('−' + t.discount + '% на заказы') : '';
    const fill = document.getElementById('tier-progress-fill');
    const nextEl = document.getElementById('tier-next');
    if (t.next_at) {
        const pct = Math.min(100, Math.round((t.spent / t.next_at) * 100));
        fill.style.width = pct + '%';
        nextEl.innerHTML = `Потрачено <b>${t.spent}₽</b> из <b>${t.next_at}₽</b> до ${t.next_icon || ''} ${t.next_name}`;
    } else {
        fill.style.width = '100%';
        nextEl.innerHTML = `Максимальный уровень! 🎉 Потрачено <b>${t.spent}₽</b>`;
    }
}
// Объяснение «почему процент маленький» под вопросиком. Свёрнуто по
// умолчанию: любопытным — ответ, остальным — не мешает.
function toggleRefWhy(btn) {
    const el = document.getElementById('ref-why');
    if (!el) return;
    const opening = el.hasAttribute('hidden');
    if (opening) el.removeAttribute('hidden'); else el.setAttribute('hidden', '');
    if (btn) btn.setAttribute('aria-expanded', opening ? 'true' : 'false');
}
function copyRefLink() {
    const i = document.getElementById('ref-link');
    if (!i) return;
    i.select();
    navigator.clipboard.writeText(i.value).then(() => {
        const b = document.getElementById('ref-copy-btn');
        if (b) { const t = b.innerText; b.innerText = '✓ Скопировано'; setTimeout(() => b.innerText = t, 1500); }
    });
}
async function initCheckoutReferral() {
    const box = document.getElementById('ref-checkout-box');
    if (!box) return;
    let show = false;

    // Активный промокод — показываем в корзине, что скидка применится
    const promoCode = localStorage.getItem('promo_code_applied');
    let promoNote = document.getElementById('promo-checkout-note');
    if (promoCode) {
        try {
            const pd = await (await fetch('/api/promo/check?code=' + encodeURIComponent(promoCode))).json();
            if (pd && pd.valid) {
                if (!promoNote) {
                    promoNote = document.createElement('div');
                    promoNote.id = 'promo-checkout-note';
                    box.insertBefore(promoNote, box.firstChild);
                }
                const discText = pd.discount_type === 'percent' ? `−${pd.discount_value}%` : `−${pd.discount_value}₽`;
                promoNote.innerHTML = `🎟 Промокод <b>${promoCode}</b> (${discText}) применится при оплате`;
                promoNote.style.display = 'block';
                show = true;
            } else {
                localStorage.removeItem('promo_code_applied'); // код протух — убираем
                if (typeof refreshCheckoutButton === 'function') refreshCheckoutButton();
                if (promoNote) promoNote.style.display = 'none';
            }
        } catch (e) {}
    } else if (promoNote) promoNote.style.display = 'none';
    const myCode = myRefCode();
    const refCode = localStorage.getItem('ref_code');
    const note = document.getElementById('ref-discount-note');
    if (refCode && myCode && refCode !== myCode) { if (note) note.style.display = 'block'; show = true; }
    else if (note) note.style.display = 'none';
    const balRow = document.getElementById('ref-balance-row');
    const tierNote = document.getElementById('tier-discount-note');
    if (myCode) {
        try {
            const d = await (await fetch('/api/referral/info?code=' + encodeURIComponent(myCode))).json();
            if (tierNote && d.tier && d.tier.discount > 0) {
                tierNote.innerHTML = `${d.tier.icon} Скидка статуса <b>${d.tier.name}</b> −${d.tier.discount}% применится при расчёте заказа`;
                tierNote.style.display = 'block'; show = true;
            } else if (tierNote) tierNote.style.display = 'none';
            if (balRow) balRow.style.display = 'none'; // баланс применяется автоматически, без чекбокса
        } catch (e) {}
    }
    box.style.display = show ? 'block' : 'none';
}
function onTelegramAuth(user) {
    fetch('/api/auth/telegram', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(user) })
    .then(res => res.json()).then(data => { if(data.status==='success'){ localStorage.setItem('tg_user', JSON.stringify(user)); if(data.token) localStorage.setItem('session_token', data.token); location.reload(); }});
}

// Вход через бота: создаём код, открываем бота, опрашиваем статус.
// Надёжно в РФ (не трогает oauth.telegram.org, который замедлен).
let _tgLoginTimer = null;
async function startTgLogin(btn) {
    const status = document.getElementById('tg-login-status');
    const reset = () => { if (btn) { btn.disabled = false; btn.innerHTML = icon('plane', 'ic-in') + 'Войти через Telegram'; } };
    // Окно открываем СИНХРОННО (до await) — иначе блокировщик всплывашек не пустит
    let win = null;
    try { win = window.open('', '_blank'); } catch (e) {}
    if (btn) { btn.disabled = true; btn.innerHTML = 'Открываем Telegram…'; }
    try {
        const data = await (await fetch('/api/auth/tg_start', { method: 'POST' })).json();
        if (!data.link || !data.code || !data.poll_secret) throw new Error();
        if (win) win.location.href = data.link; else window.location.href = data.link;
        if (status) status.innerHTML = 'В Telegram нажмите «Старт». Ждём подтверждения…<br><a href="' + data.link + '" target="_blank" style="color:#ff7eb3;">Не открылось? Нажмите сюда</a>';
        clearInterval(_tgLoginTimer);
        let tries = 0;
        _tgLoginTimer = setInterval(async () => {
            if (++tries > 60) { clearInterval(_tgLoginTimer); if (status) status.innerText = '⌛ Время вышло. Нажмите кнопку ещё раз.'; reset(); return; }
            // окно входа закрыли — прекращаем опрос
            if (!document.getElementById('auth-modal').classList.contains('active')) { clearInterval(_tgLoginTimer); return; }
            try {
                const pd = await (await fetch('/api/auth/tg_poll', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code: data.code, poll_secret: data.poll_secret })
                })).json();
                if (pd.status === 'authorized' && pd.token) {
                    clearInterval(_tgLoginTimer);
                    localStorage.setItem('tg_user', JSON.stringify(pd.user || {}));
                    localStorage.setItem('session_token', pd.token);
                    if (status) status.innerText = '✅ Вход выполнен!';
                    location.reload();
                } else if (pd.status === 'expired') {
                    clearInterval(_tgLoginTimer);
                    if (status) status.innerText = '⚠️ Ссылка устарела. Нажмите кнопку ещё раз.';
                    reset();
                }
            } catch (e) {}
        }, 2000);
    } catch (e) {
        if (win) try { win.close(); } catch (_) {}
        if (status) status.innerText = '❌ Не удалось начать вход. Попробуйте ещё раз.';
        reset();
    }
}
// Подсветка кнопки профиля, когда пользователь вошёл
function showUserProfile(user) {
    const btn = document.getElementById('profile-btn-icon');
    if (!btn) return;
    if (typeof user.photo_url === 'string' && user.photo_url.startsWith('https://')) {
        const image = document.createElement('img');
        image.src = user.photo_url;
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        image.style.cssText = 'width:100%;height:100%;object-fit:cover';
        btn.replaceChildren(image);
    }
    btn.classList.add('logged-in');
}
// --- ВХОД ПО ПОЧТЕ + КОД ---
async function requestEmailCode() {
    const email = (document.getElementById('email-login-input').value || '').trim();
    const msg = document.getElementById('email-login-msg');
    if (!email) { msg.style.color = '#ff4d4d'; msg.innerText = 'Введите почту'; return; }
    msg.style.color = '#a097b0'; msg.innerText = 'Отправляем код ⏳...';
    try {
        const res = await fetch('/api/auth/email/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
        const data = await res.json();
        if (res.ok) {
            document.getElementById('email-code-step').style.display = 'block';
            msg.style.color = '#4dff88'; msg.innerText = 'Код отправлен на почту ✉️';
        } else { msg.style.color = '#ff4d4d'; msg.innerText = data.detail || 'Ошибка'; }
    } catch (e) { msg.style.color = '#ff4d4d'; msg.innerText = 'Ошибка сети'; }
}
async function verifyEmailCode() {
    const email = (document.getElementById('email-login-input').value || '').trim();
    const code = (document.getElementById('email-code-input').value || '').trim();
    const msg = document.getElementById('email-login-msg');
    if (!code) { msg.style.color = '#ff4d4d'; msg.innerText = 'Введите код'; return; }
    msg.style.color = '#a097b0'; msg.innerText = 'Проверяем ⏳...';
    try {
        const res = await fetch('/api/auth/email/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code }) });
        const data = await res.json();
        if (res.ok) {
            localStorage.setItem('email_user', JSON.stringify({ first_name: data.user.masked, email: data.user.email, id: data.user.id, type: 'email' }));
            if (data.token) localStorage.setItem('session_token', data.token);
            location.reload();
        } else { msg.style.color = '#ff4d4d'; msg.innerText = data.detail || 'Неверный код'; }
    } catch (e) { msg.style.color = '#ff4d4d'; msg.innerText = 'Ошибка сети'; }
}

function logout() { localStorage.removeItem('tg_user'); localStorage.removeItem('email_user'); localStorage.removeItem('session_token'); location.reload(); }

// === Товары: категории + карточки (общий рендер для всех игр) ===
let PRODUCT_META = {};
let CATEGORY_ICONS = {};
// {игра: {товар: файл}} — картинки, назначенные админом в боте (/products).
// Товары приходят из Google-таблицы, в коде страниц их нет, поэтому картинку
// ищем сначала здесь и только потом по правилам getIcon() на странице игры.
let PRODUCT_IMAGES = {};
let DISCOUNTS_DATA = {};
async function loadProductMeta() {
    // Все три запроса — параллельно (быстрее загрузка товаров)
    const [disc, meta, icons, pimgs] = await Promise.all([
        fetch('/api/discounts').then(r => r.json()).catch(() => ({})),
        Object.keys(PRODUCT_META).length ? Promise.resolve(PRODUCT_META) : fetch('/api/product_meta').then(r => r.json()).catch(() => ({})),
        fetch('/api/category_icons').then(r => r.json()).catch(() => ({})),
        fetch('/api/product_images').then(r => r.json()).catch(() => ({}))
    ]);
    DISCOUNTS_DATA = disc || {};
    PRODUCT_META = meta || {};
    CATEGORY_ICONS = icons || {};
    PRODUCT_IMAGES = pimgs || {};
}
function catLabel(cat) {
    const ic = CATEGORY_ICONS[cat];
    return ic ? (ic + ' ' + cat) : cat;
}
// The price list and existing carts can still contain the original spelling.
function productDisplayName(name) {
    return name === 'Ообый выгодный набор' ? 'Особый выгодный набор' : name;
}

// Small shop illustrations. Match the item first, then its catalogue family.
const productLabelThemes = {
    'Genshin Impact': {
        items: [
            [/летопись/i, 'chronicle'], [/эпос/i, 'epic'], [/хор/i, 'choir'],
            [/гимн/i, 'hymn'], [/карточка.*питомец/i, 'chest'], [/питомец/i, 'sprout'],
            [/карточка/i, 'card'], [/луна/i, 'moon'], [/гранул/i, 'granule'],
            [/е лань/i, 'dress']
        ],
        categories: { 'Боевой пропуск': 'hymn', 'Скины': 'dress', 'Промокоды': 'card',
            'Благословление полой Луны': 'moon', 'Астральный предел': 'granule' },
        currency: 'gem'
    },
    'Honkai: Star Rail': {
        items: [
            [/особый билет/i, 'ticket'], [/набор/i, 'railset'], [/снабжения/i, 'supply'],
            [/медаль/i, 'medal'], [/слава/i, 'glory']
        ],
        categories: { 'Наборы': 'railset', 'Пропуск снабжения': 'supply', 'Боевой пропуск': 'glory' },
        currency: 'essence'
    },
    'Wuthering Waves': {
        items: [
            [/subscription/i, 'lunar'], [/insider/i, 'insider'], [/connoisseur/i, 'connoisseur'],
            [/крылья/i, 'wing'], [/мотоцикл/i, 'bike'], [/астрит/i, 'wish']
        ],
        categories: { 'Lunite Subscription': 'lunar', 'Боевой пропуск': 'insider',
            'Крылья': 'wing', 'Мотоциклы': 'bike', 'Наборы (Bundles)': 'wish' },
        currency: 'lunite'
    },
    'Zenless Zone Zero': {
        items: [
            [/подпис/i, 'inter'], [/премиальный/i, 'riduplus'], [/продвинутый/i, 'ridu'],
            [/добро пожаловать/i, 'welcome']
        ],
        categories: { 'Интернот-подписка': 'inter', 'Фонд Риду (БП)': 'ridu', 'Наборы': 'welcome' },
        currency: 'mono'
    }
};

function productLabelHTML(game, name) {
    const theme = productLabelThemes[game];
    if (!theme) return _escHtml(productDisplayName(name));
    const category = PRODUCT_META[game]?.[name]?.cat;
    const match = theme.items.find(([pattern]) => pattern.test(name));
    const badge = match?.[1] || (Object.hasOwn(theme.categories, category) && theme.categories[category]) || theme.currency;
    const label = productDisplayName(name).replace(/^(?:💠|🔵|📼|🌙|🟢|🔥|♦|🗃)\uFE0F?\s*/u, '');
    return `<span class="product-label-icon label-${badge}" aria-hidden="true"></span>&nbsp;${_escHtml(label)}`;
}

function productCardHTML(name, price, icon, nameDecorator, discounts) {
    const dataName = encodeURIComponent(name);
    const regular = Number(window.genshinValue?.regularPrice(name)) || 0;
    const disc = regular ? 0 : DISCOUNTS_DATA[name] || (discounts && discounts[name]) || 0;
    let badge = '', priceHtml = price + ' ₽';
    if (regular > price) {
        const percent = window.genshinValue.percent(regular, price);
        if (percent) badge = `<div class="discount-badge">−${_escHtml(percent)}</div>`;
        priceHtml = `<span class="old-price" style="white-space:nowrap">${_rub(regular)}</span> <span style="white-space:nowrap">${_rub(price)}</span>`;
    } else if (disc > 0) {
        const oldP = Math.round(price / (1 - disc / 100));
        badge = `<div class="discount-badge">-${disc}%</div>`;
        priceHtml = `<span class="old-price">${oldP} ₽</span>${price} ₽`;
    }
    const displayName = productDisplayName(name);
    const disp = nameDecorator ? nameDecorator(displayName) : _escHtml(displayName);
    return `<div class="product-card">${badge}
        <div class="product-info-top"><div class="product-icon">${icon}</div><div class="product-name">${disp}</div></div>
        <div class="product-info-bottom">
            <div class="product-price">${priceHtml}</div>
            <div class="card-controls">
                <button type="button" class="minus-btn" data-name="${dataName}" onclick="removeFromCart(decodeURIComponent(this.dataset.name))">−</button>
                <span class="card-count"></span>
                <button type="button" class="buy-btn" data-name="${dataName}" onclick="addToCart(event, decodeURIComponent(this.dataset.name))">В корзину</button>
            </div>
        </div></div>`;
}
// Картинка товара: сначала назначенная в боте, иначе — правила страницы игры.
// data-fb содержит разметку обычной иконки на случай сбоя загрузки назначенной.
function productIcon(game, fallbackGetIcon) {
    const files = PRODUCT_IMAGES[game] || {};
    return function (name) {
        const f = files[name];
        if (!f || !/^[a-zA-Z0-9_.-]+$/.test(f)) return fallbackGetIcon(name);
        const alt = String(fallbackGetIcon(name)).replace(/"/g, '&quot;');
        // Размеры и свечение — ровно как у стандартных иконок товаров на страницах игр,
        // иначе назначенная в боте картинка выглядит крупнее и без подсветки
        return '<img data-shop-src="images/' + f + '" loading="lazy" alt="" ' +
            'data-fb="' + alt + '" style="width: 130px; height: 130px; object-fit: contain; ' +
            'filter: drop-shadow(0 0 15px rgba(255, 126, 179, 0.6)); margin-top: -10px;">';
    };
}

function renderGroupedProducts(gridId, serverPrices, method, game, getIconRaw, nameDecorator, discounts) {
    const grid = document.getElementById(gridId);
    if (!grid) return;
    const getIcon = productIcon(game, getIconRaw);
    const meta = PRODUCT_META[game] || {};
    const cur = serverPrices[method] || {};
    const otherMethod = method === 'uid' ? 'login' : 'uid';
    const other = serverPrices[otherMethod] || {};
    const otherLabel = otherMethod === 'uid' ? 'по UID' : 'по входу';
    const availNow = n => cur[n] && cur[n] != 0;
    const availOther = n => other[n] && other[n] != 0;

    // Без меты — плоский список доступных
    if (!Object.keys(meta).length) {
        const names = Object.keys(cur).filter(availNow);
        grid.classList.remove('grouped');
        grid.innerHTML = names.length
            ? names.map(n => productCardHTML(n, cur[n], getIcon(n), nameDecorator, discounts)).join('')
            : '<p style="grid-column:1/-1;color:#a097b0;">Товары не загружены.</p>';
        return;
    }

    // Группируем ВСЕ товары (из обоих методов), порядок категорий — по первому появлению
    const order = [];
    const groups = {};
    const allKeys = Object.keys(cur).concat(Object.keys(other).filter(k => !(k in cur)));
    allKeys.forEach(n => {
        if (!availNow(n) && !availOther(n)) return;
        const cat = (meta[n] && meta[n].cat) || 'Другое';
        if (!groups[cat]) { groups[cat] = []; order.push(cat); }
        groups[cat].push(n);
    });
    const priceOf = n => availNow(n) ? cur[n] : (other[n] || 0);
    Object.values(groups).forEach(arr => arr.sort((a, b) => priceOf(a) - priceOf(b)));

    const allNow = order.reduce((acc, c) => acc.concat(groups[c].filter(availNow)), []);
    window.__catCtx = { groups, cur, getIcon, nameDecorator, discounts, allNow, availNow, otherLabel };

    grid.classList.add('grouped');
    const searchBox = `<label class="prod-search-wrap">${icon('search', 'prod-search-ic')}<input class="prod-search" id="prod-search" type="search" aria-label="Поиск товара" placeholder="Поиск товара…" autocomplete="off" oninput="searchProducts(this.value)"></label>`;
    const chips = searchBox + `<button type="button" class="category-toggle" aria-expanded="false" aria-controls="catalog-categories" onclick="this.setAttribute('aria-expanded', this.getAttribute('aria-expanded') !== 'true')">Категория <strong>Все</strong></button><div class="cat-tabs" id="catalog-categories"><button class="cat-tab active" data-cat="__all" onclick="filterCategory(this)">Все <span class="cat-count">${allNow.length}</span></button>` +
        order.map(c => {
            const cnt = groups[c].filter(availNow).length;
            const badge = cnt > 0 ? `<span class="cat-count">${cnt}</span>` : `<span class="cat-count cat-locked">${otherLabel}</span>`;
            return `<button class="cat-tab${cnt === 0 ? ' cat-tab-locked' : ''}" data-cat="${encodeURIComponent(c)}" onclick="filterCategory(this)">${catLabel(c)} ${badge}</button>`;
        }).join('') +
        `</div>`;
    const cards = allNow.map(n => productCardHTML(n, cur[n], getIcon(n), nameDecorator, discounts)).join('');
    grid.innerHTML = chips + `<div class="prod-grid" id="prod-grid-main">${cards}</div>`;
}
function searchProducts(query) {
    const ctx = window.__catCtx;
    const grid = document.getElementById('prod-grid-main');
    if (!ctx || !grid) return;
    clearTimeout(ctx.filterTimer);
    grid.style.opacity = '1';
    const q = (query || '').trim().toLowerCase();
    if (!q) {
        // Пустой запрос — возвращаем активную категорию
        const active = document.querySelector('.cat-tab.active');
        if (active) filterCategory(active);
        return;
    }
    // Ищем по ВСЕМ доступным товарам, независимо от выбранной категории
    const upgrade = typeof CATALOG_UPGRADE === 'undefined' ? null : CATALOG_UPGRADE;
    const items = ctx.allNow.filter(n => productDisplayName(n).toLowerCase().includes(q) ||
        n.toLowerCase().includes(q) || (n === upgrade?.name && upgrade.keywords.includes(q)));
    grid.innerHTML = items.length
        ? items.map(n => productCardHTML(n, ctx.cur[n], ctx.getIcon(n), ctx.nameDecorator, ctx.discounts)).join('')
        : `<div class="cat-unavailable">😔 Ничего не нашлось по запросу «${_escHtml(q)}»</div>`;
    if (typeof syncCatalogButtons === 'function') syncCatalogButtons();
}
function filterCategory(el) {
    const ctx = window.__catCtx;
    if (!ctx) return;
    const search = document.getElementById('prod-search');
    if (search) search.value = ''; // выбор категории сбрасывает поиск
    document.querySelectorAll('.cat-tab').forEach(t => t.classList.remove('active'));
    el.classList.add('active');
    const cat = (el.dataset.cat && el.dataset.cat !== '__all') ? decodeURIComponent(el.dataset.cat) : '__all';
    const toggle = document.querySelector('.category-toggle');
    if (toggle) {
        toggle.querySelector('strong').textContent = cat === '__all' ? 'Все' : cat;
        if (el === document.activeElement && toggle.offsetWidth) toggle.focus({preventScroll: true});
        toggle.setAttribute('aria-expanded', 'false');
    }
    const grid = document.getElementById('prod-grid-main');
    if (!grid) return;
    clearTimeout(ctx.filterTimer);
    grid.style.opacity = '0';
    ctx.filterTimer = setTimeout(() => {
        if (ctx !== window.__catCtx) return;
        const items = (cat === '__all') ? ctx.allNow : (ctx.groups[cat] || []).filter(ctx.availNow);
        if (items.length) {
            grid.innerHTML = items.map(n => productCardHTML(n, ctx.cur[n], ctx.getIcon(n), ctx.nameDecorator, ctx.discounts)).join('');
        } else {
            grid.innerHTML = `<div class="cat-unavailable">🔒 Эти товары доступны при пополнении <b>${ctx.otherLabel}</b>.<br>Переключите метод вверху страницы ☝️</div>`;
        }
        grid.style.opacity = '1';
        if (typeof syncCatalogButtons === 'function') syncCatalogButtons();
    }, 150);
}

// --- Глазок на пароле + «видно пока печатаешь» ---
const PW_EYE_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
const PW_EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';
function enhancePasswordFields() {
    document.querySelectorAll('input[type="password"]').forEach(inp => {
        if (inp.dataset.pwEnhanced) return;
        inp.dataset.pwEnhanced = '1';
        const wrap = document.createElement('div');
        wrap.className = 'pw-wrap';
        inp.parentNode.insertBefore(wrap, inp);
        wrap.appendChild(inp);
        inp.style.paddingRight = '42px';
        const eye = document.createElement('button');
        eye.type = 'button'; eye.className = 'pw-eye'; eye.setAttribute('tabindex', '-1');
        eye.setAttribute('aria-label', 'Показать пароль');
        eye.innerHTML = PW_EYE_OPEN;
        wrap.appendChild(eye);
        eye.addEventListener('click', () => {
            const show = inp.type === 'password';
            inp.type = show ? 'text' : 'password';
            eye.innerHTML = show ? PW_EYE_OFF : PW_EYE_OPEN;
            inp.focus();
        });
    });
}
function bindEnter(id, fn) {
    const el = document.getElementById(id);
    if (el && !el.dataset.enterBound) {
        el.dataset.enterBound = '1';
        el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fn(); } });
    }
}

// --- Cookie-баннер (152-ФЗ) ---
function acceptCookies() {
    localStorage.setItem('cookie_ok', '1');
    const b = document.getElementById('cookie-banner');
    if (b) b.classList.remove('show');
}
function initCookieBanner() {
    if (localStorage.getItem('cookie_ok')) return;
    const b = document.getElementById('cookie-banner');
    if (b) setTimeout(() => b.classList.add('show'), 800);
}

// Service Worker отключён (ломал сайт в Safari null-ответом). Снимаем любой
// ранее установленный SW и чистим его кэши — чтобы у всех сайт работал напрямую.
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations()
        .then((regs) => regs.forEach((r) => r.unregister()))
        .catch(() => {});
    if (window.caches && caches.keys) {
        caches.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
    }
}

// --- «Запомнить мои данные» (контакт + UID, только локально в браузере) ---
function initRememberContact() {
    const contact = document.getElementById('contact-input');
    if (!contact || document.getElementById('remember-me')) return; // только на странице игры
    const uid = document.querySelector('#uid-input:not([data-skip-remember])');
    const pageGame = document.body.dataset.catalogGame;
    const uidKey = pageGame ? 'uid:' + pageGame : 'uid';

    const lbl = document.createElement('label');
    lbl.style.cssText = 'display:flex;align-items:center;gap:8px;margin-top:10px;cursor:pointer;font-size:12px;color:#a097b0;';
    lbl.innerHTML = '<input type="checkbox" id="remember-me" style="accent-color:#ff7eb3;width:16px;height:16px;flex-shrink:0;"> Запомнить контакт и UID на этом устройстве';
    (contact.closest('.input-field') || contact).insertAdjacentElement('afterend', lbl);
    const cb = document.getElementById('remember-me');

    if (pageGame && !uid) lbl.lastChild.textContent = ' Запомнить контакт на этом устройстве';
    const saved = JSON.parse(localStorage.getItem('saved_contact') || 'null');
    cb.checked = pageGame ? !!saved : true;
    if (saved) {
        if (saved.contact && !contact.value) contact.value = saved.contact;
        if (uid && saved[uidKey] && !uid.value) uid.value = saved[uidKey];
        if (saved.contactMethod === 'vk' && typeof switchContact === 'function') switchContact('vk');
    }

    function save() {
        if (!cb.checked) { localStorage.removeItem('saved_contact'); return; }
        const contacts = JSON.parse(localStorage.getItem('saved_contact') || '{}');
        const savedIds = Object.fromEntries(Object.entries(contacts).filter(([key]) =>
            key === 'uid' || (key.startsWith('uid:') && Object.hasOwn(REORDER_PAGES, key.slice(4)))));
        localStorage.setItem('saved_contact', JSON.stringify({
            contact: contact.value || '',
            ...savedIds,
            ...(uid ? {[uidKey]: uid.value || ''} : {}),
            contactMethod: (typeof currentContact !== 'undefined') ? currentContact : 'tg'
        }));
    }
    contact.addEventListener('input', save);
    if (uid) uid.addEventListener('input', save);
    cb.addEventListener('change', save);
}

// --- Красивые toast-уведомления (заменяют системный alert) ---
function toast(msg, type) {
    const m = String(msg);
    if (!type) {
        if (/✅|успешн/i.test(m)) type = 'success';
        else if (/❌|ошибк|пожалуйста|пуст|неверн|не удал|укажите/i.test(m)) type = 'error';
        else type = 'info';
    }
    let box = document.getElementById('toast-box');
    if (!box) { box = document.createElement('div'); box.id = 'toast-box'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast toast-' + type;
    const icon = type === 'success' ? '✅' : (type === 'error' ? '⚠️' : '🔔');
    t.innerHTML = `<span class="toast-ic">${icon}</span><span class="toast-msg"></span><button class="toast-close" aria-label="Закрыть">×</button>`;
    t.querySelector('.toast-msg').textContent = m.replace(/^\s*[✅❌⚠️🔔]\s*/, '');
    box.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    let closed = false;
    const hide = () => { if (closed) return; closed = true; t.classList.remove('show'); setTimeout(() => t.remove(), 400); };
    t.querySelector('.toast-close').addEventListener('click', hide);
    setTimeout(hide, 6000);
}
// Все вызовы alert() по всему сайту теперь показывают красивый тост
window.alert = function (m) { toast(m); };

// --- Конфетти (вау-эффект при успешном заказе) ---
function confetti() {
    const colors = ['#ff7eb3', '#ff4dff', '#b300b3', '#4dff88', '#ffd24d', '#ffffff'];
    for (let i = 0; i < 90; i++) {
        const c = document.createElement('div');
        c.className = 'confetti-piece';
        c.style.left = Math.random() * 100 + 'vw';
        c.style.background = colors[Math.floor(Math.random() * colors.length)];
        c.style.animationDelay = (Math.random() * 0.35) + 's';
        c.style.animationDuration = (2 + Math.random() * 1.6) + 's';
        document.body.appendChild(c);
        setTimeout(() => c.remove(), 4200);
    }
}

const paymentAttemptKey = 'payment_return_order';
function leaveForPayment(url, orderId, token) {
    try {
        sessionStorage.setItem(paymentAttemptKey, JSON.stringify({
            orderId: Number(orderId), token: token || '', saved: Date.now(), back: true, page: location.pathname
        }));
    } catch {}
    window.location.href = url;
}

function returnPaymentToken(id) {
    try {
        const attempt = JSON.parse(sessionStorage.getItem(paymentAttemptKey) || 'null');
        if (attempt && Date.now() - attempt.saved < 86400000 && attempt.orderId === id) return attempt.token;
        if (attempt && Date.now() - attempt.saved >= 86400000) sessionStorage.removeItem(paymentAttemptKey);
    } catch {}
    return '';
}

let confirmationRequest = null;
let confirmationTimer = null;
function stopPaymentConfirmation() {
    confirmationRequest?.abort();
    confirmationRequest = null;
    clearTimeout(confirmationTimer);
    const url = new URL(location.href);
    if (url.searchParams.has('paid')) {
        url.searchParams.delete('paid');
        url.searchParams.delete('order_id');
        history.replaceState(history.state, '', url);
    }
}

function paymentStatusMessage(order) {
    if (order.status === 'Выполнен') return 'Ваш заказ выполнен. Спасибо за покупку!';
    if (order.status === 'Оплачен') {
        if (isValueOrder(order)) {
            return 'Покупку оформляем в официальном магазине внутри игры. ' + valueFirstTime + ' ' + valueRepeatTime + ' С учётом очереди закладывайте от 1 до 12 часов. Пока ждёте, можно играть. Когда менеджер войдёт, вас отключит от игры. Он напишет, когда можно вернуться.';
        }
        if (order.method === 'uid') return 'Ждём подтверждения пополнения. Когда оно придёт, статус изменится на «Выполнен». Повторно платить не нужно.';
        if (order.method === 'login' && order.manager_received === true) {
            return 'Менеджер напишет вам по указанному контакту, чтобы согласовать вход в игру.';
        }
        return 'Платёж подтверждён. Здесь появится обновление, когда заказ передадут дальше.';
    }
    if (order.status === 'Проверка оплаты') return 'Магазин проверяет платёж. Дождитесь обновления статуса.';
    if (order.status === 'Уточняем данные') return 'Оплата получена. Напишите в поддержку, чтобы уточнить данные для выполнения заказа.';
    return 'Если деньги списались, повторно оплачивать заказ не нужно. Статус можно уточнить в поддержке.';
}

function showPaymentConfirmation(orderId, token) {
    confirmationRequest?.abort();
    clearTimeout(confirmationTimer);
    const title = document.getElementById('payment-return-title');
    const description = document.getElementById('payment-return-text');
    const id = Number(orderId);
    const returnModal = document.getElementById('payment-return-modal');
    hidePreloader();
    delete returnModal.dataset.handoff;
    delete returnModal.dataset.supportOrder;
    returnModal.dataset.receipt = 'waiting';
    const reference = document.getElementById('payment-return-ref');
    reference.hidden = true;
    const resume = document.getElementById('payment-return-resume');
    resume.hidden = true;
    resume.onclick = () => openPayForOrder(id, token, resume);
    const cancelledReturn = new URLSearchParams(location.search).get('paid') === 'fail';
    const signedIn = !!getSessionToken();
    document.getElementById('payment-return-orders').style.display = signedIn ? '' : 'none';
    showModal('payment-return-modal');
    if (!Number.isSafeInteger(id) || id <= 0 || (!token && !signedIn)) {
        title.textContent = 'Вы вернулись из оплаты';
        description.textContent = 'Статус оплаты пока неизвестен. Если деньги списались, повторно оплачивать заказ не нужно.';
        return;
    }
    title.textContent = 'Проверяем оплату';
    description.textContent = 'Запрашиваем статус заказа #S' + id + '.';
    const controller = confirmationRequest = new AbortController();
    let confirmed = false;
    let delay = 4000;
    async function refresh() {
        try {
            const res = await fetch('/api/orders/status', {
                method: 'POST', cache: 'no-store', signal: controller.signal,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({order_id: id, pay_token: token || ''})
            });
            if (!res.ok) {
                if ([401, 403, 404].includes(res.status)) {
                    if (!controller.signal.aborted) {
                        returnModal.dataset.receipt = 'notice';
                        title.textContent = 'Статус заказа недоступен';
                        description.textContent = 'Откройте сайт в той вкладке, где начали оплату, или обратитесь в поддержку.';
                    }
                    return;
                }
                throw new Error('status unavailable');
            }
            const order = await res.json();
            if (controller.signal.aborted) return;
            if (order.order_id !== id || !order.status) throw new Error('invalid order status');
            returnModal.dataset.supportOrder = id;
            reference.textContent = 'Заказ #S' + id + (isValueOrder(order) ? ' ✦ Выгодный способ' : '');
            reference.hidden = false;
            const unpaid = ['Ожидает оплаты', 'Ошибка оплаты'].includes(order.status);
            resume.hidden = !(cancelledReturn && unpaid);
            if (!unpaid) {
                try { sessionStorage.removeItem('yae.pay.' + id); } catch {}
            }
            if (['Оплачен', 'Выполнен'].includes(order.status)) returnModal.dataset.receipt = 'success';
            else if (['Отменён', 'Отменен', 'Ошибка оплаты', 'Уточняем данные', 'Проверка оплаты'].includes(order.status)) returnModal.dataset.receipt = 'notice';
            else returnModal.dataset.receipt = 'waiting';
            returnModal.toggleAttribute('data-handoff', order.status === 'Оплачен' && order.method === 'login' && order.manager_received === true);
            title.textContent = orderStatusLabel(order);
            description.textContent = paymentStatusMessage(order);
            confirmed = true;
            if (order.status === 'Выполнен' || ['Отменён', 'Отменен'].includes(order.status) ||
                (order.status === 'Оплачен' && order.method === 'login' && order.manager_received === true)) return;
        } catch {
            if (controller.signal.aborted) return;
            if (!confirmed) {
                title.textContent = 'Проверяем оплату';
                description.textContent = 'Не удалось получить статус заказа #S' + id + '. Попробуем ещё раз автоматически.';
            }
        }
        confirmationTimer = setTimeout(refresh, delay);
        delay = Math.min(delay * 2, 20000);
    }
    refresh();
}

// --- Контент сайта (управляется через бота: заголовок, FAQ, значки, контакты) ---
function _escHtml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
async function applySiteContent() {
    let c;
    try { c = await (await fetch('/api/site_content')).json(); } catch (e) { return; }
    if (!c) return;
    // Заголовок главной (только на index)
    if (c.hero_title) { const h = document.getElementById('hero-title'); if (h) h.innerText = c.hero_title; }
    // Значки доверия (только на index)
    const badges = document.getElementById('trust-badges');
    if (badges && Array.isArray(c.badges)) {
        badges.innerHTML = c.badges.map(b => `<div class="badge">${_escHtml(b)}</div>`).join('');
    }
    // FAQ (только на index); пустой FAQ — прячем секцию, чтобы не висел голый заголовок
    const list = document.getElementById('faq-list');
    if (list) {
        const sec = list.closest('.faq-section');
        if (sec) sec.style.display = (Array.isArray(c.faq) && c.faq.length) ? '' : 'none';
    }
    if (list && Array.isArray(c.faq)) {
        list.innerHTML = c.faq.map((item, index) => `
            <div class="faq-item">
                <button type="button" class="faq-question" aria-expanded="false" aria-controls="faq-answer-${index}" onclick="toggleFaq(this)">
                    ${_escHtml(item.q)} <span class="faq-icon" aria-hidden="true"></span>
                </button>
                <div class="faq-answer-wrapper" id="faq-answer-${index}" aria-hidden="true"><div class="faq-answer">
                    <div class="faq-answer-inner">${_escHtml(item.a)}</div>
                </div></div>
            </div>`).join('');
    }
    // Предзаказы Genshin (галочка в корзине; включается в боте — /preorder)
    const preorderBox = document.getElementById('preorder-box');
    if (preorderBox) preorderBox.style.display = c.preorder_genshin ? 'flex' : 'none';
    // Контакты/ссылки (на всех страницах — в шапке/футере/модалках)
    if (c.tg_channel) document.querySelectorAll('.js-tg-channel').forEach(a => { a.href = c.tg_channel; });
    if (c.support_operator) document.querySelectorAll('.js-support-op').forEach(a => { a.href = c.support_operator; });
    // Яндекс.Метрика — включается когда в контенте сайта задан номер счётчика
    if (c.metrika_id && !document.getElementById('step-details') && !window.__ymLoaded) {
        window.__ymLoaded = true;
        const id = parseInt(c.metrika_id, 10);
        if (id) {
            (function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
            m[i].l=1*new Date();k=e.createElement(t),a=e.getElementsByTagName(t)[0],
            k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
            (window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
            ym(id, "init", { clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: false });
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    // Запоминаем реферальный код из ссылки ?ref=...
    const refParam = new URLSearchParams(location.search).get('ref');
    if (refParam) localStorage.setItem('ref_code', refParam.slice(0, 50));

    // Возврат с оплаты (success_url/fail_url платёжной системы: ?paid=success|fail)
    const params = new URLSearchParams(location.search);
    if (['success', 'fail'].includes(params.get('paid')) && document.getElementById('payment-return-modal')) {
        const id = Number(params.get('order_id'));
        showPaymentConfirmation(id, returnPaymentToken(id));
    }

    const savedUser = localStorage.getItem('tg_user') || localStorage.getItem('email_user');
    if (savedUser) showUserProfile(JSON.parse(savedUser));
    if (/^[1-9]\d{0,8}$/.test(params.get('epic')) && getSessionToken()) {
        openOrdersModal().then(() => document.getElementById('epic-order-' + params.get('epic'))?.scrollIntoView({block:'center'}));
    } else if (savedUser) showEpicReminder();
    initCheckoutReferral();
    enhancePasswordFields();
    initRememberContact();
    bindEnter('email-login-input', requestEmailCode);
    bindEnter('email-code-input', verifyEmailCode);
    initCookieBanner();
    initAnnounce();
    applySiteContent();
    applySettings();
});
// Пульс карточки товара розовым свечением при добавлении в корзину (премиум-микро)
document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.buy-btn') : null;
    if (!btn || btn.classList.contains('minus-btn')) return;
    var card = btn.closest('.product-card');
    if (!card) return;
    card.classList.remove('cart-pulse');
    void card.offsetWidth; // перезапуск анимации
    card.classList.add('cart-pulse');
    setTimeout(function () { card.classList.remove('cart-pulse'); }, 600);
});
