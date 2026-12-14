// Shared by the four game pages. Prices are authoritative for both methods.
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
    return previous?.method === 'uid' ? 'uid' : 'login';
}

function saveMethodCart() {
    if (!catalogReady) return;
    methodDrafts[currentMethod] = cart;
    saveCartState(GAME_NAME + ':' + currentMethod, currentMethod, cart);
    // Keep the active method, even when its own cart is empty.
    try {
        localStorage.setItem('saved_cart_' + GAME_NAME, JSON.stringify({
            method: currentMethod, cart, ts: Date.now()
        }));
    } catch {}
}

function availableItems(items) {
    const prices = serverPrices[currentMethod] || {};
    return Object.fromEntries(Object.entries(items || {}).filter(([name, qty]) =>
        Object.hasOwn(prices, name) && Number(prices[name]) > 0 &&
        Number.isSafeInteger(qty) && qty > 0
    ));
}

function switchMethod(method) {
    if (method === currentMethod || checkoutBusy || !Object.hasOwn(methodDrafts, method)) return;
    prevStep();
    showMethod(method);
}

function showMethod(method) {
    currentMethod = method;
    document.getElementById('method-switcher').classList.toggle('uid-active', method === 'uid');
    for (const name of ['login', 'uid']) {
        document.getElementById('btn-' + name).classList.toggle('active', method === name);
        document.getElementById('form-' + name).classList.toggle('active', method === name);
    }
    if (catalogReady) {
        cart = availableItems(methodDrafts[method]);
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
    const grid = document.getElementById('products-grid');
    grid.textContent = 'Загружаем товары…';
    try {
        const prices = await requestPrices();
        if (!prices[GAME_NAME]) throw new Error('Missing game prices');
        serverPrices = prices[GAME_NAME];
    } catch (error) {
        console.warn(error);
        grid.innerHTML = '<div>Не удалось загрузить цены. <button type="button">Повторить</button></div>';
        grid.querySelector('button').addEventListener('click', fetchPrices, {once: true});
        hidePreloader();
        return;
    }
    const reorder = consumeReorder(GAME_NAME);
    if (reorder?.items) {
        if (Object.hasOwn(methodDrafts, reorder.method)) currentMethod = reorder.method;
        methodDrafts[currentMethod] = reorder.items;
    }
    const uidAvailable = Object.values(serverPrices.uid || {}).some(price => Number(price) > 0);
    const uidLabel = document.getElementById('uid-availability');
    if (uidLabel) uidLabel.textContent = uidAvailable ? '(мгновенно)' : '(пока недоступно)';
    catalogReady = true;
    showMethod(currentMethod);
    hidePreloader();
    if (reorder?.items && Object.keys(cart).length) {
        toast('Товары из прошлого заказа добавлены в корзину 🛒', 'success');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    showMethod(readSavedMethod());
    fetchPrices();
    loadCatalogDetails();
});
