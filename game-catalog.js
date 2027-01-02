// Shared by the game pages. Prices are authoritative for both methods.
const methodDrafts = { login: {}, uid: {} };
let catalogReady = false;

function readSavedMethod() {
    const previous = loadCartState(GAME_NAME);
    for (const method of ['login', 'uid']) {
        const saved = loadCartState(GAME_NAME + ':' + method);
        methodDrafts[method] = saved?.cart || (previous?.method === method ? previous.cart : {});
    }
    // Copy a legacy cart before a switch can replace the active-method record.
    if (previous && Object.hasOwn(methodDrafts, previous.method)) {
        const key = 'saved_cart_' + GAME_NAME + ':' + previous.method;
        try {
            if (!localStorage.getItem(key) && Object.keys(previous.cart).length) {
                localStorage.setItem(key, JSON.stringify(previous));
            }
        } catch {}
    }
    if (uidOnlyGame()) return 'uid';
    if (GAME_NAME === 'Wuthering Waves') {
        const requested = new URLSearchParams(location.search).get('method');
        if (Object.hasOwn(methodDrafts, requested)) return requested;
    }
    return previous && Object.hasOwn(methodDrafts, previous.method) ? previous.method : currentMethod;
}

function saveMethodCart() {
    if (!catalogReady) return;
    if (window.genshinValue?.active) {
        window.genshinValue.save(cart);
        return;
    }
    methodDrafts[currentMethod] = cart;
    saveCartState(GAME_NAME + ':' + currentMethod, currentMethod, cart);
    // Keep the active method, even when its own cart is empty.
    try {
        localStorage.setItem('saved_cart_' + GAME_NAME, JSON.stringify({
            method: currentMethod, cart, ts: Date.now()
        }));
    } catch {}
}

// A pass upgrade requires a pass already owned before this order.
function passUpgradeConflict(name, items) {
    if (typeof CATALOG_UPGRADE === 'undefined' || currentMethod !== 'login') return false;
    const upgrade = CATALOG_UPGRADE;
    if (name === upgrade.name) return !!(items[upgrade.base] || items[upgrade.full]);
    return (name === upgrade.base || name === upgrade.full) && !!items[upgrade.name];
}

function quantityLimit(name) {
    if (typeof CATALOG_UPGRADE !== 'undefined' && name === CATALOG_UPGRADE.name) return 1;
    if (currentMethod === 'uid') {
        const limit = Number(PRODUCT_META[GAME_NAME]?.[name]?.limit);
        if (Number.isSafeInteger(limit) && limit > 0) return Math.min(limit, 999);
    }
    return typeof CATALOG_LIMITS !== 'undefined' ? Math.min(CATALOG_LIMITS[GAME_NAME]?.[name] || 999, 999) : Infinity;
}

function uidOnlyGame() {
    // Love and Deepspace also has older page shells in browser caches.
    return GAME_NAME === 'Love and Deepspace' || document.body.hasAttribute('data-uid-only');
}

function availableItems(items) {
    const prices = serverPrices[currentMethod] || {};
    const available = Object.fromEntries(Object.entries(items || {}).filter(([name, qty]) =>
        Object.hasOwn(prices, name) && Number(prices[name]) > 0 &&
        Number.isSafeInteger(qty) && qty > 0
    ).map(([name, qty]) => [name, Math.min(qty, quantityLimit(name))]));
    if (typeof CATALOG_UPGRADE !== 'undefined' && available[CATALOG_UPGRADE.name] &&
        passUpgradeConflict(CATALOG_UPGRADE.name, available)) {
        delete available[CATALOG_UPGRADE.name];
        toast('Убрали улучшение из корзины. Оно доступно, только если «Летопись» уже куплена.', 'info');
    }
    return available;
}

function switchMethod(method) {
    if (method === currentMethod || checkoutBusy || !Object.hasOwn(methodDrafts, method)) return;
    prevStep();
    showMethod(method);
}

