/* global Telegram */
// @ts-nocheck
(function () {
  'use strict';

  // Вспомогалки
  function $(id) { return document.getElementById(id); }
  function show(el) { if (el) el.style.display = 'block'; }
  function hide(el) { if (el) el.style.display = 'none'; }
  function setHTML(el, html) { if (el) el.innerHTML = html; }

  var errorBox = $('errorBox');
  var appBox = $('app');
  var openFromBot = $('openFromBot');
  var uName = $('uName');
  var uId = $('uId');
  var spinBtn = $('spinBtn');
  var priceSpan = $('price');
  var openBotBtn = $('openBotBtn');

  // логгер для отладки (не мешает линтерам)
  function log() {
    try { console.log.apply(console, ['[WebApp]'].concat([].slice.call(arguments))); } catch (e) {}
  }

  // Проверка наличия SDK
  var tg = (window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;
  if (!tg) {
    setHTML(errorBox, '❌ Не удалось получить <b>user.id</b> из Telegram.<br>Похоже, страница открыта не в мини‑приложении.');
    show(errorBox);
    show(openFromBot);
    return;
  }

  try { tg.ready(); } catch (e) { log('ready() error', e); }

  var init = tg.initDataUnsafe || {};
  var user = init.user || null;
  log('initDataUnsafe:', init);

  if (!user || !user.id) {
    setHTML(errorBox, '❌ Не удалось получить <b>user.id</b> из Telegram.<br>Открой через кнопку бота «Открыть мини‑игру».');
    show(errorBox);
    show(openFromBot);
    return;
  }

  // Данные пользователя
  uName.textContent = user.first_name || user.username || 'Игрок';
  uId.textContent = String(user.id);
  priceSpan.textContent = '0'; // пока цена заглушка
  show(appBox);

  // Кнопки
  if (openBotBtn) {
    openBotBtn.addEventListener('click', function () {
      // ЗАМЕНИ username на своего бота:
      window.location.href = 'https://t.me/CaseMasterBot?start=webapp';
    });
  }

  if (spinBtn) {
    spinBtn.addEventListener('click', function () {
      try { tg.HapticFeedback.impactOccurred('light'); } catch (e) {}
      alert('Здесь запустим анимацию и рулетку.');
    });
  }
})();