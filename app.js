(() => {
  'use strict';

  const CFG = window.TAB_CONFIG || {};
  const KEY = 'thetab.v1';
  const $ = (sel, root = document) => root.querySelector(sel);

  // ───────── Icons, tags, methods ─────────

  const ICONS = {
    spade: '<path d="M12 3.5c2.6 3.6 6.5 5.9 6.5 9.3a3.4 3.4 0 0 1-5.6 2.6l.9 4.1h-3.6l.9-4.1a3.4 3.4 0 0 1-5.6-2.6c0-3.4 3.9-5.7 6.5-9.3z"/>',
    cards: '<rect x="3.5" y="6.5" width="9.5" height="13.5" rx="1.8" transform="rotate(-9 8.25 13.25)"/><rect x="10.5" y="4" width="9.5" height="13.5" rx="1.8" transform="rotate(7 15.25 10.75)"/>',
    fork: '<path d="M7 3.5v17M4.5 3.5v4.5a2.5 2.5 0 0 0 5 0V3.5M17.5 20.5v-17c-2.2 1.2-3.5 3.8-3.5 7.5h3.5"/>',
    glass: '<path d="M5 4.5h14l-7 7.5zM12 12v7.5M8 19.5h8"/>',
    car: '<path d="M4.5 16.5v-4l2-5h11l2 5v4zM4.5 16.5v2M19.5 16.5v2M3 11.5h1.5M19.5 11.5H21"/><circle cx="8.5" cy="13.5" r=".6"/><circle cx="15.5" cy="13.5" r=".6"/>',
    ticket: '<path d="M3.5 7h17v3a2 2 0 0 0 0 4v3h-17v-3a2 2 0 0 0 0-4z"/><path d="M14.5 7.5v1.5M14.5 11.25v1.5M14.5 15v1.5"/>',
    dots: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/>',
    cash: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 9.5v5M17.5 9.5v5"/>',
    transfer: '<path d="M4 9h14l-3.5-3.5M20 15H6l3.5 3.5"/>',
    card: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 14.5h3"/>',
    home: '<path d="M4 11l8-6.5 8 6.5M6 9.5v10h12v-10M10 19.5v-5h4v5"/>',
    bag: '<path d="M5.5 8h13l-1 11.5h-11zM9 8V6.5a3 3 0 0 1 6 0V8"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" class="i" aria-hidden="true">${ICONS[name]}</svg>`;

  // tags and payment methods come from config.js; anything malformed is skipped
  const options = (list, fallback, fallbackIcon) => {
    const ok = (Array.isArray(list) ? list : []).filter((o) =>
      o && typeof o.id === 'string' && /^[a-z0-9_-]{1,20}$/.test(o.id) && typeof o.label === 'string');
    return (ok.length ? ok : fallback).map((o) => ({ ...o, icon: ICONS[o.icon] ? o.icon : fallbackIcon }));
  };
  const TAGS = options(CFG.tags, [
    { id: 'food', label: 'Food', icon: 'fork' },
    { id: 'drinks', label: 'Drinks', icon: 'glass' },
    { id: 'other', label: 'Other', icon: 'dots' },
  ], 'dots');
  const METHODS = options(CFG.methods, [
    { id: 'cash', label: 'Cash', icon: 'cash' },
    { id: 'transfer', label: 'Transfer', icon: 'transfer' },
  ], 'check');
  const BUMPS = (Array.isArray(CFG.bumps) ? CFG.bumps : [5, 10, 20, 50, 100])
    .filter((n) => Number.isFinite(n) && n > 0).slice(0, 6);
  const TAG = Object.fromEntries(TAGS.map((t) => [t.id, t]));
  const METHOD = Object.fromEntries(METHODS.map((m) => [m.id, m]));

  // ───────── State ─────────

  const cfgName = (seat, fallback) => {
    const n = CFG.names && typeof CFG.names[seat] === 'string' ? CFG.names[seat].trim().slice(0, 20) : '';
    return n || fallback;
  };
  const DEFAULT_NAMES = { a: cfgName('a', 'Alex'), b: cfgName('b', 'Sam') };

  // Supabase project from config.js; without one the tab stays on this device
  const DB = {
    url: typeof CFG.supabaseUrl === 'string' ? CFG.supabaseUrl.trim().replace(/\/+$/, '') : '',
    key: typeof CFG.supabaseKey === 'string' ? CFG.supabaseKey.trim() : '',
  };
  // single-device mode: nobody else to approve anything, so entries count right away
  const SOLO = !DB.url || !DB.key;

  // left over from the passcode version
  try { localStorage.removeItem('thetab.passcode'); localStorage.removeItem('thetab.me'); } catch {}

  let state = load();
  const draft = { kind: 'debt', from: 'b', tag: null, method: null };
  let filter = 'all';
  let freshId = null;

  function load() {
    let s;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch {}
    if (!s || s.v !== 1 || !Array.isArray(s.entries)) s = { v: 1, players: {}, entries: [] };
    s.players = { a: s.players?.a || DEFAULT_NAMES.a, b: s.players?.b || DEFAULT_NAMES.b };
    return s;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  }

  // The signed-in person's seat, 'a' or 'b'. The server assigns it to the account
  // (tab.members) and reports it on every sync; it's kept here for offline use.
  const SEAT_KEY = 'thetab.seat';
  const AUTH_KEY = 'thetab.auth';
  function storedSeat(userId) {
    try {
      const s = JSON.parse(localStorage.getItem(SEAT_KEY));
      return s && userId && s.user === userId && ['a', 'b'].includes(s.seat) ? s.seat : null;
    } catch { return null; }
  }
  // until the auth client has loaded, go by the session it saved last time
  const savedUserId = () => { try { return JSON.parse(localStorage.getItem(AUTH_KEY))?.user?.id || null; } catch { return null; } };
  let me = SOLO ? null : storedSeat(savedUserId());

  const other = (p) => (p === 'a' ? 'b' : 'a');
  // a new debt starts as the other person owing whoever's phone this is
  function defaultDebtor() {
    if (me) draft.from = other(me);
  }
  defaultDebtor();
  const name = (p) => state.players[p] || DEFAULT_NAMES[p];
  // two letters when both names start the same (Sam & Sky → Sa, Sk)
  const initial = (p) => {
    const mine = name(p).trim();
    const theirs = name(other(p)).trim();
    const n = mine.charAt(0).toUpperCase() === theirs.charAt(0).toUpperCase() ? 2 : 1;
    return mine.charAt(0).toUpperCase() + mine.slice(1, n).toLowerCase() || '?';
  };
  const live = () => state.entries.filter((e) => !e.deleted).sort((x, y) => x.ts - y.ts);
  // only entries both have approved count toward the balance
  const counted = () => live().filter((e) => e.approved || SOLO);
  const pending = () => (SOLO ? [] : live().filter((e) => !e.approved));
  const approverOf = (e) => other(e.by);
  // deleting an approved entry needs an OK too; it keeps counting until then
  const deleteAsked = (e) => !e.deleted && e.delAsked > (e.delRefused || 0);
  const deletions = () => (SOLO ? [] : counted().filter(deleteAsked));

  // > 0 means b owes a; < 0 means a owes b.
  // A debt from X adds to X's side; a payment from X takes off X's side.
  const delta = (e) => (e.kind === 'debt' ? 1 : -1) * (e.from === 'b' ? 1 : -1) * e.amount;
  const balance = () => counted().reduce((sum, e) => sum + delta(e), 0);
  const debtorOf = (net) => (net > 0 ? 'b' : net < 0 ? 'a' : null);

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // ───────── Formatting ─────────

  // amounts are stored in cents; whole amounts are shown without them
  function currencyFormat(minFraction) {
    const opts = { style: 'currency', minimumFractionDigits: minFraction, maximumFractionDigits: 2 };
    try { return new Intl.NumberFormat(CFG.locale, { ...opts, currency: CFG.currency || 'USD' }); }
    catch { return new Intl.NumberFormat('en-US', { ...opts, currency: 'USD' }); }
  }
  const WHOLE = currencyFormat(0);
  const CENTS = currencyFormat(2);
  const formatFor = (cents) => (Math.abs(cents) % 100 ? CENTS : WHOLE);
  const money = (cents) => formatFor(cents).format(Math.abs(cents) / 100);
  const SYMBOL = (WHOLE.formatToParts(0).find((p) => p.type === 'currency') || { value: '$' }).value;
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  const sentence = (e) => `${name(e.from)} ${e.kind === 'debt' ? 'owes' : 'paid'} ${name(other(e.from))}`;
  // a tag or method that's no longer in config.js still shows by its id
  const labelOf = (e) =>
    e.kind === 'payout'
      ? (METHOD[e.method] ? METHOD[e.method].label : e.method || 'Payment')
      : (TAG[e.tag] ? TAG[e.tag].label : e.tag || '');
  const titleOf = (e) => e.note || labelOf(e) || 'Debt';
  const iconOf = (e) =>
    e.kind === 'payout' ? (METHOD[e.method] ? METHOD[e.method].icon : 'check') : (TAG[e.tag] ? TAG[e.tag].icon : 'dots');

  const sod = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  function dayLabel(ts) {
    const d = new Date(ts);
    const now = new Date();
    const diff = Math.round((sod(now) - sod(d)) / 864e5);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    return d.toLocaleDateString(undefined, {
      weekday: 'short', month: 'short', day: 'numeric',
      year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
  }
  const timeLabel = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

  // ───────── Elements ─────────

  const el = {
    app: $('#app'),
    subtitle: $('#subtitle'),
    seatA: $('.seat[data-seat="a"]'),
    seatB: $('.seat[data-seat="b"]'),
    puck: $('#puck'),
    verdict: $('#verdict'),
    figure: $('#figure'),
    settle: $('#settleBtn'),
    segment: $('#segment'),
    fromBtn: $('#fromBtn'),
    toBtn: $('#toBtn'),
    verb: $('#verb'),
    swap: $('#swapBtn'),
    amount: $('#amount'),
    bumps: $('#bumps'),
    tags: $('#tags'),
    methods: $('#methods'),
    note: $('#note'),
    submit: $('#submitBtn'),
    composer: $('#composer'),
    pending: $('#pending'),
    count: $('#count'),
    filters: $('#filters'),
    summary: $('#filterSummary'),
    ledger: $('#ledger'),
    toast: $('#toast'),
  };

  // ───────── Render: balance ─────────

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let shown = 0;
  let raf = 0;

  function paintFigure(cents) {
    el.figure.classList.toggle('even', cents === 0);
    const parts = formatFor(cents).formatToParts(Math.abs(cents) / 100);
    el.figure.innerHTML = parts.map((p) =>
      p.type === 'decimal' || p.type === 'fraction' ? `<span class="cents">${esc(p.value)}</span>` : esc(p.value)
    ).join('');
  }

  function tweenFigure(to) {
    cancelAnimationFrame(raf);
    const from = shown;
    if (from === to || reduceMotion) { shown = to; paintFigure(to); return; }
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 600);
      const k = 1 - Math.pow(1 - p, 3);
      shown = p < 1 ? Math.round(from + (to - from) * k) : to;
      // whole dollars mid-flight so the cents don't flicker
      paintFigure(p < 1 ? Math.round(shown / 100) * 100 : to);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  function renderTable() {
    const net = balance();
    const debtor = debtorOf(net);
    const creditor = debtor && other(debtor);

    el.subtitle.textContent = `${name('a')} & ${name('b')}`;
    for (const [seat, node] of [['a', el.seatA], ['b', el.seatB]]) {
      $('.monogram', node).textContent = initial(seat);
      $('.seat-name', node).textContent = name(seat);
      node.classList.toggle('up', seat === creditor);
    }

    el.verdict.innerHTML = debtor
      ? `<b>${esc(name(debtor))}</b> owes <b>${esc(name(creditor))}</b>`
      : 'All square';

    // leans toward whoever is up; never quite reaches the seat
    const ratio = net / (Math.abs(net) + 5000);
    el.puck.style.left = `${50 - ratio * 44}%`;
    el.puck.classList.toggle('even', !debtor);

    el.settle.disabled = !debtor;
    tweenFigure(Math.abs(net));
  }

  // ───────── Render: composer ─────────

  function parseAmount() {
    const n = parseFloat(el.amount.value);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
  }
  function setAmount(cents) {
    el.amount.value = cents ? (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100)) : '';
  }

  function renderComposer() {
    const isDebt = draft.kind === 'debt';
    el.segment.dataset.kind = draft.kind;
    for (const b of el.segment.querySelectorAll('button')) {
      b.setAttribute('aria-selected', String(b.dataset.kind === draft.kind));
    }
    el.fromBtn.innerHTML = `<span>${esc(name(draft.from))}</span>`;
    el.toBtn.innerHTML = `<span>${esc(name(other(draft.from)))}</span>`;
    el.verb.textContent = isDebt ? 'owes' : 'paid';

    el.tags.hidden = !isDebt;
    el.methods.hidden = isDebt;
    el.tags.innerHTML = TAGS.map((t) =>
      `<button type="button" class="chip" data-tag="${t.id}" aria-pressed="${draft.tag === t.id}">${icon(t.icon)}${t.label}</button>`
    ).join('');
    el.methods.innerHTML = METHODS.map((m) =>
      `<button type="button" class="method" role="radio" data-method="${m.id}" aria-checked="${draft.method === m.id}">${icon(m.icon)}${m.label}</button>`
    ).join('');

    renderSubmit();
  }

  function renderSubmit() {
    const cents = parseAmount();
    const needsMethod = draft.kind === 'payout' && !draft.method;
    el.submit.disabled = !cents || needsMethod;
    el.submit.textContent = !cents
      ? 'Enter an amount'
      : needsMethod
        ? 'Choose how it was paid'
        : draft.kind === 'debt'
          ? `Add ${money(cents)} to the tab`
          : `Record ${money(cents)} payment`;
  }

  // ───────── Render: history ─────────

  // ───────── Render: waiting for approval ─────────

  function rowHTML(e, aside) {
    const label = labelOf(e);
    const subPrefix = e.note && label ? `${esc(label)} · ` : '';
    return `
        <button type="button" class="row${e.id === freshId ? ' fresh' : ''}" data-id="${e.id}">
          <span class="row-icon${e.kind === 'payout' ? ' payout' : ''}">${icon(iconOf(e))}</span>
          <span class="row-main">
            <span class="row-title">${esc(titleOf(e))}</span>
            <span class="row-sub">${subPrefix}${esc(sentence(e))} · ${timeLabel(e.ts)}</span>
          </span>
          <span class="row-amt">
            <span class="amt">${money(e.amount)}</span>
            ${aside}
          </span>
        </button>`;
  }

  function renderPending() {
    const list = pending().reverse();
    const dels = deletions().reverse();
    const total = list.length + dels.length;
    el.pending.hidden = !total;
    if (!total) { el.pending.innerHTML = ''; return; }
    const mine = list.filter((e) => approverOf(e) === me).length + dels.filter((e) => other(e.delBy) === me).length;
    el.pending.innerHTML = `
      <div class="pending-head">
        <h2>Needs approval</h2>
        <span class="count">${mine ? `${mine} for you` : `${total} waiting`}</span>
      </div>` + dels.map((e) => {
      const mineToApprove = other(e.delBy) === me;
      const aside = `<span class="wait">${mineToApprove ? 'OK to delete?' : `Delete: waiting for ${esc(name(other(e.delBy)))}`}</span>`;
      return `<div class="pending-item">${rowHTML(e, aside)}${mineToApprove ? `
        <div class="pending-actions">
          <button type="button" class="secondary" data-keep="${e.id}">Keep</button>
          <button type="button" class="primary" data-confirm-delete="${e.id}">Delete</button>
        </div>` : ''}</div>`;
    }).join('') + list.map((e) => {
      const mineToApprove = approverOf(e) === me;
      const aside = `<span class="wait">${mineToApprove ? 'Needs your OK' : `Waiting for ${esc(name(approverOf(e)))}`}</span>`;
      return `<div class="pending-item">${rowHTML(e, aside)}${mineToApprove ? `
        <div class="pending-actions">
          <button type="button" class="secondary" data-reject="${e.id}">Reject</button>
          <button type="button" class="primary" data-approve="${e.id}">Approve</button>
        </div>` : ''}</div>`;
    }).join('');
  }

  // ───────── Render: history ─────────

  function renderHistory() {
    const all = counted();
    let run = 0;
    const rows = all.map((e) => ({ e, run: (run += delta(e)) }));

    el.count.textContent = all.length ? `${all.length} ${all.length === 1 ? 'entry' : 'entries'}` : '';

    // filters only for things that actually appear
    const used = new Set(all.map((e) => e.tag).filter(Boolean));
    const hasPayout = all.some((e) => e.kind === 'payout');
    const opts = [['all', 'All']];
    if (hasPayout) opts.push(['payout', 'Payments']);
    for (const t of TAGS) if (used.has(t.id)) opts.push([t.id, t.label]);
    if (!opts.some(([id]) => id === filter)) filter = 'all';
    el.filters.innerHTML = opts.length > 2
      ? opts.map(([id, label]) => `<button type="button" class="filter" data-filter="${id}" aria-pressed="${filter === id}">${label}</button>`).join('')
      : '';

    const match = (e) => filter === 'all' || (filter === 'payout' ? e.kind === 'payout' : e.tag === filter);
    const shownRows = rows.filter((r) => match(r.e)).reverse();

    if (filter !== 'all' && shownRows.length) {
      const n = shownRows.length;
      if (filter === 'payout') {
        const total = shownRows.reduce((s, r) => s + r.e.amount, 0);
        el.summary.innerHTML = `<b>${money(total)}</b> paid back across ${n}`;
      } else {
        const sub = shownRows.reduce((s, r) => s + delta(r.e), 0);
        const d = debtorOf(sub);
        el.summary.innerHTML = d
          ? `${TAG[filter].label} overall: <b>${esc(name(d))}</b> is down <b>${money(sub)}</b> across ${n}`
          : `${TAG[filter].label} overall: dead even across ${n}`;
      }
      el.summary.hidden = false;
    } else {
      el.summary.hidden = true;
    }

    if (!all.length) {
      el.ledger.innerHTML = pending().length
        ? `<div class="empty"><strong>Nothing approved yet</strong>Entries show up here once you both OK them.</div>`
        : `<div class="empty"><strong>No entries yet</strong>Add the first one above.</div>`;
      return;
    }

    let html = '';
    let lastDay = '';
    for (const { e, run } of shownRows) {
      const day = dayLabel(e.ts);
      if (day !== lastDay) { html += `<h3 class="day">${esc(day)}</h3>`; lastDay = day; }
      const lean = run / (Math.abs(run) + 5000);
      const runText = run ? `${name(debtorOf(run))} down ${money(run)}` : 'Even';
      html += rowHTML(e, `<span class="mini" title="After this: ${esc(runText)}"><i style="left:${50 - lean * 46}%"></i></span>`);
    }
    el.ledger.innerHTML = html;
  }

  function render() {
    renderTable();
    renderComposer();
    renderPending();
    renderHistory();
    freshId = null;
  }

  // ───────── Toast ─────────

  let toastTimer = 0;
  function toast(text, undo) {
    clearTimeout(toastTimer);
    $('.toast-text', el.toast).textContent = text;
    const action = $('.toast-action', el.toast);
    action.hidden = !undo;
    action.onclick = undo ? () => { undo(); el.toast.classList.remove('show'); } : null;
    el.toast.classList.add('show');
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), undo ? 5000 : 2600);
  }

  const buzz = () => { try { navigator.vibrate && navigator.vibrate(8); } catch {} };

  // ───────── Dialogs ─────────

  function closeOnBackdrop(dialog) {
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close('cancel'); });
  }

  const confirmDlg = $('#confirm');
  closeOnBackdrop(confirmDlg);
  function ask(title, body, okLabel, { danger = false } = {}) {
    $('#confirmTitle').textContent = title;
    $('#confirmBody').textContent = body;
    const ok = $('#confirmOk');
    ok.textContent = okLabel;
    ok.classList.toggle('destructive', danger);
    confirmDlg.returnValue = '';
    confirmDlg.showModal();
    return new Promise((resolve) => {
      confirmDlg.addEventListener('close', () => resolve(confirmDlg.returnValue === 'ok'), { once: true });
    });
  }

  // entry detail
  const entryDlg = $('#entry');
  closeOnBackdrop(entryDlg);
  function openEntry(id) {
    const e = state.entries.find((x) => x.id === id);
    if (!e) return;
    const d = new Date(e.ts);
    const label = labelOf(e);
    const asked = deleteAsked(e);
    const confirmer = asked ? other(e.delBy) : null;
    $('#entryBody').innerHTML = `
      <header class="sheet-head">
        <h3>${e.kind === 'payout' ? 'Payment' : 'Debt'}</h3>
        <button class="icon-btn" value="close" aria-label="Close"><svg viewBox="0 0 24 24" class="i" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </header>
      <div class="detail-amt">${money(e.amount)}</div>
      <p class="detail-sentence">${esc(sentence(e))}</p>
      <dl class="detail-list">
        <div><dt>${e.kind === 'payout' ? 'Method' : 'Tag'}</dt><dd>${label ? esc(label) : '—'}</dd></div>
        <div><dt>Note</dt><dd>${e.note ? esc(e.note) : '—'}</dd></div>
        <div><dt>When</dt><dd>${esc(d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}, ${timeLabel(e.ts)}</dd></div>
        ${SOLO ? '' : `<div><dt>Approval</dt><dd>${e.approved ? 'Approved by both' : approverOf(e) === me ? 'Waiting for your OK' : `Waiting for ${esc(name(approverOf(e)))}`}</dd></div>`}
        ${asked ? `<div><dt>Delete</dt><dd>${confirmer === me ? 'Waiting for your OK' : `Waiting for ${esc(name(confirmer))}`}</dd></div>` : ''}
      </dl>
      ${!e.approved && approverOf(e) === me && !SOLO
        ? `<div class="actions">
        <button type="button" class="secondary" data-reject="${e.id}">Reject</button>
        <button type="button" class="primary" data-approve="${e.id}">Approve</button>
      </div>`
        : asked && confirmer === me
        ? `<div class="actions">
        <button type="button" class="secondary" data-keep="${e.id}">Keep</button>
        <button type="button" class="primary" data-confirm-delete="${e.id}">Delete</button>
      </div>`
        : asked
        ? `<button type="button" class="danger-btn" data-keep="${e.id}">Cancel delete request</button>`
        : `<button type="button" class="danger-btn" data-delete="${e.id}">Delete this entry</button>`}`;
    entryDlg.showModal();
  }
  // leave the entry in place and ask the other person to OK removing it
  async function askDelete(e) {
    if (!(await ensureSeat())) return;
    const before = { delAsked: e.delAsked, delBy: e.delBy };
    markDeleteAsked(e);
    save();
    render();
    changed();
    toast(`Sent to ${name(other(me))} to approve`, () => { Object.assign(e, before); save(); render(); });
  }
  // times only move forward, so a phone that missed this can't bring back an older request
  function markDeleteAsked(e) {
    e.delAsked = Math.max(Date.now(), (e.delRefused || 0) + 1);
    e.delBy = me;
  }
  function keep(e, message) {
    const before = e.delRefused;
    e.delRefused = Math.max(Date.now(), e.delAsked + 1);
    save();
    render();
    changed();
    toast(message, () => { e.delRefused = before; save(); render(); });
  }
  function remove(e, message) {
    e.deleted = Date.now();
    save();
    render();
    changed();
    toast(message, () => { delete e.deleted; save(); render(); });
  }
  function approve(e) {
    e.approved = Date.now();
    freshId = e.id;
    save();
    buzz();
    render();
    changed();
    toast(`Approved: ${sentence(e)} ${money(e.amount)}`, () => { delete e.approved; save(); render(); });
  }
  // approve / reject / delete, from the detail sheet or the approval list
  function onEntryAction(ev) {
    const btn = ev.target.closest('[data-delete], [data-approve], [data-reject], [data-keep], [data-confirm-delete]');
    if (!btn) return false;
    const id = btn.dataset.delete || btn.dataset.approve || btn.dataset.reject || btn.dataset.keep || btn.dataset.confirmDelete;
    const e = state.entries.find((x) => x.id === id);
    if (!e) return false;
    if (entryDlg.open) entryDlg.close();
    if (btn.dataset.approve) approve(e);
    else if (btn.dataset.keep) keep(e, e.delBy === me ? 'Delete request canceled' : 'Entry kept');
    // an entry nobody has approved yet doesn't count, so it can go right away
    else if (btn.dataset.delete && e.approved && !SOLO) askDelete(e);
    else remove(e, btn.dataset.reject ? 'Entry rejected' : 'Entry deleted');
    return true;
  }
  entryDlg.addEventListener('click', onEntryAction);

  // settings
  const settings = $('#settings');
  closeOnBackdrop(settings);
  $('#openSettings').addEventListener('click', () => {
    $('#nameA').value = state.players.a;
    $('#nameB').value = state.players.b;
    for (const node of document.querySelectorAll('[data-sync-only]')) node.hidden = SOLO;
    $('#syncTitle').textContent = SOLO ? 'Sync' : 'Account';
    const email = session?.user?.email;
    $('#syncHint').innerHTML = SOLO
      ? 'Sync is off, so the tab lives only on this device. Add a Supabase project in config.js to share it between two phones.'
      : email
        ? `Signed in as <b>${esc(email)}</b>${me ? ` (${esc(name(me))})` : ''}. You each sign in with your own email, and the tab syncs between your phones.`
        : 'You each sign in with your own email, and the tab syncs between your phones.';
    settings.showModal();
  });

  for (const [id, seat] of [['#nameA', 'a'], ['#nameB', 'b']]) {
    $(id).addEventListener('input', (e) => {
      state.players[seat] = e.target.value.trim() || DEFAULT_NAMES[seat];
      save();
      render();
    });
  }

  $('#wipeBtn').addEventListener('click', async () => {
    settings.close();
    if (SOLO) {
      if (!(await ask('Clear everything?', 'Every entry on this device is removed.', 'Clear all', { danger: true }))) return;
      const now = Date.now();
      for (const e of state.entries) if (!e.deleted) e.deleted = now;
      save();
      render();
      toast('Cleared');
      return;
    }
    if (!(await ensureSeat())) return;
    const ok = await ask('Clear everything?', `Entries waiting for approval are removed now. ${name(other(me))} has to approve deleting the rest.`, 'Clear all', { danger: true });
    if (!ok) return;
    // tombstones, so the clear reaches the other phone too
    const now = Date.now();
    for (const e of state.entries) {
      if (e.deleted) continue;
      if (!e.approved) e.deleted = now;
      else if (!deleteAsked(e)) markDeleteAsked(e);
    }
    save();
    render();
    changed();
    toast(`Sent to ${name(other(me))} to approve`);
  });

  // ───────── Sync ─────────
  // The shared tab lives in a Supabase database (see schema.sql), reachable only
  // through one function, tab_sync: send it whatever this device has that the
  // server might not, and it merges that in and hands back every entry. Only a
  // signed-in account with a seat can call it, and it accepts only the changes
  // that seat may make. The project's URL and publishable key come from config.js.

  const SAVE_DELAY = 6000; // longer than the undo window, so undone actions never leave the device

  function clean(e) {
    if (!e || typeof e.id !== 'string' || !Number.isInteger(e.amount) || e.amount <= 0) return null;
    if (!['debt', 'payout'].includes(e.kind) || !['a', 'b'].includes(e.from) || !Number.isFinite(e.ts)) return null;
    const out = {
      id: e.id.slice(0, 40), kind: e.kind, from: e.from, amount: e.amount,
      note: String(e.note || '').slice(0, 80), ts: e.ts,
    };
    const id = (v) => (typeof v === 'string' && /^[a-z0-9_-]{1,20}$/.test(v) ? v : null);
    if (e.kind === 'debt') out.tag = id(e.tag);
    else out.method = id(e.method);
    if (e.deleted) out.deleted = Number(e.deleted) || Date.now();
    out.by = ['a', 'b'].includes(e.by) ? e.by : 'a';
    if (e.approved) out.approved = Number(e.approved) || e.ts;
    if (e.delAsked && ['a', 'b'].includes(e.delBy)) { out.delAsked = Number(e.delAsked); out.delBy = e.delBy; }
    if (e.delRefused) out.delRefused = Number(e.delRefused);
    return out;
  }

  // fold entries in: new ids are added, deletions win. Returns whether anything changed.
  function absorb(list) {
    const byId = new Map(state.entries.map((e) => [e.id, e]));
    let changed = false;
    for (const e of list) {
      const cur = byId.get(e.id);
      // a copy: `remote` holds the same objects, and must not see local edits
      if (!cur) { byId.set(e.id, { ...e }); changed = true; continue; }
      if (e.deleted && !cur.deleted) { cur.deleted = e.deleted; changed = true; }
      if (e.approved && !cur.approved) { cur.approved = e.approved; changed = true; }
      if (e.delAsked > (cur.delAsked || 0)) { cur.delAsked = e.delAsked; cur.delBy = e.delBy; changed = true; }
      if (e.delRefused > (cur.delRefused || 0)) { cur.delRefused = e.delRefused; changed = true; }
    }
    if (changed) state.entries = [...byId.values()];
    return changed;
  }

  // After a sync the server's word is final for everything this device sent: a
  // change it turned down (say, deleting an entry the other person approved in
  // the meantime) is undone here, and an entry it didn't take is dropped.
  // Anything changed again while the sync was out keeps its local version and
  // goes out next time.
  function reconcile(list, sent) {
    const server = new Map(list.map((e) => [e.id, e]));
    const sentAs = new Map(sent.map((e) => [e.id, JSON.stringify(e)]));
    let changed = false;
    const next = [];
    for (const e of state.entries) {
      const as = sentAs.get(e.id);
      if (as === undefined || JSON.stringify(clean(e)) !== as) { next.push(e); continue; }
      const r = server.get(e.id);
      if (!r) { changed = true; continue; }
      if (JSON.stringify(r) !== as) { next.push({ ...r }); changed = true; } else next.push(e);
    }
    state.entries = next;
    return absorb(list) || changed;
  }

  // the server's entries as of the last sync; null until the first one
  let remote = null;

  // what this device has that the server is missing (everything, before the first sync)
  function unsent() {
    if (!remote) return state.entries;
    const byId = new Map(remote.map((e) => [e.id, e]));
    return state.entries.filter((e) => {
      const r = byId.get(e.id);
      return !r || (e.deleted && !r.deleted) || (e.approved && !r.approved)
        || e.delAsked > (r.delAsked || 0) || e.delRefused > (r.delRefused || 0);
    });
  }

  async function exchange(entries) {
    const { data, error, status } = await sb.rpc('tab_sync', { p_entries: entries });
    if (error) throw Object.assign(new Error(error.message), { status, code: error.code });
    return {
      seat: ['a', 'b'].includes(data?.seat) ? data.seat : null,
      entries: (Array.isArray(data?.entries) ? data.entries : []).map(clean).filter(Boolean),
    };
  }

  const serialize = () => JSON.stringify({
    v: 1,
    players: state.players,
    entries: [...state.entries].sort((x, y) => x.ts - y.ts),
  }, null, 2) + '\n';

  const sync = { status: 'idle', at: 0, error: 0 };
  let syncing = null;
  let again = false;
  let saveTimer = 0;

  function setStatus(status, error = 0) {
    sync.status = status;
    sync.error = error;
    if (status === 'ok') sync.at = Date.now();
    renderSyncStatus();
  }

  function renderSyncStatus() {
    const btn = $('#syncBtn');
    const time = sync.at ? new Date(sync.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
    const [label, title] = {
      idle: ['Not synced', 'Tap to sync'],
      pending: ['Saving…', 'Saves a few seconds after each change'],
      syncing: ['Syncing…', 'Talking to the server'],
      ok: [`Synced ${time}`, 'Tap to check for new entries'],
      signedout: ['Signed out', 'Sign in to sync'],
      noseat: ['No access', 'This account isn’t on the tab yet'],
      local: ['On this device', 'Sync is off: add a Supabase project in config.js to share the tab'],
      error: ['Offline', 'Couldn’t reach the server. Changes are kept here; tap to retry'],
    }[sync.status];
    $('#syncStatus').textContent = label;
    btn.title = title;
    btn.dataset.status = sync.status;
  }

  function syncNow() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (SOLO) { setStatus('local'); return Promise.resolve(); }
    if (syncing) { again = true; return syncing; }
    // checked out here: returning inside the async body would clear `syncing` before it's set
    if (!sb) { setStatus('error'); return Promise.resolve(); }
    if (!session) { setStatus('signedout'); return Promise.resolve(); }
    syncing = (async () => {
      try {
        setStatus('syncing');
        // the server merges atomically, so both phones saving at once is fine
        const sent = unsent().map(clean).filter(Boolean);
        const res = await exchange(sent);
        remote = res.entries;
        if (reconcile(res.entries, sent)) save();
        setSeat(res.seat);
        render();
        setStatus('ok');
      } catch (err) {
        if (err.code === '42501') {
          // signed in, but this account holds no seat (or no longer does)
          me = null;
          try { localStorage.removeItem(SEAT_KEY); } catch {}
          setStatus('noseat');
          showGate('noseat');
        } else if (err.status === 401) {
          // the session is no longer good (revoked, or the account is gone): try a
          // fresh token once; if Supabase rejects that too, it signs this device out
          const { error } = await sb.auth.refreshSession();
          if (!error) again = true;
          else setStatus(error.status ? 'signedout' : 'error');
        } else {
          setStatus('error', err.status || 0);
        }
      } finally {
        syncing = null;
        if (again) { again = false; syncNow(); }
      }
    })();
    return syncing;
  }

  // called after every change on this device
  function changed() {
    if (SOLO) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(syncNow, SAVE_DELAY);
    setStatus('pending');
  }

  // tapping the status syncs, or goes back to signing in
  $('#syncBtn').addEventListener('click', () => {
    if (SOLO) { toast('Sync is off. See config.js to set it up'); return; }
    if (sync.status === 'noseat') { showGate('noseat'); return; }
    if (sync.status === 'signedout' && !session) { showGate(); return; }
    syncNow();
  });

  // ───────── Accounts ─────────
  // Each person signs in with their email and a one-time code; no passwords. The
  // seat comes from the server (tab.members), so there's nothing to set up per
  // phone. Signing out clears the tab from this device.

  const PENDING_KEY = 'thetab.signin'; // where the last code went, so a reload lands back on the code step
  const CODE_TTL = 60 * 60 * 1000;     // Supabase's default code lifetime
  const RESEND_WAIT = 60 * 1000;       // and how often it lets you ask for another

  const sb = !SOLO && window.supabase
    ? window.supabase.createClient(DB.url, DB.key, {
        auth: { storageKey: AUTH_KEY, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      })
    : null;
  let session = null;

  function setSeat(seat) {
    if (!seat || !session) return;
    try { localStorage.setItem(SEAT_KEY, JSON.stringify({ user: session.user.id, seat })); } catch {}
    if (seat === me) return;
    me = seat;
    if (draft.kind === 'debt') defaultDebtor();
  }

  // adding, deleting and clearing need to know whose they are
  async function ensureSeat() {
    if (SOLO || me) return true;
    await syncNow();
    if (!me && sync.status !== 'noseat') toast('Sync once first so the tab knows it’s you');
    return !!me;
  }

  const pendingSignIn = () => {
    try {
      const p = JSON.parse(localStorage.getItem(PENDING_KEY));
      return p && typeof p.email === 'string' && Number.isFinite(p.at) ? p : null;
    } catch { return null; }
  };
  const setPendingSignIn = (p) => {
    try { p ? localStorage.setItem(PENDING_KEY, JSON.stringify(p)) : localStorage.removeItem(PENDING_KEY); } catch {}
  };

  const gate = {
    root: $('#gate'),
    email: $('#gateEmail'),
    emailInput: $('#gateEmailInput'),
    send: $('#gateSend'),
    code: $('#gateCode'),
    codeInput: $('#gateCodeInput'),
    codeTo: $('#gateCodeTo'),
    verify: $('#gateVerify'),
    resend: $('#gateResend'),
    noSeat: $('#gateNoSeat'),
    noSeatText: $('#gateNoSeatText'),
    error: $('#gateError'),
    step: null,
    busy: false,
    tick: 0,
  };

  // step: 'email', 'code' or 'noseat'; with none, picks up a code sent within the hour
  function showGate(step, message = '') {
    const p = pendingSignIn();
    if (!step) step = p && Date.now() - p.at < CODE_TTL && !session ? 'code' : 'email';
    gate.step = step;
    gate.root.hidden = false;
    el.app.hidden = true;
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    gate.email.hidden = step !== 'email';
    gate.code.hidden = step !== 'code';
    gate.noSeat.hidden = step !== 'noseat';
    gateError(message);
    if (step === 'email') {
      if (!gate.emailInput.value && p) gate.emailInput.value = p.email;
      renderSend();
      setTimeout(() => gate.emailInput.focus(), 50);
    } else if (step === 'code') {
      gate.codeTo.textContent = p ? p.email : '';
      gate.codeInput.value = '';
      renderVerify();
      setTimeout(() => gate.codeInput.focus(), 50);
    } else {
      const email = session?.user?.email || 'This account';
      gate.noSeatText.textContent = `${email} isn’t on the tab yet. Ask whoever set it up to add it for ${name('a')} or ${name('b')}, then try again.`;
    }
    clearInterval(gate.tick);
    if (step === 'code') gate.tick = setInterval(renderResend, 1000);
    renderResend();
  }

  function hideGate() {
    clearInterval(gate.tick);
    gate.step = null;
    gate.root.hidden = true;
    el.app.hidden = false;
  }

  function gateError(message) {
    gate.error.textContent = message;
    gate.error.hidden = !message;
  }

  function setBusy(busy) {
    gate.busy = busy;
    gate.root.setAttribute('aria-busy', String(busy));
    renderSend();
    renderVerify();
    renderResend();
  }

  const emailValue = () => gate.emailInput.value.trim().toLowerCase();
  const looksLikeEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  const codeValue = () => gate.codeInput.value.replace(/\D/g, '');

  function renderSend() {
    gate.send.disabled = gate.busy || !looksLikeEmail(emailValue());
    gate.send.textContent = gate.busy && gate.step === 'email' ? 'Sending…' : 'Email me a code';
  }
  function renderVerify() {
    gate.verify.disabled = gate.busy || codeValue().length < 6;
    gate.verify.textContent = gate.busy && gate.step === 'code' ? 'Checking…' : 'Sign in';
  }
  function renderResend() {
    const p = pendingSignIn();
    const wait = p ? Math.ceil((p.at + RESEND_WAIT - Date.now()) / 1000) : 0;
    gate.resend.disabled = gate.busy || wait > 0;
    gate.resend.textContent = wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code';
  }

  // Supabase Auth errors, in words
  function authMessage(error, action) {
    const code = error.code || '';
    if (error.name === 'AuthRetryableFetchError' || error.status === 0 || error.status >= 500 && !code) {
      return 'Couldn’t reach the server. Check your connection and try again.';
    }
    if (code === 'otp_expired') return 'That code is wrong or has expired. Check it, or send a new one.';
    if (code === 'over_email_send_rate_limit') {
      return /after \d+ seconds/.test(error.message)
        ? `Wait ${error.message.match(/after (\d+) seconds/)[1]} seconds before asking for another code.`
        : 'Too many emails sent for now. Wait a bit, then try again.';
    }
    if (code === 'over_request_rate_limit' || error.status === 429) {
      return action === 'verify' ? 'Too many tries. Wait a few minutes, then try again.' : 'Too many requests. Wait a few minutes, then try again.';
    }
    if (code === 'email_address_not_authorized') return 'The tab can’t send email to this address yet. Ask whoever set it up to finish the email setup.';
    if (code === 'email_address_invalid' || code === 'validation_failed') return 'That doesn’t look like an email address.';
    if (code === 'signup_disabled' || code === 'otp_disabled' || (action === 'send' && error.status === 403)) {
      return 'That email isn’t on the tab. Check for typos, or ask to be added.';
    }
    return error.message || 'Something went wrong. Try again.';
  }

  async function sendCode(email) {
    if (!sb) { gateError('Couldn’t load sign-in. Check your connection and reload.'); return; }
    gateError('');
    setBusy(true);
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) {
      gateError(authMessage(error, 'send'));
      // a code that's still on its way is fine to use
      if (error.code === 'over_email_send_rate_limit' && pendingSignIn()?.email === email) showGate('code', gate.error.textContent);
      return;
    }
    setPendingSignIn({ email, at: Date.now() });
    showGate('code');
  }

  async function verifyCode() {
    const p = pendingSignIn();
    const token = codeValue();
    if (!p || token.length < 6 || gate.busy) return;
    gateError('');
    setBusy(true);
    const { error } = await sb.auth.verifyOtp({ email: p.email, token, type: 'email' });
    setBusy(false);
    if (error) {
      gateError(authMessage(error, 'verify'));
      gate.codeInput.select();
      return;
    }
    // onAuthStateChange takes it from here
    setPendingSignIn(null);
  }

  gate.email.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = emailValue();
    if (!looksLikeEmail(email)) { gateError('That doesn’t look like an email address.'); return; }
    if (!gate.busy) sendCode(email);
  });
  gate.emailInput.addEventListener('input', () => { gateError(''); renderSend(); });

  gate.code.addEventListener('submit', (e) => { e.preventDefault(); verifyCode(); });
  gate.codeInput.addEventListener('input', (e) => {
    const digits = codeValue().slice(0, 10);
    if (gate.codeInput.value !== digits) gate.codeInput.value = digits;
    gateError('');
    renderVerify();
    // pasted or filled in from the email: no need to tap Sign in
    if (digits.length >= 6 && (!e.inputType || e.inputType === 'insertFromPaste' || e.inputType === 'insertReplacementText')) verifyCode();
  });
  gate.resend.addEventListener('click', () => {
    const p = pendingSignIn();
    if (p && !gate.busy) sendCode(p.email);
  });
  $('#gateBack').addEventListener('click', () => {
    setPendingSignIn(null);
    showGate('email');
  });
  $('#gateRetry').addEventListener('click', async () => {
    gateError('');
    await syncNow();
    if (sync.status === 'ok') hideGate();
    else if (sync.status !== 'noseat') gateError('Couldn’t reach the server. Check your connection and try again.');
  });
  $('#gateSignOut').addEventListener('click', () => signOut({ confirm: false }));

  // drop the tab from this device, so the next person to sign in starts clean
  function forgetLocal() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    state.entries = [];
    remote = null;
    me = null;
    save();
    try { localStorage.removeItem(SEAT_KEY); } catch {}
    setPendingSignIn(null);
    render();
  }

  async function signOut({ confirm = true } = {}) {
    if (settings.open) settings.close();
    if (confirm) {
      await syncNow();
      const synced = sync.status === 'ok';
      const ok = await ask(
        'Sign out?',
        synced
          ? 'The tab is removed from this device. Sign in again to get it back.'
          : 'This device couldn’t sync just now, so changes made here since the last sync will be lost.',
        'Sign out',
        { danger: !synced },
      );
      if (!ok) return;
    }
    forgetLocal();
    // signs out here right away, even offline; also revokes this device's session on the server
    if (sb) await sb.auth.signOut({ scope: 'local' });
    session = null;
    setStatus('signedout');
    showGate('email');
  }
  $('#signOutBtn').addEventListener('click', () => signOut());

  // a link to the app, for the other person to open and sign in
  const shareBtn = $('#shareBtn');
  shareBtn.addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}`;
    if (navigator.share) {
      try { await navigator.share({ title: 'The Tab', url }); } catch {}
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      // the settings sheet covers the toast, so say it on the button
      $('span', shareBtn).textContent = 'Link copied';
      setTimeout(() => { $('span', shareBtn).textContent = 'Share link to the app'; }, 2000);
    } catch {
      prompt('Copy this link:', url);
    }
  });

  // Every change to the session lands here: the saved one on load, signing in,
  // and signing out (from this tab, another tab, or a session the server ended).
  function onSession(event) {
    if (!session) {
      me = null;
      setStatus('signedout');
      showGate(event === 'INITIAL_SESSION' ? undefined : 'email');
      return;
    }
    if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return;
    const seat = storedSeat(session.user.id);
    if (seat !== me) {
      me = seat;
      if (draft.kind === 'debt') defaultDebtor();
    }
    setPendingSignIn(null);
    hideGate();
    render();
    syncNow();
  }

  function startAuth() {
    if (SOLO) return;
    if (!sb) {
      // the sign-in library didn't load (offline?): show what's saved if this
      // device was signed in, and sync once the page is reloaded online
      if (savedUserId()) setStatus('error');
      else showGate('email', 'Couldn’t load sign-in. Check your connection and reload.');
      return;
    }
    // until Supabase reports back, show whatever matches the session saved here
    if (!savedUserId()) showGate();
    sb.auth.onAuthStateChange((event, s) => {
      session = s;
      // don't call Supabase from inside this callback: it holds the auth lock
      setTimeout(() => onSession(event), 0);
    });
  }

  // ───────── Backup ─────────

  $('#exportBtn').addEventListener('click', () => {
    const blob = new Blob([serialize()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `the-tab-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  $('#importBtn').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    settings.close();
    try {
      const data = JSON.parse(await file.text());
      const list = (data.entries || []).map(clean).filter(Boolean);
      if (!absorb(list)) { toast('Nothing new in that backup'); return; }
      save();
      render();
      changed();
      toast('Backup merged');
    } catch {
      toast('That file isn’t a backup from The Tab');
    }
  });

  // ───────── Composer events ─────────

  el.segment.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-kind]');
    if (!b || b.dataset.kind === draft.kind) return;
    draft.kind = b.dataset.kind;
    // a payment almost always comes from whoever is behind
    const debtor = debtorOf(balance());
    if (draft.kind === 'payout' && debtor) draft.from = debtor;
    if (draft.kind === 'debt') defaultDebtor();
    renderComposer();
  });

  function swap() {
    draft.from = other(draft.from);
    el.swap.classList.toggle('spun');
    renderComposer();
  }
  el.swap.addEventListener('click', swap);
  el.fromBtn.addEventListener('click', swap);
  el.toBtn.addEventListener('click', swap);

  el.amount.addEventListener('input', () => {
    // digits and one decimal point, two places max
    let v = el.amount.value.replace(/[^0-9.]/g, '');
    const dot = v.indexOf('.');
    if (dot !== -1) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    if (v !== el.amount.value) el.amount.value = v;
    renderSubmit();
  });

  el.bumps.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-add]');
    if (!b) return;
    setAmount(parseAmount() + Number(b.dataset.add) * 100);
    buzz();
    renderSubmit();
  });

  el.tags.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tag]');
    if (!b) return;
    draft.tag = draft.tag === b.dataset.tag ? null : b.dataset.tag;
    for (const t of el.tags.children) t.setAttribute('aria-pressed', String(t.dataset.tag === draft.tag));
    if (draft.tag === 'other') el.note.focus();
  });

  el.methods.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-method]');
    if (!b) return;
    draft.method = b.dataset.method;
    for (const m of el.methods.children) m.setAttribute('aria-checked', String(m.dataset.method === draft.method));
    renderSubmit();
  });

  el.composer.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cents = parseAmount();
    if (!cents) { el.amount.focus(); return; }
    if (draft.kind === 'payout' && !draft.method) return;
    const from = draft.from; // keep the direction on screen if this asks whose phone it is
    if (!(await ensureSeat())) return;
    const entry = {
      id: uid(),
      kind: draft.kind,
      from,
      amount: cents,
      note: el.note.value.trim(),
      ts: Date.now(),
      by: me || 'a',
    };
    if (SOLO) entry.approved = entry.ts;
    if (draft.kind === 'debt') entry.tag = draft.tag;
    else entry.method = draft.method;
    state.entries.push(entry);
    save();
    freshId = entry.id;
    setAmount(0);
    el.note.value = '';
    draft.tag = null;
    draft.method = null;
    el.amount.blur();
    el.note.blur();
    buzz();
    render();
    changed();
    toast(SOLO ? `Added ${money(cents)}` : `Sent to ${name(other(me))} to approve`, () => {
      state.entries = state.entries.filter((x) => x.id !== entry.id);
      save();
      render();
    });
  });

  // Settle up fills in a full payment; picking how it was paid finishes it.
  el.settle.addEventListener('click', () => {
    const net = balance();
    const debtor = debtorOf(net);
    if (!debtor) return;
    draft.kind = 'payout';
    draft.from = debtor;
    draft.method = null;
    setAmount(Math.abs(net));
    renderComposer();
    el.composer.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  });

  // ───────── History events ─────────

  el.filters.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-filter]');
    if (!b) return;
    filter = b.dataset.filter;
    renderHistory();
  });
  el.pending.addEventListener('click', (e) => {
    if (onEntryAction(e)) return;
    const row = e.target.closest('.row');
    if (row) openEntry(row.dataset.id);
  });
  el.ledger.addEventListener('click', (e) => {
    const row = e.target.closest('.row');
    if (row) openEntry(row.dataset.id);
  });

  // ───────── Boot ─────────

  // old invite links carried the passcode; don't leave it in the address bar
  if (/(^|[#&])join=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);

  $('.currency').textContent = SYMBOL;
  el.bumps.innerHTML = BUMPS.map((n) => `<button type="button" data-add="${n}">+${n}</button>`).join('');

  render();
  if (SOLO) syncNow();
  else startAuth();
  // pick up the other phone's changes when coming back to the app
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !saveTimer) syncNow();
    if (document.visibilityState === 'hidden' && saveTimer) syncNow();
  });
  window.addEventListener('online', () => syncNow());
  // another tab of the app changed the tab
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    state = load();
    render();
  });
})();