function showMethod(method) {
    if (window.genshinValue?.active && method !== 'login') return;
    currentMethod = method;
    if (GAME_NAME === 'Wuthering Waves') {
        const url = new URL(location.href);
        if (url.searchParams.has('method') && url.searchParams.get('method') !== method) {
            url.searchParams.set('method', method);
            history.replaceState(history.state, '', url);
        }
    }
    const label = document.getElementById('cover-method');
    if (label) label.textContent = method === 'uid' ? 'По UID' : 'По входу';
    document.getElementById('method-switcher').classList.toggle('uid-active', method === 'uid');
    for (const name of ['login', 'uid']) {
        document.getElementById('btn-' + name).classList.toggle('active', method === name);
        document.getElementById('btn-' + name).setAttribute('aria-pressed', String(method === name));
        document.getElementById('form-' + name).classList.toggle('active', method === name);
    }
    if (catalogReady) {
        cart = availableItems(window.genshinValue?.active ? window.genshinValue.draft : methodDrafts[method]);
        renderCurrentCatalog();
        updateCartUI();
    }
}

function renderCurrentCatalog() {
    if (Object.values(serverPrices[currentMethod] || {}).some(price => Number(price) > 0)) {
        renderProducts();
        return;
    }
    const grid = document.getElementById('products-grid');
    grid.classList.remove('grouped');
    const hoyoverseUID = currentMethod === 'uid' &&
        ['Genshin Impact', 'Honkai: Star Rail', 'Zenless Zone Zero'].includes(GAME_NAME);
    grid.innerHTML = '<p class="cat-unavailable" role="status"></p>';
    grid.firstElementChild.textContent = hoyoverseUID
        ? 'Из-за правил HoYoverse пополнение по UID в нашем магазине временно недоступно. Мы работаем над тем, чтобы его вернуть.'
        : 'Сейчас для этого способа нет доступных товаров.';
    const other = currentMethod === 'uid' ? 'login' : 'uid';
    if (Object.values(serverPrices[other] || {}).some(price => Number(price) > 0)) {
        const button = document.createElement('button');
        button.className = 'method-return';
        button.textContent = other === 'login' ? 'Смотреть товары по входу' : 'Смотреть товары по UID';
        button.addEventListener('click', () => switchMethod(other));
        grid.appendChild(button);
    }
}

async function catalogJSON(path, timeoutMs = 8000) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch('/api/' + path, {signal: controller.signal});
        if (!response.ok) {
            const error = new Error(path + ' HTTP ' + response.status);
            error.status = response.status;
            throw error;
        }
        return await response.json();
    } finally {
        clearTimeout(timeout);
    }
}

function loadCatalogDetails() {
    // The prices response already contains the payable amounts. Discounts add visual labels.
    catalogJSON('discounts').then(discounts => {
        DISCOUNTS_DATA = discounts || {};
        if (!catalogReady || !Object.keys(DISCOUNTS_DATA).length) return;
        for (const card of document.querySelectorAll('#products-grid .product-card')) {
            const name = decodeURIComponent(card.querySelector('.buy-btn').dataset.name);
            if (window.genshinValue?.regularPrice(name)) continue;
            const percent = DISCOUNTS_DATA[name];
            if (!(percent > 0)) continue;

            const price = serverPrices[currentMethod][name];
            const priceLabel = card.querySelector('.product-price');
            const badge = card.querySelector('.discount-badge') || document.createElement('div');
            const oldPrice = priceLabel.querySelector('.old-price') || document.createElement('span');
            badge.className = 'discount-badge';
            badge.textContent = '-' + percent + '%';
            oldPrice.className = 'old-price';
            oldPrice.textContent = Math.round(price / (1 - percent / 100)) + ' ₽';
            card.prepend(badge);
            priceLabel.replaceChildren(oldPrice, price + ' ₽');
        }
    }).catch(console.warn);
    // productIcon() retains this object's reference in the current search/filter.
    const files = PRODUCT_IMAGES[GAME_NAME] = {};
    window.shopProductImagesReady = catalogJSON('product_images', 3000).then(images => {
        Object.assign(files, images[GAME_NAME]);
        // The shop removed the leading emoji from this product after its art was assigned.
        if (GAME_NAME === 'Genshin Impact' && files['💠 Все паки кристаллов']) {
            files['Все паки кристаллов'] ??= files['💠 Все паки кристаллов'];
        }
        if (typeof CATALOG_UPGRADE !== 'undefined' && files[CATALOG_UPGRADE.full]) {
            files[CATALOG_UPGRADE.name] ??= files[CATALOG_UPGRADE.full];
        }
        const iconFor = productIcon(GAME_NAME, getIcon);
        for (const card of document.querySelectorAll('#products-grid .product-card')) {
            const name = decodeURIComponent(card.querySelector('.buy-btn').dataset.name);
            if (files[name]) card.querySelector('.product-icon').innerHTML = iconFor(name);
        }
    }).catch(console.warn);
    catalogJSON('category_icons').then(icons => {
        CATEGORY_ICONS = icons;
        for (const tab of document.querySelectorAll('.cat-tab:not([data-cat="__all"])')) {
            tab.firstChild.textContent = catLabel(decodeURIComponent(tab.dataset.cat)) + ' ';
        }
    }).catch(console.warn);
    catalogJSON('product_meta').then(meta => {
        PRODUCT_META = meta;
        if (catalogReady && meta[GAME_NAME]) {
            // The provisional flat list has no category tabs or search field.
            const focus = document.activeElement.closest('#products-grid button');
            if (currentMethod === 'uid') cart = availableItems(cart);
            renderCurrentCatalog();
            updateCartUI();
            if (focus?.dataset.name) {
                const selector = focus.classList.contains('minus-btn') ? '.minus-btn' : '.buy-btn';
                document.querySelector(selector + '[data-name="' + CSS.escape(focus.dataset.name) + '"]')?.focus({preventScroll: true});
            }
        }
    }).catch(console.warn);
}

