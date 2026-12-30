/* Копилка — логика накопления. Данные: LocalStorage, без сервера. */
(function () {
  'use strict';

  var STORAGE_KEY = 'kopilka-state-v1';
  var SOURCE_ICONS = ['💼', '💸', '🎁', '🏦', '📈', '💻', '🛍️', '🏠', '🚗', '🎓', '❤️', '⭐', '💰', '🧧', '📱', '🍔'];
  var SOURCE_COLORS = ['#0A84FF', '#30D158', '#FF9F0A', '#FF375F', '#BF5AF2', '#64D2FF', '#FFD60A', '#FF453A'];
  var ACCENTS = [
    { id: 'blue',   name: 'Синий',      c1: '#0A84FF', c2: '#64D2FF' },
    { id: 'purple', name: 'Фиолетовый', c1: '#BF5AF2', c2: '#FF375F' },
    { id: 'pink',   name: 'Розовый',    c1: '#FF375F', c2: '#FF9F0A' },
    { id: 'orange', name: 'Оранжевый',  c1: '#FF9F0A', c2: '#FFD60A' },
    { id: 'green',  name: 'Зелёный',    c1: '#30D158', c2: '#64D2FF' },
    { id: 'mint',   name: 'Мятный',     c1: '#2EC4A6', c2: '#0A84FF' },
    { id: 'red',    name: 'Красный',    c1: '#FF453A', c2: '#FF9F0A' },
    { id: 'indigo', name: 'Индиго',     c1: '#5E5CE6', c2: '#BF5AF2' }
  ];
  var CHECK_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.5 12.5 5 5 10-11"/></svg>';
  var TRASH_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6.5 7l1 12a2 2 0 0 0 2 1.8h5A2 2 0 0 0 17.5 19l1-12M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2"/></svg>';
  var RING_C = 263.9; /* 2 * π * 42 */

  function makeId() {
    return 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function defaultState() {
    return {
      goalName: '',
      goalAmount: null,
      sources: [
        { id: 's-work', name: 'Работа',        icon: '💼', color: '#0A84FF' },
        { id: 's-debt', name: 'Вернули долг',  icon: '💸', color: '#30D158' },
        { id: 's-gift', name: 'Подарили',      icon: '🎁', color: '#FF375F' }
      ],
      entries: [],
      settings: { theme: 'auto', accent: 'blue', installDismissed: false },
      lastPercent: 20,
      lastSourceId: null
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      var parsed = JSON.parse(raw);
      var base = defaultState();
      var state = Object.assign(base, parsed);
      state.settings = Object.assign(base.settings, parsed.settings || {});
      if (!Array.isArray(state.sources)) state.sources = [];
      if (!Array.isArray(state.entries)) state.entries = [];
      return state;
    } catch (e) {
      return defaultState();
    }
  }

  var state = loadState();

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* переполнение — молча */ }
  }

  /* ---------- Элементы ---------- */
  function $(id) { return document.getElementById(id); }
  var els = {
    balance: $('balanceAmount'), balanceCard: document.querySelector('.balance-card'),
    goalBlock: $('goalBlock'), noGoalBlock: $('noGoalBlock'),
    goalRingFg: $('goalRingFg'), goalPercent: $('goalPercent'),
    goalName: $('goalName'), goalProgressText: $('goalProgressText'), goalLeftText: $('goalLeftText'),
    statIncome: $('statIncome'), statSaved: $('statSaved'), statExpense: $('statExpense'),
    historyList: $('historyList'), emptyState: $('emptyState'), entryCount: $('entryCount'),
    incomeAmount: $('incomeAmount'), expenseAmount: $('expenseAmount'), expenseNote: $('expenseNote'),
    sourceChips: $('sourceChips'), sourceForm: $('sourceForm'), sourceName: $('sourceName'),
    iconPicker: $('iconPicker'), sourceColorPicker: $('sourceColorPicker'),
    percentGrid: $('percentGrid'),
    previewSaved: $('previewSaved'), previewLeft: $('previewLeft'), btnSaveIncome: $('btnSaveIncome'),
    previewExpenseAmount: $('previewExpenseAmount'), previewExpenseLeft: $('previewExpenseLeft'),
    expenseError: $('expenseError'), btnSaveExpense: $('btnSaveExpense'),
    accentGrid: $('accentGrid'), settingsGoalValue: $('settingsGoalValue'),
    goalNameInput: $('goalNameInput'), goalAmountInput: $('goalAmountInput'),
    goalError: $('goalError'), btnRemoveGoal: $('btnRemoveGoal'),
    deleteTitle: $('deleteTitle'), deleteText: $('deleteText'),
    toast: $('toast'), toastText: $('toastText'),
    installBanner: $('installBanner'), themeColorMeta: document.querySelector('meta[name="theme-color"]')
  };

  var backdrops = {
    income: $('incomeBackdrop'), expense: $('expenseBackdrop'),
    settings: $('settingsBackdrop'), goal: $('goalBackdrop'), delete: $('deleteBackdrop')
  };

  /* ---------- Форматирование ---------- */
  var moneyFmt = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
  var plainFmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
  function formatMoney(n) { return moneyFmt.format(n || 0); }
  function formatPlain(n) { return plainFmt.format(n || 0).replace(/ /g, ' '); }

  function parseAmount(input) {
    var digits = String(input.value || '').replace(/\D/g, '');
    return digits ? parseInt(digits, 10) : 0;
  }
  function setAmount(input, value) {
    input.value = value > 0 ? formatPlain(value) : '';
  }
  function bindMoneyInput(input, onChange) {
    input.addEventListener('input', function () {
      var digits = input.value.replace(/\D/g, '').slice(0, 9).replace(/^0+(?=\d)/, '');
      input.value = digits ? formatPlain(parseInt(digits, 10)) : '';
      if (onChange) onChange();
    });
  }

  /* ---------- Состояние выбора ---------- */
  var selectedPercent = state.lastPercent || 20;
  var selectedSourceId = state.lastSourceId;
  var tempSourceIcon = '💰';
  var tempSourceColor = SOURCE_COLORS[0];
  var displayedBalance = 0;
  var balanceRaf = null;
  var balanceAnimToken = 0;
  var justAddedId = null;
  var pendingDeleteId = null;

  function computeTotals() {
    var incomeTotal = 0, savedTotal = 0, expenseTotal = 0;
    state.entries.forEach(function (e) {
      if (e.type === 'income') { incomeTotal += e.amount; savedTotal += e.savedAmount; }
      else { expenseTotal += e.amount; }
    });
    return { incomeTotal: incomeTotal, savedTotal: savedTotal, expenseTotal: expenseTotal, balance: savedTotal - expenseTotal };
  }

  /* ---------- Тема и акцент ---------- */
  var mqDark = window.matchMedia('(prefers-color-scheme: dark)');
  function resolvedTheme() {
    if (state.settings.theme === 'dark') return 'dark';
    if (state.settings.theme === 'light') return 'light';
    return mqDark.matches ? 'dark' : 'light';
  }
  function applyTheme() {
    var r = resolvedTheme();
    document.documentElement.dataset.theme = r;
    document.documentElement.dataset.themeMode = state.settings.theme;
    if (els.themeColorMeta) els.themeColorMeta.setAttribute('content', r === 'dark' ? '#000000' : '#f2f2f7');
    document.querySelectorAll('.segmented-btn').forEach(function (b) {
      var on = b.dataset.themeVal === state.settings.theme;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function applyAccent() {
    document.documentElement.dataset.accent = state.settings.accent;
    els.accentGrid.querySelectorAll('.accent-swatch').forEach(function (b) {
      var on = b.dataset.accentId === state.settings.accent;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* ---------- Рендер ---------- */
  function animateBalance(to) {
    var from = displayedBalance;
    var token = ++balanceAnimToken;
    if (balanceRaf) cancelAnimationFrame(balanceRaf);
    if (from === to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      displayedBalance = to;
      els.balance.textContent = formatMoney(to);
      return;
    }
    var start = null, dur = 650;
    function step(ts) {
      if (token !== balanceAnimToken) return;
      if (!start) start = ts;
      var t = Math.min((ts - start) / dur, 1);
      var eased = 1 - Math.pow(1 - t, 3);
      var val = Math.round(from + (to - from) * eased);
      displayedBalance = val;
      els.balance.textContent = formatMoney(val);
      if (t < 1) balanceRaf = requestAnimationFrame(step);
    }
    balanceRaf = requestAnimationFrame(step);
    /* Страховка: если кадры приостановлены (вкладка в фоне), всё равно покажем итог */
    setTimeout(function () {
      if (token === balanceAnimToken) {
        displayedBalance = to;
        els.balance.textContent = formatMoney(to);
      }
    }, dur + 80);
  }

  function renderGoal(balance) {
    var hasGoal = typeof state.goalAmount === 'number' && state.goalAmount > 0;
    els.goalBlock.hidden = !hasGoal;
    els.noGoalBlock.hidden = hasGoal;
    if (hasGoal) {
      var pct = (balance / state.goalAmount) * 100;
      var capped = Math.min(Math.max(pct, 0), 100);
      els.goalRingFg.style.strokeDashoffset = String(RING_C * (1 - capped / 100));
      els.goalPercent.textContent = Math.round(pct) + '%';
      els.goalName.textContent = state.goalName || 'Моя цель';
      els.goalProgressText.textContent = 'из ' + formatMoney(state.goalAmount);
      els.goalLeftText.textContent = balance >= state.goalAmount
        ? 'Цель достигнута!'
        : 'Осталось ' + formatMoney(state.goalAmount - balance);
    }
    els.settingsGoalValue.textContent = hasGoal
      ? (state.goalName || 'Моя цель') + ' · ' + formatMoney(state.goalAmount)
      : 'Не указана';
  }

  function dayKey(d) {
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function dayLabel(d) {
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var that = new Date(d); that.setHours(0, 0, 0, 0);
    var diff = Math.round((today - that) / 86400000);
    if (diff === 0) return 'Сегодня';
    if (diff === 1) return 'Вчера';
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' });
  }

  function renderHistory() {
    var sorted = state.entries.slice().sort(function (a, b) { return b.ts - a.ts; });
    els.historyList.replaceChildren();
    els.emptyState.hidden = sorted.length > 0;
    els.entryCount.textContent = sorted.length ? sorted.length + (sorted.length === 1 ? ' запись' : ' записей') : '';

    var groups = [];
    var byKey = {};
    sorted.forEach(function (e) {
      var d = new Date(e.ts);
      var k = dayKey(d);
      if (!byKey[k]) { byKey[k] = { label: dayLabel(d), items: [] }; groups.push(byKey[k]); }
      byKey[k].items.push(e);
    });

    groups.forEach(function (g) {
      var wrap = document.createElement('div');
      wrap.className = 'day-group';
      var label = document.createElement('div');
      label.className = 'day-label';
      label.textContent = g.label;
      wrap.appendChild(label);

      var list = document.createElement('div');
      list.className = 'entry-list glass';

      g.items.forEach(function (e) {
        var row = document.createElement('article');
        row.className = 'entry';
        if (e.id === justAddedId) row.style.animationDelay = '0ms';

        var avatar = document.createElement('div');
        avatar.className = 'entry-avatar';
        var col = e.sourceColor || '#0A84FF';
        avatar.style.background = col + '24';
        avatar.style.border = '1px solid ' + col + '45';
        avatar.textContent = e.sourceIcon || '💰';
        avatar.setAttribute('aria-hidden', 'true');
        row.appendChild(avatar);

        var main = document.createElement('div');
        main.className = 'entry-main';
        var title = document.createElement('div');
        title.className = 'entry-title';
        title.textContent = e.type === 'income' ? (e.sourceName || 'Поступление') : (e.note || 'Расход');
        var sub = document.createElement('div');
        sub.className = 'entry-sub';
        var time = new Date(e.ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        sub.textContent = e.type === 'income'
          ? e.percent + '% · отложено ' + formatMoney(e.savedAmount) + ' · ' + time
          : 'Расход из копилки · ' + time;
        main.appendChild(title);
        main.appendChild(sub);
        row.appendChild(main);

        var amount = document.createElement('div');
        amount.className = 'entry-amount ' + e.type;
        amount.textContent = (e.type === 'income' ? '+' : '−') + formatMoney(e.amount);
        row.appendChild(amount);

        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'entry-delete';
        delBtn.innerHTML = TRASH_SVG;
        delBtn.setAttribute('aria-label', e.type === 'income' ? 'Удалить поступление' : 'Удалить расход');
        delBtn.title = e.type === 'income' ? 'Удалить поступление' : 'Удалить расход';
        (function (entry) {
          delBtn.addEventListener('click', function (ev) {
            ev.stopPropagation();
            openDeleteConfirm(entry);
          });
        })(e);
        row.appendChild(delBtn);

        list.appendChild(row);
      });
      wrap.appendChild(list);
      els.historyList.appendChild(wrap);
    });
    justAddedId = null;
  }

  function renderAll(animate) {
    var t = computeTotals();
    if (animate) animateBalance(t.balance);
    else { displayedBalance = t.balance; els.balance.textContent = formatMoney(t.balance); }
    renderGoal(t.balance);
    els.statIncome.textContent = formatMoney(t.incomeTotal);
    els.statSaved.textContent = formatMoney(t.savedTotal);
    els.statExpense.textContent = formatMoney(t.expenseTotal);
    renderHistory();
  }

  /* ---------- Источники ---------- */
  function findSource(id) {
    for (var i = 0; i < state.sources.length; i++) if (state.sources[i].id === id) return state.sources[i];
    return null;
  }
  function ensureSelectedSource() {
    if (!findSource(selectedSourceId)) {
      selectedSourceId = state.sources.length ? state.sources[0].id : null;
    }
  }
  function renderSources() {
    ensureSelectedSource();
    els.sourceChips.replaceChildren();
    if (!state.sources.length) {
      var hint = document.createElement('div');
      hint.className = 'no-sources-hint';
      hint.textContent = 'Источников пока нет — создайте первый ниже.';
      els.sourceChips.appendChild(hint);
      return;
    }
    state.sources.forEach(function (s) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'source-chip' + (s.id === selectedSourceId ? ' selected' : '');
      chip.setAttribute('aria-pressed', s.id === selectedSourceId ? 'true' : 'false');
      var icon = document.createElement('span');
      icon.className = 'chip-icon';
      icon.textContent = s.icon || '💰';
      icon.setAttribute('aria-hidden', 'true');
      var name = document.createElement('span');
      name.textContent = s.name;
      chip.appendChild(icon);
      chip.appendChild(name);
      chip.addEventListener('click', function () {
        selectedSourceId = s.id;
        renderSources();
        updateIncomePreview();
      });
      els.sourceChips.appendChild(chip);
    });
  }

  function renderIconPicker() {
    els.iconPicker.replaceChildren();
    SOURCE_ICONS.forEach(function (ic) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'icon-pick' + (ic === tempSourceIcon ? ' selected' : '');
      b.textContent = ic;
      b.setAttribute('aria-label', 'Иконка ' + ic);
      b.setAttribute('aria-pressed', ic === tempSourceIcon ? 'true' : 'false');
      b.addEventListener('click', function () {
        tempSourceIcon = ic;
        renderIconPicker();
      });
      els.iconPicker.appendChild(b);
    });
  }

  function renderSourceColors() {
    els.sourceColorPicker.replaceChildren();
    SOURCE_COLORS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch' + (c === tempSourceColor ? ' selected' : '');
      b.style.background = c;
      b.style.color = c;
      b.setAttribute('aria-label', 'Цвет ' + c);
      b.setAttribute('aria-pressed', c === tempSourceColor ? 'true' : 'false');
      b.addEventListener('click', function () {
        tempSourceColor = c;
        renderSourceColors();
      });
      els.sourceColorPicker.appendChild(b);
    });
  }

  /* ---------- Процент ---------- */
  function renderPercentGrid() {
    els.percentGrid.replaceChildren();
    for (var p = 10; p <= 100; p += 10) {
      (function (percent) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'percent-btn' + (percent === selectedPercent ? ' selected' : '');
        b.textContent = percent + '%';
        b.setAttribute('aria-pressed', percent === selectedPercent ? 'true' : 'false');
        b.addEventListener('click', function () {
          selectedPercent = percent;
          renderPercentGrid();
          updateIncomePreview();
        });
        els.percentGrid.appendChild(b);
      })(p);
    }
  }

  /* ---------- Предпросмотр ---------- */
  function updateIncomePreview() {
    ensureSelectedSource();
    var amount = parseAmount(els.incomeAmount);
    var saved = Math.round(amount * selectedPercent / 100);
    els.previewSaved.textContent = formatMoney(saved);
    els.previewLeft.textContent = formatMoney(amount - saved);
    els.btnSaveIncome.disabled = !(amount > 0 && selectedSourceId);
  }
  function updateExpensePreview() {
    var amount = parseAmount(els.expenseAmount);
    var balance = computeTotals().balance;
    var tooMuch = amount > balance;
    els.previewExpenseAmount.textContent = formatMoney(amount);
    els.previewExpenseLeft.textContent = formatMoney(Math.max(balance - amount, 0));
    els.expenseError.hidden = !tooMuch;
    els.btnSaveExpense.disabled = !(amount > 0 && !tooMuch);
  }

  /* ---------- Акценты настроек ---------- */
  function renderAccents() {
    els.accentGrid.replaceChildren();
    ACCENTS.forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'accent-swatch';
      b.dataset.accentId = a.id;
      b.style.background = 'linear-gradient(135deg, ' + a.c1 + ', ' + a.c2 + ')';
      b.title = a.name;
      b.setAttribute('aria-label', 'Акцентный цвет: ' + a.name);
      b.innerHTML = '<span class="sw-check">' + CHECK_SVG + '</span>';
      b.addEventListener('click', function () {
        state.settings.accent = a.id;
        saveState();
        applyAccent();
      });
      els.accentGrid.appendChild(b);
    });
  }

  /* ---------- Шторки ---------- */
  var lastFocused = null;
  function openSheet(backdrop, focusEl) {
    lastFocused = document.activeElement;
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.classList.add('sheet-open');
    if (focusEl) setTimeout(function () { focusEl.focus({ preventScroll: true }); }, 380);
  }
  function closeSheet(backdrop) {
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
    if (backdrop === backdrops.delete) pendingDeleteId = null;
    if (!document.querySelector('.sheet-backdrop.open')) document.body.classList.remove('sheet-open');
    if (lastFocused && typeof lastFocused.focus === 'function') {
      try { lastFocused.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  function closeOpenSheets() {
    document.querySelectorAll('.sheet-backdrop.open').forEach(closeSheet);
  }
  Object.keys(backdrops).forEach(function (key) {
    var bd = backdrops[key];
    bd.addEventListener('click', function (ev) { if (ev.target === bd) closeSheet(bd); });
  });
  document.querySelectorAll('[data-close]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var bd = btn.closest('.sheet-backdrop');
      if (bd) closeSheet(bd);
    });
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') closeOpenSheets();
  });

  /* ---------- Тост ---------- */
  var toastTimer = null;
  function showToast(msg) {
    els.toastText.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.classList.remove('show'); }, 2600);
  }
  function pulseCard() {
    els.balanceCard.classList.remove('pulse');
    void els.balanceCard.offsetWidth;
    els.balanceCard.classList.add('pulse');
  }
  function buzz() {
    try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) {}
  }

  /* ---------- Открытие шторок ---------- */
  function openIncome() {
    els.incomeAmount.value = '';
    els.sourceForm.hidden = true;
    $('btnToggleSourceForm').textContent = '+ Новый источник';
    ensureSelectedSource();
    renderSources();
    renderPercentGrid();
    updateIncomePreview();
    openSheet(backdrops.income, els.incomeAmount);
  }
  function openExpense() {
    els.expenseAmount.value = '';
    els.expenseNote.value = '';
    updateExpensePreview();
    openSheet(backdrops.expense, els.expenseAmount);
  }
  function openSettings() {
    applyTheme();
    applyAccent();
    openSheet(backdrops.settings, null);
  }
  function openGoal() {
    els.goalNameInput.value = state.goalName || '';
    setAmount(els.goalAmountInput, typeof state.goalAmount === 'number' ? state.goalAmount : 0);
    els.goalError.hidden = true;
    var hasGoal = typeof state.goalAmount === 'number' && state.goalAmount > 0;
    els.btnRemoveGoal.hidden = !hasGoal;
    openSheet(backdrops.goal, hasGoal ? els.goalNameInput : els.goalAmountInput);
  }
  function openDeleteConfirm(entry) {
    pendingDeleteId = entry.id;
    if (entry.type === 'income') {
      els.deleteTitle.textContent = 'Удалить поступление?';
      els.deleteText.textContent = '«' + (entry.sourceName || 'Поступление') + '» · ' + formatMoney(entry.amount) +
        '. Из накоплений будет убрано ' + formatMoney(entry.savedAmount) + ' (' + entry.percent + '%). Действие нельзя отменить.';
    } else {
      els.deleteTitle.textContent = 'Удалить расход?';
      els.deleteText.textContent = '«' + (entry.note || 'Расход') + '» · ' + formatMoney(entry.amount) +
        '. Сумма вернётся в копилку. Действие нельзя отменить.';
    }
    openSheet(backdrops.delete, $('btnCancelDelete'));
  }

  /* ---------- Действия ---------- */
  $('btnIncome').addEventListener('click', openIncome);
  $('btnEmptyIncome').addEventListener('click', openIncome);
  $('btnExpense').addEventListener('click', openExpense);
  $('btnSettings').addEventListener('click', openSettings);
  $('setGoalBtn').addEventListener('click', openGoal);
  $('editGoalBtn').addEventListener('click', openGoal);
  $('btnOpenGoalFromSettings').addEventListener('click', function () {
    closeSheet(backdrops.settings);
    setTimeout(openGoal, 200);
  });

  bindMoneyInput(els.incomeAmount, updateIncomePreview);
  bindMoneyInput(els.expenseAmount, updateExpensePreview);
  bindMoneyInput(els.goalAmountInput, function () { els.goalError.hidden = true; });

  document.querySelectorAll('[data-add-to]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var input = $(btn.dataset.addTo);
      if (!input) return;
      var next = parseAmount(input) + parseInt(btn.dataset.add, 10);
      setAmount(input, next);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus({ preventScroll: true });
    });
  });

  /* Новый источник */
  $('btnToggleSourceForm').addEventListener('click', function () {
    var opening = els.sourceForm.hidden;
    els.sourceForm.hidden = !opening;
    this.textContent = opening ? 'Скрыть форму' : '+ Новый источник';
    if (opening) {
      renderIconPicker();
      renderSourceColors();
      setTimeout(function () { els.sourceName.focus({ preventScroll: true }); }, 60);
    }
  });
  $('btnCancelSource').addEventListener('click', function () {
    els.sourceForm.hidden = true;
    $('btnToggleSourceForm').textContent = '+ Новый источник';
    els.sourceName.value = '';
  });
  $('btnSaveSource').addEventListener('click', function () {
    var name = els.sourceName.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      els.sourceName.focus({ preventScroll: true });
      showToast('Укажите название источника');
      return;
    }
    var existing = null;
    state.sources.forEach(function (s) {
      if (s.name.toLowerCase() === name.toLowerCase()) existing = s;
    });
    if (existing) {
      selectedSourceId = existing.id;
      showToast('Такой источник уже есть');
    } else {
      var src = { id: makeId(), name: name, icon: tempSourceIcon, color: tempSourceColor };
      state.sources.push(src);
      selectedSourceId = src.id;
      saveState();
      showToast('Источник «' + src.name + '» сохранён');
    }
    state.lastSourceId = selectedSourceId;
    saveState();
    els.sourceName.value = '';
    els.sourceForm.hidden = true;
    $('btnToggleSourceForm').textContent = '+ Новый источник';
    renderSources();
    updateIncomePreview();
    buzz();
  });
  els.sourceName.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') { ev.preventDefault(); $('btnSaveSource').click(); }
  });

  /* Сохранить поступление */
  els.btnSaveIncome.addEventListener('click', function () {
    var amount = parseAmount(els.incomeAmount);
    var source = findSource(selectedSourceId);
    if (!(amount > 0 && source)) return;
    var saved = Math.round(amount * selectedPercent / 100);
    var entry = {
      id: makeId(), type: 'income', amount: amount,
      percent: selectedPercent, savedAmount: saved,
      sourceId: source.id, sourceName: source.name,
      sourceIcon: source.icon || '💰', sourceColor: source.color || '#0A84FF',
      note: '', ts: Date.now()
    };
    state.entries.push(entry);
    state.lastPercent = selectedPercent;
    state.lastSourceId = source.id;
    saveState();
    justAddedId = entry.id;
    closeSheet(backdrops.income);
    els.incomeAmount.value = '';
    renderAll(true);
    pulseCard();
    buzz();
    showToast('Отложено ' + formatMoney(saved) + ' из ' + formatMoney(amount));
  });

  /* Сохранить расход */
  els.btnSaveExpense.addEventListener('click', function () {
    var amount = parseAmount(els.expenseAmount);
    var balance = computeTotals().balance;
    if (!(amount > 0) || amount > balance) { updateExpensePreview(); return; }
    var note = els.expenseNote.value.trim().replace(/\s+/g, ' ').slice(0, 60);
    var entry = {
      id: makeId(), type: 'expense', amount: amount,
      percent: null, savedAmount: amount,
      sourceId: null, sourceName: 'Расход',
      sourceIcon: '💳', sourceColor: '#FF453A',
      note: note, ts: Date.now()
    };
    state.entries.push(entry);
    saveState();
    justAddedId = entry.id;
    closeSheet(backdrops.expense);
    els.expenseAmount.value = '';
    els.expenseNote.value = '';
    renderAll(true);
    pulseCard();
    buzz();
    showToast('Списано ' + formatMoney(amount));
  });

  /* Удаление записи */
  $('btnConfirmDelete').addEventListener('click', function () {
    if (!pendingDeleteId) return;
    var removed = null;
    for (var i = 0; i < state.entries.length; i++) {
      if (state.entries[i].id === pendingDeleteId) {
        removed = state.entries.splice(i, 1)[0];
        break;
      }
    }
    pendingDeleteId = null;
    if (!removed) { closeSheet(backdrops.delete); return; }
    saveState();
    closeSheet(backdrops.delete);
    renderAll(true);
    pulseCard();
    buzz();
    showToast(removed.type === 'income' ? 'Поступление удалено' : 'Расход удалён');
  });

  /* Цель */
  $('btnSaveGoal').addEventListener('click', function () {
    var amount = parseAmount(els.goalAmountInput);
    if (!(amount > 0)) {
      els.goalError.hidden = false;
      return;
    }
    state.goalAmount = amount;
    state.goalName = els.goalNameInput.value.trim().replace(/\s+/g, ' ').slice(0, 40) || 'Моя цель';
    saveState();
    closeSheet(backdrops.goal);
    renderAll(false);
    buzz();
    showToast('Цель: ' + formatMoney(amount));
  });
  els.btnRemoveGoal.addEventListener('click', function () {
    state.goalAmount = null;
    state.goalName = '';
    saveState();
    closeSheet(backdrops.goal);
    renderAll(false);
    showToast('Цель убрана — копите просто так');
  });

  /* Темы */
  document.querySelectorAll('.segmented-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      state.settings.theme = b.dataset.themeVal;
      saveState();
      applyTheme();
      buzz();
    });
  });
  if (mqDark.addEventListener) mqDark.addEventListener('change', applyTheme);
  else if (mqDark.addListener) mqDark.addListener(applyTheme);

  /* Подсказка установки */
  function maybeShowInstallHint() {
    var standalone = false;
    try { standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) {}
    var isiOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isiOS && !standalone && !state.settings.installDismissed) {
      els.installBanner.hidden = false;
    }
  }
  $('installClose').addEventListener('click', function () {
    state.settings.installDismissed = true;
    saveState();
    els.installBanner.hidden = true;
  });

  /* ---------- Инициализация ---------- */
  ensureSelectedSource();
  renderAccents();
  renderIconPicker();
  renderSourceColors();
  renderPercentGrid();
  applyTheme();
  applyAccent();
  saveState();
  renderAll(false);
  maybeShowInstallHint();

  /* Service worker: офлайн после первой загрузки (нужен HTTPS или localhost) */
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('service-worker.js').catch(function () {});
    });
  }
})();
