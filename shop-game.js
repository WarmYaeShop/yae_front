// Shared checkout for games with a sheet-driven set of fields.
const GAME_NAME = document.body.dataset.catalogGame;
const CATALOG_LIMITS = {
    "Arknights: Endfield": {
        "Месячный пропуск": 6,
        "БП Настроенный протокол": 1,
        "Универсальный Набор": 1,
        "Набор поддержки персонала": 1,
        "Набор \"Протокол Потока\"": 1
    },
    "Brawl Stars": {
        "Brawl Pass обычный": 1,
        "Brawl Pass Plus": 1
    },
    "Love and Deepspace": {
        "Companionship Pack": 1,
        "Aurum Pass": 6
    },
    "Silver Palace": {
        "Милость Луны": 6,
        "Маяк истины (БП)": 1,
        "Видение истины (БП+)": 1,
        "БП → БП+": 1,
        "Торжественное открытие": 1,
        "Шкатулка правды": 1,
        "Шкатулка загадки": 1,
        "980 камней · Ларец": 1,
        "780 камней · Намерения": 1,
        "600 камней · Предел": 1,
        "180 камней · Мастерство": 1,
        "120 камней · Исследование": 1
    },
    "Petit Planet": {
        "Абонемент Планетянина": 5,
        "Карта открытий": 1,
        "Карта чудесных открытий": 1,
        "Парная карта открытий": 1,
        "Парная карта чудесных открытий": 1,
        "240 астроник · 5 рожков −50%": 1,
        "300 астроник · 5 рожков −30%": 2,
        "180 астроник · Пузырьки": 1,
        "420 астроник · БП → БП+": 1,
        "420 астроник · БП → парный": 1,
        "720 астроник · БП+ → парный+": 1,
        "1220 астроник · БП → парный+": 1
    }
};
let currentMethod = document.body.hasAttribute('data-uid-only') ? 'uid' : 'login';
let currentContact = 'tg';
let serverPrices = {login: {}, uid: {}};
let cart = {};