async function requestPrices() {
    try {
        return await catalogJSON('prices');
    } catch (error) {
        if (error.status && error.status < 500) throw error;
        return catalogJSON('prices');
    }
}

async function fetchPrices() {
    const offer = window.genshinValue?.load();
    const grid = document.getElementById('products-grid');
    grid.textContent = 'Загружаем товары…';
    try {
        const prices = await requestPrices();
        if (!prices[GAME_NAME]) throw new Error('Missing game prices');
        serverPrices = prices[GAME_NAME];
        if (uidOnlyGame()) serverPrices.login = {};
        else if (GAME_NAME !== 'Wuthering Waves') serverPrices.uid = {};
    } catch (error) {
        console.warn(error);
        grid.innerHTML = '<div>Не удалось загрузить цены. <button type="button">Повторить</button></div>';
        grid.querySelector('button').addEventListener('click', fetchPrices, {once: true});
        hidePreloader();
        return;
    }
    const request = consumeReorder(GAME_NAME, !!window.genshinValue);
    const valueRepeat = request?.offer === 'genshin_value';
    const reorder = valueRepeat ? null : request;
    if (reorder?.items) {
        if (Object.hasOwn(methodDrafts, reorder.method)) currentMethod = reorder.method;
        methodDrafts[currentMethod] = reorder.items;
    }
    const uidAvailable = Object.values(serverPrices.uid || {}).some(price => Number(price) > 0);
    if (document.body.dataset.catalogGame && GAME_NAME !== 'Wuthering Waves') {
        const loginAvailable = Object.values(serverPrices.login || {}).some(price => Number(price) > 0);
        document.getElementById('method-switcher').hidden = !(uidAvailable && loginAvailable);
        if (!loginAvailable && uidAvailable) currentMethod = 'uid';
        if (loginAvailable && !uidAvailable) currentMethod = 'login';
    }
    const uidLabel = document.getElementById('uid-availability');
    if (uidLabel) uidLabel.textContent = uidAvailable ? 'ID и сервер' : 'Пока недоступно';
    catalogReady = true;
    showMethod(currentMethod);
    hidePreloader();
    if (window.genshinValue) {
        // A slow quote must not replace a basket the customer has begun editing.
        const initial = JSON.stringify(cart);
        const quote = await offer;
        const untouched = initial === JSON.stringify(cart) &&
            !checkoutBusy && !document.getElementById('step-details').classList.contains('active');
        window.genshinValue.init(quote, request, untouched);
    }
    if (reorder?.items && Object.keys(cart).length) {
        toast('Товары из прошлого заказа добавлены в корзину 🛒', 'success');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    initCatalogCart();
    showMethod(readSavedMethod());
    fetchPrices();
    loadCatalogDetails();
});