document.querySelector('main').insertAdjacentHTML('beforeend', `
        <aside class="cart-right" id="cart-box" tabindex="-1" aria-label="Ваш заказ">
            <div id="step-cart" class="checkout-step active">
                <div class="cart-header" id="cart-header">Ваш заказ <span id="cart-count"></span>
                    <button id="cart-browse" type="button">К товарам ↑</button>
                </div>
                <div class="cart-items" id="cart-items-container"></div>
                <div class="cart-summary">
                    <div class="total-row"><span>Итого</span><span class="total-amount" id="cart-total-price" aria-live="polite">0 ₽</span></div>
                </div>
                <button class="checkout-btn" id="btn-continue" onclick="nextStep()" disabled>Продолжить</button>
            </div>

            <div id="step-details" class="checkout-step ym-hide-content ym-disable-keys">
                <div class="order-heading">
                    <button class="back-step-btn" type="button" onclick="prevStep(); showCartTop()">← Корзина</button>
                    <strong>Данные заказа</strong>
                </div>

                <div class="section-label">Связь</div>
                <div class="input-group">
                    <div class="contact-switch" id="contact-switcher">
                        <div class="contact-switch-slider"></div>
                        <button class="contact-btn active" id="btn-contact-tg" onclick="switchContact('tg')"><svg class="ic ic-in" aria-hidden="true"><use href="#ic-plane"></use></svg>Telegram</button>
                        <button class="contact-btn" id="btn-contact-vk" onclick="switchContact('vk')"><svg class="ic ic-in" aria-hidden="true"><use href="#ic-globe"></use></svg>ВКонтакте</button>
                    </div>
                    <div class="input-field">
                        <label for="contact-input">Куда написать по заказу</label>
                        <input type="text" id="contact-input" class="ym-disable-keys ym-hide-content" required autocapitalize="none" spellcheck="false" placeholder="Ваш @username">
                    </div>
                </div>

                <div class="section-label">Игровые данные</div>
                <div class="input-group form-container active" id="form-login">
                    <div class="input-row" data-checkout-fields style="margin-bottom:15px"></div>
                    <div>
                        <label class="urgent-label" style="display: flex; align-items: center; gap: 12px; cursor: pointer; background: rgba(30, 25, 38, 0.6); padding: 12px 15px; border-radius: 12px; border: 1px solid #3a2b4d; transition: border-color 0.2s;">
                            <div style="position: relative; width: 22px; height: 22px; flex-shrink: 0;">
                                <input type="checkbox" id="urgent-checkbox" style="opacity: 0; position: absolute; width: 100%; height: 100%; cursor: pointer; z-index: 2; margin: 0;" onchange="const c=document.getElementById('custom-check'),i=document.getElementById('custom-check-icon');c.style.background=this.checked?'#ff7eb3':'transparent';i.style.opacity=this.checked?'1':'0';i.style.transform=this.checked?'scale(1)':'scale(0.4)';">
                                <div id="custom-check" style="width: 22px; height: 22px; border: 2px solid #ff7eb3; border-radius: 6px; background: transparent; transition: background 0.12s; display: flex; align-items: center; justify-content: center; box-sizing: border-box;">
                                    <svg id="custom-check-icon" style="opacity: 0; transform: scale(0.4); transition: opacity 0.12s, transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1);" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                                </div>
                            </div>
                            <div>
                                <div style="color: #fff; font-weight: bold; font-size: 14px; display: flex; align-items: center;">
                                    <svg class="ic ic-in" aria-hidden="true"><use href="#ic-flame"></use></svg>Срочный заказ
                                    <span onclick="event.preventDefault(); event.stopPropagation(); toast('🔥 Срочный заказ: выдаём вне очереди, вперёд остальных. Пожалуйста, не злоупотребляйте — включайте, только если правда нужно быстро 🙏', 'info');" style="color: #fff; font-weight: bold; font-size: 13px; margin-left: 6px; cursor: pointer; background: rgba(255,126,179,0.3); border-radius: 50%; width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center;">?</span>
                                </div>
                            </div>
                        </label>
                    </div>

                </div>

                <div class="input-group form-container" id="form-uid">
                    <div class="input-row" data-checkout-fields>
                        <div class="input-field">
                            <label for="uid-input">Ваш UID</label>
                            <input type="text" id="uid-input" maxlength="64" inputmode="numeric" autocomplete="off" placeholder="Ваш UID">
                            <div id="uid-result" style="font-size: 11px; margin-top: 4px; font-weight: bold; display: none;"></div>
                        </div>

                    </div>
                </div>

                <div class="total-row" style="border: none; padding-top: 5px;">
                    <span style="font-size: 16px;">Сумма:</span>
                    <span class="total-amount" id="checkout-total-price" style="font-size: 20px;">0 ₽</span>
                </div>
                <div id="ref-checkout-box" class="ref-checkout-box" style="display:none;">
                    <div id="ref-discount-note" style="display:none;"><svg class="ic ic-in" aria-hidden="true"><use href="#ic-gift"></use></svg>−3% по приглашению друга применится к заказу</div>
                    <div id="tier-discount-note" style="display:none;"></div>
                    <label id="ref-balance-row" style="display:none;">
                        <input type="checkbox" id="use-balance-check">
                        <span>Списать бонусный баланс (<b id="ref-balance-amt">0</b> ₽)</span>
                    </label>
                </div>
                <label style="display:flex; align-items:flex-start; gap:8px; margin:12px 0; cursor:pointer; font-size:12px; color:#a097b0; line-height:1.4;">
                    <input type="checkbox" id="consent-input" style="margin-top:2px; flex-shrink:0; accent-color:#ff7eb3;">
                    <span>Я согласен с <a href="/privacy" target="_blank" style="color:#ff7eb3;">обработкой персональных данных</a></span>
                </label>
                <button class="checkout-btn" onclick="checkout()">Выбрать способ оплаты</button>
            </div>
        </aside>
    <button type="button" id="cart-float-btn" aria-controls="cart-box" hidden>
        <svg class="ic" aria-hidden="true"><use href="#ic-bag"></use></svg>
        <span>К корзине</span><span class="cfb-count"></span>
        <span class="cfb-sum"></span><span aria-hidden="true">→</span>
    </button>`);
const uidField = document.getElementById('uid-input');
if (currentMethod === 'login') uidField.dataset.skipRemember = 'true';
document.querySelector('main').after(document.getElementById('cart-float-btn'));

function switchContact(method) {
    currentContact = method;
    const switcher = document.getElementById('contact-switcher');
    const input = document.getElementById('contact-input');
    if (method === 'vk') { switcher.classList.add('vk-active'); input.placeholder = "Ссылка на страницу VK"; }
    else { switcher.classList.remove('vk-active'); input.placeholder = "Ваш @username"; }
    document.getElementById('btn-contact-tg').classList.toggle('active', method === 'tg');
    document.getElementById('btn-contact-vk').classList.toggle('active', method === 'vk');
}