function flyToCart(button) {
    // Корзина за экраном (телефон) — лепесток летит к плавающей кнопке корзины
    const header = document.getElementById('cart-header');
    const fab = document.getElementById('cart-float-btn');
    const vis = r => r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
    const hr = header ? header.getBoundingClientRect() : null;
    const fr = fab ? fab.getBoundingClientRect() : null;
    let destX, destY, bounceEl = null;
    if (vis(hr)) { destX = hr.left + hr.width / 2; destY = hr.top + hr.height / 2; bounceEl = header; }
    else if (vis(fr)) { destX = fr.left + fr.width / 2; destY = fr.top + fr.height / 2; bounceEl = fab; }
    else return;
    const b = button.getBoundingClientRect();
    const sx = b.left + b.width / 2, sy = b.top + b.height / 2;
    const p = document.createElement('div'); p.classList.add('flying-cart-petal'); document.body.appendChild(p);
    p.style.left = sx + 'px'; p.style.top = sy + 'px';
    requestAnimationFrame(() => { p.style.transform = `translate(${destX - sx}px, ${destY - sy}px) scale(0.3) rotate(720deg)`; p.style.opacity = '0.5'; });
    setTimeout(() => { p.remove(); if (bounceEl) { bounceEl.classList.add('catch-bounce'); setTimeout(() => bounceEl.classList.remove('catch-bounce'), 300); } }, 500);
}

function addToCart(event, productName) {
    if (passUpgradeConflict(productName, cart)) {
        toast('Выберите либо пропуск, либо улучшение уже купленной «Летописи».', 'info');
        return;
    }
    if (currentMethod === 'uid' && Object.values(cart).reduce((sum, qty) => sum + qty, 0) >= 999) {
        toast('В один заказ по UID можно добавить до 999 товаров.', 'info');
        return;
    }
    const limit = quantityLimit(productName);
    if ((cart[productName] || 0) >= limit) {
        toast('В один заказ можно добавить до ' + limit + ' шт.', 'info');
        return;
    }
    cart[productName] = (cart[productName] || 0) + 1;
    updateCartUI();
    if (event?.currentTarget && !document.body.classList.contains('low-end-mode') &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches) flyToCart(event.currentTarget);
}

function removeFromCart(name) {
    if (cart[name]) { cart[name]--; if (cart[name] <= 0) delete cart[name]; }
    updateCartUI();
    if (Object.keys(cart).length === 0) { prevStep(); }
}

// Общая корзина игр. Источник количества один и для выдачи поиска, и для заказа.
function syncCatalogButtons() {
    for (const plus of document.querySelectorAll('#products-grid .buy-btn')) {
        const name = decodeURIComponent(plus.dataset.name);
        const qty = cart[name] || 0;
        const card = plus.closest('.product-card');
        const minus = card.querySelector('.minus-btn');
        card.classList.toggle('in-cart', qty > 0);
        card.querySelector('.card-count').textContent = qty || '';
        plus.textContent = qty ? '+' : 'В корзину';
        const limit = quantityLimit(name);
        if (Number.isFinite(limit) || typeof CATALOG_UPGRADE !== 'undefined') {
            plus.setAttribute('aria-disabled', String(qty >= limit || passUpgradeConflict(name, cart)));
        }
        const label = productDisplayName(name);
        plus.setAttribute('aria-label', (qty ? 'Добавить ещё один' : 'В корзину') + ' · ' + label);
        minus.setAttribute('aria-label', 'Убрать один · ' + label);
        if (!qty && minus === document.activeElement) plus.focus({preventScroll:true});
    }
}