// One local vector sprite for the UID categories, no per-product network requests.
if (document.body.dataset.token) {
    document.body.insertAdjacentHTML('beforeend', `
        <svg width="0" height="0" aria-hidden="true" style="position:absolute;overflow:hidden">
        <defs>
            <linearGradient id="u-edge" x2="0.4" y2="1">
                <stop stop-color="#fff"/><stop offset=".38" stop-color="var(--game-accent)"/>
                <stop offset=".76" stop-color="var(--game-shade)"/><stop offset="1" stop-color="#513567"/>
            </linearGradient>
            <linearGradient id="u-metal" x2=".28" y2="1">
                <stop stop-color="#fff9db"/><stop offset=".45" stop-color="#ffd18c"/>
                <stop offset=".85" stop-color="#a76444"/><stop offset="1" stop-color="#fff0b7"/>
            </linearGradient>
            <radialGradient id="u-glass" cx=".28" cy=".22" r=".84">
                <stop stop-color="#fff"/><stop offset=".45" stop-color="var(--game-accent)"/>
                <stop offset=".82" stop-color="var(--game-shade)"/><stop offset="1" stop-color="#532f6c"/>
            </radialGradient>
            <path id="u-flare" d="M0-12Q1-1 9 0Q1 1 0 12Q-1 1-9 0Q-1-1 0-12Z" fill="#fffdf3"/>
            <g id="u-gem">
                <path d="M15 42L33 21H67L85 42L50 81Z" stroke="#fff9ff" stroke-width="1.5" fill="url(#u-edge)"/>
                <path d="M15 42L50 81L33 43L50 21H33Z" fill="var(--game-accent)" opacity=".8"/>
                <path d="M50 81L67 43L85 42Z" fill="#371552" opacity=".52"/>
                <path d="M15 42L33 43L50 21L67 43L85 42M33 21L33 43L50 81L67 43V21M33 43H67" fill="none" stroke="#fff" opacity=".66"/>
                <path d="M33 43H67L50 81Z" fill="#fff" opacity=".37"/>
            </g>
            <g id="u-coin">
                <circle cx="50" cy="52" r="32" fill="#863f43"/>
                <circle cx="50" cy="48" r="32" fill="url(#u-metal)" stroke="#fff0c1"/>
                <circle cx="50" cy="48" r="25" fill="url(#u-glass)" stroke="#905641"/>
                <path d="M50 27L58 42L70 48L58 54L50 69L42 54L30 48L42 42Z" fill="url(#u-metal)" stroke="#fffbd3"/>
                <path d="M50 39L55 48L50 57L45 48Z" fill="var(--game-shade)"/>
            </g>
            <g id="u-token">
                <path d="M50 13L82 31V68L50 86L18 68V31Z" fill="url(#u-edge)" stroke="#fff" stroke-width="1.2"/>
                <path d="M50 21L74 35V63L50 77L26 63V35Z" fill="#241137" fill-opacity=".52" stroke="var(--game-accent)"/>
                <path d="M34 59L51 31L56 40L45 59ZM50 59L59 44L68 59Z" fill="url(#u-metal)"/>
            </g>
            <g id="u-seal">
                <path d="M25 29L52 7L76 30L86 55L63 81L34 82L13 54Z" fill="url(#u-glass)" stroke="#fff1d3"/>
                <circle cx="50" cy="49" r="25" fill="var(--game-shade)" stroke="url(#u-metal)" stroke-width="3"/>
                <path d="M37 39H63L50 65Z" fill="none" stroke="#fff3d4" stroke-width="4"/>
            </g>
            <g id="u-pearl">
                <circle cx="50" cy="48" r="28" fill="url(#u-glass)" stroke="#fff"/>
                <ellipse cx="50" cy="48" rx="43" ry="12" transform="rotate(-26 50 48)" fill="none" stroke="url(#u-metal)" stroke-width="3"/>
                <use href="#u-flare" transform="translate(36 34) scale(.8)"/>
            </g>
            <path id="u-star" d="M50 12L60 35L85 39L67 56L72 81L50 69L28 81L33 56L15 39L40 35Z" fill="url(#u-edge)" stroke="#ffedc8" stroke-width="2"/>
            <g id="u-moon">
                <path d="M63 16A34 34 0 1 0 84 54A26 26 0 1 1 63 16Z" fill="url(#u-glass)" stroke="#ffe0cc" stroke-width="2"/>
                <use href="#u-star" transform="translate(40 14) scale(.45)"/>
            </g>
            <g id="u-pass" transform="rotate(-14 50 50)">
                <rect x="17" y="30" width="70" height="46" rx="7" fill="#715470" stroke="#ffdaa3" transform="rotate(19 50 50)"/>
                <rect x="13" y="24" width="74" height="47" rx="6" fill="url(#u-edge)" stroke="#fff2d6" stroke-width="2"/>
                <path d="M71 25V71" stroke="#432660" stroke-width="1.6" stroke-dasharray="3"/>
                <use href="#u-star" transform="translate(18 24) scale(.48)"/>
            </g>
            <g id="u-box">
                <path d="M22 40H78V78H22Z" fill="url(#u-edge)" stroke="#fff2dc"/>
                <rect x="17" y="32" width="66" height="14" rx="3" fill="var(--game-accent)" stroke="#fff"/>
                <path d="M50 33C30 7 19 29 50 33C81 29 70 7 50 33V78" fill="none" stroke="url(#u-metal)" stroke-width="6"/>
            </g>
        </defs></svg>`);
}

function uidArt(name) {
    let shape = document.body.dataset.token;
    if (/пропуск|карта|газета|справочник|pass/i.test(name)) shape = 'pass';
    else if (/сундук|кейс|роста|выбор новичка/i.test(name)) shape = 'box';
    else if (GAME_NAME === 'Light and Night' && /[а-я]/i.test(name)) shape = 'box';
    else if (GAME_NAME === 'ZEPETO' && /монет/i.test(name)) shape = 'coin';
    const multiple = !['pass','box'].includes(shape);
    const price = serverPrices.uid[name];
    const stack = multiple && price >= 750;
    const pile = multiple && price >= 2600;
    const token = transform => '<use href="#u-' + shape + '" transform="' + transform + '"/>';
    return '<svg class="uid-art" viewBox="0 0 100 100" aria-hidden="true">' +
        (stack ? token('translate(39 2) scale(.68) rotate(19 50 50)') : '') +
        (pile ? token('translate(-11 2) scale(.68) rotate(-23 50 50)') : '') +
        token(stack ? (pile ? 'translate(12 28) scale(.76)' : 'translate(-4 16) scale(.82)') : 'rotate(-8 50 50)') +
        '<use href="#u-flare" transform="translate(27 22) scale(.82)"/>' +
        '<use href="#u-flare" transform="translate(83 69) scale(.59)"/></svg>';
}

function getIcon(name) {
    if (document.body.dataset.token) return uidArt(name);
    const file = GAME_PRODUCT_ART[GAME_NAME]?.[name];
    if (!file || !/^[a-z0-9-]+\.webp$/.test(file)) return '🎁';
    return '<img src="/static/images/catalog/' + file + '" alt="" loading="lazy" width="100" height="100">';
}

function productTitle(name) {
    const parts = productDisplayName(name).split(' · ');
    const title = _escHtml(parts[0]);
    return parts.length < 2 ? title : title + '<small class="bundle-purpose">' + _escHtml(parts.slice(1).join(' ')) + '</small>';
}

function itemLabel(name) {
    return '<span class="cart-thumb" aria-hidden="true">' + getIcon(name) + '</span><span>' + productTitle(name) + '</span>';
}

function renderProducts() {
    renderGroupedProducts('products-grid', serverPrices, currentMethod, GAME_NAME, getIcon, productTitle);
}

async function checkout() {
    if (checkoutBusy) return;
    if (Object.keys(cart).length === 0) { alert("Ваша корзина пуста! Добавьте хотя бы один товар."); return; }
    if (!document.getElementById('consent-input') || !document.getElementById('consent-input').checked) { alert("Пожалуйста, подтвердите согласие на обработку персональных данных."); return; }
    const contactInput = (document.getElementById('contact-input').value || '').trim();
    if (!contactInput) { alert("Пожалуйста, укажите ваш Telegram или VK для связи!"); document.getElementById('contact-input').focus(); return; }

    const fields = readCheckoutFields(currentMethod);
    if (!fields) return;
    const isUrgent = currentMethod === 'login' && document.getElementById('urgent-checkbox').checked;

    const tgUser = JSON.parse(localStorage.getItem('tg_user') || '{}');
    const tgId = tgUser.id || 0;
    const emailUser = JSON.parse(localStorage.getItem('email_user') || '{}');
    const accountId = emailUser.id || '';
    const myCode = tgId ? ('t' + tgId) : (accountId ? ('e' + accountId) : '');
    const useBalance = true; // скидка применяется автоматически
    const gameName = GAME_NAME;

    const totalSum = Number(document.getElementById('checkout-total-price').dataset.val);

    const payload = {
        total_price: totalSum,
        contact: contactInput,
        items: cart,
        method: currentMethod,
        ...fields,
        tg_id: tgId,
        account_id: accountId,
        my_code: myCode,
        ref_code: localStorage.getItem('ref_code') || '',
        use_balance: useBalance,
        game_name: gameName,
        is_urgent: isUrgent,

        promo_code: localStorage.getItem('promo_code_applied') || '',
        choose_method: true   // сервер пришлёт способы оплаты вместо готовой ссылки
    };

    await submitCheckout(payload);
}