function updateCartUI() {
    saveMethodCart();
    syncCatalogButtons();
    const items = document.getElementById('cart-items-container');
    const focused = items.contains(document.activeElement) ? document.activeElement : null;
    const entries = Object.entries(cart);
    const rows = [];
    let sum = 0, count = 0;
    for (const [name, qty] of entries) {
        const price = Number(serverPrices[currentMethod][name]) || 0;
        count += qty;
        sum += price * qty;
        const row = document.createElement('div');
        row.className = 'cart-item';
        row.innerHTML = `<div class="cart-item-info">
            <div class="cart-item-name">${itemLabel(name)}</div>
            <div class="cart-item-price">${_rub(price * qty)}${qty > 1 ? ' <small>' + qty + ' × ' + _rub(price) + '</small>' : ''}</div>
        </div><div class="cart-item-controls">
            <button type="button" class="qty-btn" data-change="-1">−</button>
            <span class="qty-text">${qty}</span>
            <button type="button" class="qty-btn" data-change="1">+</button>
        </div>`;
        for (const btn of row.querySelectorAll('.qty-btn')) {
            btn.dataset.name = name;
            if (btn.dataset.change === '1' && qty >= quantityLimit(name)) btn.setAttribute('aria-disabled', 'true');
            const action = btn.dataset.change === '1' ? 'Добавить' : 'Убрать';
            btn.setAttribute('aria-label', action + ' один · ' + productDisplayName(name));
        }
        rows.push(row);
    }
    const empty = !entries.length;
    if (empty) {
        const message = document.createElement('div');
        message.className = 'cart-empty';
        message.innerHTML = icon('bag') + '<strong>Корзина пуста</strong><span>Выберите товары в каталоге</span>';
        rows.push(message);
    }
    items.replaceChildren(...rows);
    if (focused) {
        const next = [...items.querySelectorAll('.qty-btn')].find(btn =>
            btn.dataset.name === focused.dataset.name && btn.dataset.change === focused.dataset.change);
        (next || items.querySelector('.qty-btn') || document.getElementById('cart-box')).focus({preventScroll:true});
    }
    const total = document.getElementById('cart-total-price');
    total.textContent = _rub(sum);
    total.dataset.val = sum;
    setCheckoutTotal(sum);
    const tooMany = currentMethod === 'uid' && count > 999;
    const shortfall = window.genshinValue?.update(sum) || 0;
    document.getElementById('btn-continue').disabled = empty || tooMany || shortfall > 0;
    if (tooMany) toast('Уменьшите количество товаров до 999, чтобы продолжить.', 'info');
    document.getElementById('cart-count').textContent = count || '';
    const shortcut = document.getElementById('cart-float-btn');
    shortcut.hidden = empty;
    shortcut.querySelector('.cfb-count').textContent = count;
    shortcut.querySelector('.cfb-sum').textContent = _rub(sum);
}

function showCartTop() {
    const box = document.getElementById('cart-box');
    box.scrollTop = 0;
    if (matchMedia('(max-width: 950px)').matches) {
        box.scrollIntoView({block:'start', behavior:'instant'});
    }
}

function initCatalogCart() {
    const box = document.getElementById('cart-box');
    const shortcut = document.getElementById('cart-float-btn');
    const list = document.getElementById('cart-items-container');
    list.addEventListener('click', event => {
        const btn = event.target.closest('.qty-btn');
        if (!btn) return;
        if (btn.dataset.change === '1') addToCart(null, btn.dataset.name);
        else removeFromCart(btn.dataset.name);
    });
    shortcut.addEventListener('click', () => {
        showCartTop();
        box.focus({preventScroll:true});
    });
    document.getElementById('cart-browse').addEventListener('click', () => {
        document.getElementById('products-grid').scrollIntoView({block:'start', behavior:'instant'});
    });
    // Скрываем кнопку только там, где корзина действительно видна над плашкой cookie.
    const banner = document.getElementById('cookie-banner');
    let observer, lastHeight;
    function reserveSpace() {
        const height = banner?.classList.contains('show')
            ? banner.offsetHeight + (parseFloat(getComputedStyle(banner).bottom) || 0) + 8 : 0;
        if (height === lastHeight) return;
        lastHeight = height;
        document.documentElement.style.setProperty('--cookie-space', height + 'px');
        if ('IntersectionObserver' in window) {
            observer?.disconnect();
            observer = new IntersectionObserver(([entry]) => {
                shortcut.classList.toggle('at-cart', entry.isIntersecting);
            }, {rootMargin:'0px 0px -' + (64 + height) + 'px 0px'});
            observer.observe(box);
        }
    }
    if (banner) {
        new MutationObserver(reserveSpace).observe(banner, {attributes:true, attributeFilter:['class']});
        if ('ResizeObserver' in window) new ResizeObserver(reserveSpace).observe(banner);
        else window.addEventListener('resize', reserveSpace);
    }
    if (!('IntersectionObserver' in window)) {
        const checkPosition = () => {
            const rect = box.getBoundingClientRect();
            shortcut.classList.toggle('at-cart', rect.top < innerHeight - 64 - lastHeight && rect.bottom > 0);
        };
        window.addEventListener('scroll', checkPosition, {passive:true});
        window.addEventListener('resize', checkPosition);
    }
    reserveSpace();
}
