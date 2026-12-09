/* QuickQueue — frontend-only smart queue prototype
 * No build step, no backend. State lives in localStorage and syncs across tabs.
 * Sections: constants → state → queue logic → alerts → UI helpers → views → events → boot
 */
(() => {
  'use strict';

  /* ================= Constants ================= */
  const KEY = 'quickqueue_v2';
  const SERVICES = ['General Clinic', 'Pharmacy', 'Billing Desk', 'Customer Support', 'Document Services'];
  const RANK = { emergency: 0, vip: 1, normal: 2 };
  const SKIP_COST = 3;
  const DEMO_NAMES = ['Aarav', 'Meera', 'Kabir', 'Ananya', 'Rohan', 'Diya', 'Vihaan', 'Isha', 'Arjun', 'Saanvi'];
  const VIEWS = [
    { id: 'ticket', label: 'Join', icon: '<path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14.5 6.5v11" stroke-dasharray="2 2.6"/>' },
    { id: 'queue', label: 'Queue', icon: '<path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" stroke-width="2.6"/>' },
    { id: 'staff', label: 'Staff', icon: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.6-3.7 3.6-5.6 7.5-5.6s6.9 1.9 7.5 5.6"/>' },
    { id: 'play', label: 'Rewards', icon: '<path d="M12 3.6l2.5 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.1 2.7 1-5.8L3.7 9.7l5.8-.8z"/>' },
    { id: 'insights', label: 'Activity', icon: '<path d="M5.5 19.5v-8M12 19.5V5M18.5 19.5v-5"/>' }
  ];
  const BANK = [
    { q: 'Which planet is known as the Red Planet?', o: ['Venus', 'Mars', 'Jupiter', 'Mercury'], c: 1 },
    { q: 'What does HTML stand for?', o: ['HyperText Markup Language', 'High Transfer Machine Logic', 'Home Tool Markup Language', 'Hyperlink Text Mode Language'], c: 0 },
    { q: 'How many minutes are in 2.5 hours?', o: ['120', '150', '180', '90'], c: 1 },
    { q: 'Which is the largest ocean?', o: ['Atlantic', 'Indian', 'Pacific', 'Arctic'], c: 2 },
    { q: 'What is the capital of Japan?', o: ['Seoul', 'Kyoto', 'Osaka', 'Tokyo'], c: 3 },
    { q: 'Which language adds interactivity to web pages?', o: ['CSS', 'JavaScript', 'SQL', 'XML'], c: 1 },
    { q: 'What is 12 × 12?', o: ['124', '132', '144', '156'], c: 2 },
    { q: 'Who painted the Mona Lisa?', o: ['Michelangelo', 'Leonardo da Vinci', 'Raphael', 'Van Gogh'], c: 1 },
    { q: 'Which gas do plants absorb from the air?', o: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Helium'], c: 2 },
    { q: 'How many continents are there?', o: ['5', '6', '7', '8'], c: 2 },
    { q: 'What does CPU stand for?', o: ['Central Processing Unit', 'Computer Personal Unit', 'Core Power Utility', 'Central Program Usage'], c: 0 },
    { q: 'Which is the smallest prime number?', o: ['0', '1', '2', '3'], c: 2 },
    { q: 'Which river flows through Egypt?', o: ['Amazon', 'Nile', 'Danube', 'Ganges'], c: 1 },
    { q: 'At sea level, water boils at…', o: ['90 °C', '100 °C', '110 °C', '120 °C'], c: 1 },
    { q: 'Which CSS property changes text colour?', o: ['font-style', 'background', 'color', 'text-align'], c: 2 },
    { q: 'How many sides does a hexagon have?', o: ['5', '6', '7', '8'], c: 1 },
    { q: 'Which organ pumps blood around the body?', o: ['Liver', 'Lungs', 'Heart', 'Kidney'], c: 2 },
    { q: 'Which festival is known as the Festival of Lights?', o: ['Pongal', 'Diwali', 'Holi', 'Onam'], c: 1 },
    { q: 'Which data structure works first-in, first-out?', o: ['Stack', 'Queue', 'Tree', 'Graph'], c: 1 },
    { q: 'What is the chemical symbol for gold?', o: ['Go', 'Gd', 'Au', 'Ag'], c: 2 }
  ];

  /* ================= State ================= */
  const defaults = () => ({
    v: 2, nextNumber: 1, tokens: [], servingId: null, myId: null, coins: 0, log: [],
    settings: { silent: false, voice: false, notifyOn: true, notifyAt: 2, sysNotif: false, baseAvg: 6, desk: SERVICES[0] },
    learned: { avg: null, samples: 0 },
    stats: { served: 0, noShow: 0, paperSaved: 0 }
  });

  function normalizeState(raw) {
    const d = defaults();
    if (!raw || typeof raw !== 'object' || raw.v !== 2) return d;
    const finite = value => value == null || value === '' ? null : Number.isFinite(Number(value)) ? Number(value) : null;
    const settings = { ...d.settings, ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) };
    settings.silent = settings.silent === true;
    settings.voice = settings.voice === true;
    settings.notifyOn = settings.notifyOn === true;
    settings.sysNotif = settings.sysNotif === true;
    settings.notifyAt = clamp(finite(settings.notifyAt) || d.settings.notifyAt, 1, 5);
    settings.baseAvg = clamp(finite(settings.baseAvg) || d.settings.baseAvg, 1, 60);
    settings.desk = SERVICES.includes(settings.desk) ? settings.desk : d.settings.desk;

    const validStatuses = ['waiting', 'serving', 'done', 'noshow', 'left'];
    const validPriorities = ['normal', 'vip', 'emergency'];
    const ids = new Set();
    const numbers = new Set();
    const tokens = (Array.isArray(raw.tokens) ? raw.tokens : []).reduce((result, item) => {
      if (!item || typeof item !== 'object') return result;
      const number = finite(item.number);
      const id = typeof item.id === 'string' && /^t_[a-z0-9]+$/i.test(item.id) ? item.id : '';
      if (!id || !Number.isSafeInteger(number) || number < 1 || ids.has(id) || numbers.has(number)) return result;
      ids.add(id);
      numbers.add(number);
      const time = value => {
        const n = finite(value);
        return n != null && n > 0 ? n : null;
      };
      result.push({
        id, number,
        service: SERVICES.includes(item.service) ? item.service : d.settings.desk,
        name: typeof item.name === 'string' ? item.name.slice(0, 40) : '',
        groupSize: clamp(Math.trunc(finite(item.groupSize) || 1), 1, 10),
        priority: validPriorities.includes(item.priority) ? item.priority : 'normal',
        status: validStatuses.includes(item.status) ? item.status : 'waiting',
        createdAt: time(item.createdAt) || Date.now(),
        calledAt: time(item.calledAt),
        doneAt: time(item.doneAt),
        aheadAtJoin: Math.max(0, Math.trunc(finite(item.aheadAtJoin) || 0)),
        skips: Math.max(0, Math.trunc(finite(item.skips) || 0)),
        notifiedNear: item.notifiedNear === true,
        notifiedTurn: item.notifiedTurn === true
      });
      return result;
    }, []);

    let servingId = tokens.some(t => t.id === raw.servingId && t.status === 'serving')
      ? raw.servingId
      : (tokens.find(t => t.status === 'serving') || {}).id || null;
    let activeServingFound = false;
    tokens.forEach(token => {
      if (token.status !== 'serving') return;
      if (!activeServingFound && token.id === servingId) activeServingFound = true;
      else token.status = 'waiting';
    });
    if (!activeServingFound) servingId = null;

    const learned = raw.learned && typeof raw.learned === 'object' ? raw.learned : {};
    const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
    const count = value => Math.max(0, Math.trunc(finite(value) || 0));
    const logs = (Array.isArray(raw.log) ? raw.log : []).filter(entry =>
      entry && Number.isFinite(finite(entry.t)) && typeof entry.m === 'string'
    ).slice(0, 60).map(entry => ({ t: finite(entry.t), m: entry.m.slice(0, 240) }));
    const highestNumber = tokens.reduce((highest, token) => Math.max(highest, token.number), 0);

    return {
      ...d,
      nextNumber: Math.max(highestNumber + 1, count(raw.nextNumber) || 1),
      tokens,
      servingId,
      myId: tokens.some(t => t.id === raw.myId) ? raw.myId : null,
      coins: count(raw.coins),
      log: logs,
      settings,
      learned: {
        avg: finite(learned.avg) != null ? clamp(finite(learned.avg), 1, 60) : null,
        samples: count(learned.samples)
      },
      stats: {
        served: count(stats.served),
        noShow: count(stats.noShow),
        paperSaved: count(stats.paperSaved)
      }
    };
  }

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      return normalizeState(raw);
    } catch (e) { /* fall through */ }
    return defaults();
  }

  let state = load();
  let view = VIEWS.some(v => v.id === location.hash.slice(1)) ? location.hash.slice(1) : 'ticket';
  let draft = { service: SERVICES[0], name: '', groupSize: 1, priority: 'normal' };
  let walk = { name: '', groupSize: 1, priority: 'normal' };
  let quiz = null;
  let lastView = null;
  let sheetState = { onClose: null, resolve: null };

  let storageWarningShown = false;
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); storageWarningShown = false; return true; }
    catch (e) {
      if (!storageWarningShown) {
        storageWarningShown = true;
        toast({ icon: '⚠️', title: 'Changes could not be saved', msg: 'Browser storage is unavailable or full. Your changes may be lost when you close this tab.', kind: 'error', ttl: 7000 });
      }
      return false;
    }
  };
  const commit = () => { save(); render(); checkAlerts(); };
  const addLog = msg => { state.log.unshift({ t: Date.now(), m: msg }); state.log.length = Math.min(state.log.length, 60); };

  /* ================= Helpers ================= */
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => 't_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const shuffle = a => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  const clock = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const plural = (n, w) => `${n} ${n === 1 ? w : (w === 'person' ? 'people' : w + 's')}`;
  const prioLabel = p => ({ normal: 'Normal', vip: 'VIP', emergency: 'Emergency' }[p] || p);

  function fmtMin(m) {
    if (m < 1) return '1 min';
    if (m < 60) return Math.round(m) + ' min';
    return Math.floor(m / 60) + ' h ' + String(Math.round(m % 60)).padStart(2, '0') + ' min';
  }
  function etaParts(m) {
    if (m < 1) return { v: '<1', u: 'min left' };
    if (m < 60) return { v: String(Math.round(m)), u: 'min left' };
    return { v: Math.floor(m / 60) + 'h ' + Math.round(m % 60) + 'm', u: 'left' };
  }
  function hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0; return h.toString(16); }
  const sig = t => hash(`${t.id}|${t.number}|${t.createdAt}|${t.service}|${t.name}|${t.groupSize}|${t.priority}|quickqueue`);
  const qrPayload = t => JSON.stringify({ app: 'quickqueue', id: t.id, number: t.number, service: t.service, name: t.name, ts: t.createdAt, sig: sig(t) });

  /* ================= Queue logic ================= */
  const waiting = () => state.tokens.filter(t => t.status === 'waiting');
  const serving = () => state.tokens.find(t => t.id === state.servingId && t.status === 'serving') || null;
  const myToken = () => state.tokens.find(t => t.id === state.myId) || null;
  const weight = t => 1 + (t.groupSize - 1) * 0.4;

  // "AI-lite" smart ETA: blends the configured average with a learned moving average of real service times.
  function avgMin() {
    const { avg, samples } = state.learned;
    const base = state.settings.baseAvg;
    if (avg == null) return base;
    const k = Math.min(samples, 5) / 5;
    return base * (1 - k) + avg * k;
  }
  function servingRemaining() {
    const s = serving();
    if (!s) return 0;
    return Math.max(0.5, avgMin() * weight(s) - (Date.now() - s.calledAt) / 60000);
  }
  function etaFor(t) {
    if (t.status === 'serving') return 0;
    const w = waiting();
    const i = w.indexOf(t);
    if (i < 0) return null;
    let m = servingRemaining();
    for (let k = 0; k < i; k++) m += avgMin() * weight(w[k]);
    return m;
  }
  function previewWait(priority, groupSize) {
    const r = RANK[priority];
    let m = servingRemaining();
    waiting().forEach(x => { if (RANK[x.priority] <= r) m += avgMin() * weight(x); });
    return m;
  }
  const totalClearTime = () => waiting().reduce((m, t) => m + avgMin() * weight(t), servingRemaining());
  const aheadOf = t => waiting().indexOf(t);

  function learn(d) {
    d = Math.min(d, 60);
    const L = state.learned;
    L.avg = L.avg == null ? d : 0.7 * L.avg + 0.3 * d;
    L.samples++;
  }

  function addToken({ service, name, groupSize, priority, mine }) {
    const tok = {
      id: uid(), number: state.nextNumber++, service, name: (name || '').trim().slice(0, 40),
      groupSize: clamp(groupSize | 0 || 1, 1, 10), priority, status: 'waiting',
      createdAt: Date.now(), calledAt: null, doneAt: null, aheadAtJoin: 0, skips: 0, notifiedNear: false, notifiedTurn: false
    };
    const r = RANK[priority];
    let at = -1;
    state.tokens.forEach((x, i) => { if (x.status === 'waiting' && RANK[x.priority] <= r) at = i; });
    if (at >= 0) state.tokens.splice(at + 1, 0, tok);
    else {
      const first = state.tokens.findIndex(x => x.status === 'waiting');
      if (first >= 0) state.tokens.splice(first, 0, tok); else state.tokens.push(tok);
    }
    tok.aheadAtJoin = aheadOf(tok);
    if (mine) tok.notifiedNear = state.settings.notifyOn && tok.aheadAtJoin <= state.settings.notifyAt;
    state.stats.paperSaved++;
    // keep history bounded
    while (state.tokens.length > 200) {
      const i = state.tokens.findIndex(x => x.status !== 'waiting' && x.status !== 'serving' && x.id !== state.myId);
      if (i < 0) break; state.tokens.splice(i, 1);
    }
    addLog(`Token #${tok.number} issued${priority !== 'normal' ? ' (' + prioLabel(priority) + ')' : ''}`);
    return tok;
  }

  function finish(tok, status) {
    tok.status = status; tok.doneAt = Date.now();
    if (status === 'done') {
      const mins = (tok.doneAt - tok.calledAt) / 60000;
      if (mins >= 1) learn(mins);
      state.stats.served++;
    } else if (status === 'noshow') state.stats.noShow++;
    if (state.servingId === tok.id) state.servingId = null;
  }

  function callNext() {
    const cur = serving();
    if (cur) finish(cur, 'done');
    const next = waiting()[0];
    if (!next) { addLog('Queue is empty'); commit(); toast({ icon: '✅', title: 'Queue is clear', msg: 'No one is waiting right now.', kind: 'success' }); return; }
    next.status = 'serving'; next.calledAt = Date.now(); state.servingId = next.id;
    addLog(`Now serving #${next.number}`);
    commit();
    speak(`Now serving token number ${next.number}${next.name ? ', ' + next.name : ''}`);
  }
  function callSpecific(id) {
    const tok = state.tokens.find(t => t.id === id && t.status === 'waiting'); if (!tok) return;
    const cur = serving(); if (cur) finish(cur, 'done');
    const first = waiting()[0];
    tok.status = 'serving'; tok.calledAt = Date.now(); state.servingId = tok.id;
    addLog(first && first.id !== tok.id ? `Staff called #${tok.number} out of order` : `Now serving #${tok.number}`);
    commit();
    speak(`Now serving token number ${tok.number}${tok.name ? ', ' + tok.name : ''}`);
  }
  async function removeToken(id) {
    const tok = state.tokens.find(t => t.id === id && t.status === 'waiting'); if (!tok) return;
    const ok = await confirmSheet({ icon: '🗑️', title: `Remove #${tok.number}?`, msg: `${tok.name || 'Guest'} will be taken out of the queue.`, ok: 'Remove', danger: true });
    if (!ok) return;
    tok.status = 'left'; tok.doneAt = Date.now(); addLog(`#${tok.number} removed by staff`); commit();
  }
  function finishCurrent() {
    const cur = serving();
    if (!cur) return toast({ icon: 'ℹ️', title: 'Nobody is being served', msg: 'Call the next token first.' });
    finish(cur, 'done'); addLog(`Completed #${cur.number}`); commit();
  }
  function markNoShow() {
    const cur = serving();
    if (!cur) return toast({ icon: 'ℹ️', title: 'Nobody is being served', msg: 'Call the next token first.' });
    finish(cur, 'noshow'); addLog(`#${cur.number} marked no-show`); commit();
  }
  function recall() {
    const cur = serving();
    if (!cur) return toast({ icon: 'ℹ️', title: 'Nobody is being served', msg: 'Call the next token first.' });
    speak(`Calling token number ${cur.number}${cur.name ? ', ' + cur.name : ''}`);
    toast({ icon: '📣', title: `Calling #${cur.number}`, msg: cur.name || cur.service });
    if (state.settings.silent) buzz([200, 100, 200]);
    addLog(`Re-called #${cur.number}`); commit();
  }

  async function skipAhead() {
    const t = myToken();
    if (!t || t.status !== 'waiting') return;
    const w = waiting(); const i = w.indexOf(t);
    if (i === 0) return toast({ icon: '🙌', title: "You're already next", msg: 'No need to skip.' });
    if (state.coins < SKIP_COST) return toast({ icon: '🪙', title: `You need ${SKIP_COST} coins`, msg: `You have ${state.coins}. Play the quiz to earn more.`, kind: 'warn' });
    if (RANK[w[i - 1].priority] < RANK[t.priority]) return toast({ icon: '🛡️', title: 'Fairness rule', msg: `You can't skip ahead of ${prioLabel(w[i - 1].priority)} tokens.`, kind: 'warn' });
    const ok = await confirmSheet({ icon: '🪙', title: 'Skip one spot?', msg: `Spend ${SKIP_COST} coins to move ahead of #${w[i - 1].number}.`, ok: `Spend ${SKIP_COST} coins` });
    if (!ok) return;
    const a = state.tokens.indexOf(w[i - 1]); const b = state.tokens.indexOf(t);
    [state.tokens[a], state.tokens[b]] = [state.tokens[b], state.tokens[a]];
    state.coins -= SKIP_COST; t.skips++;
    addLog(`#${t.number} used ${SKIP_COST} coins to skip one spot`);
    commit();
    toast({ icon: '⚡️', title: 'Moved up one spot', msg: `${plural(aheadOf(t), 'person')} ahead of you now.`, kind: 'success' });
  }

  async function leaveQueue() {
    const t = myToken(); if (!t || t.status !== 'waiting') return;
    const ok = await confirmSheet({ icon: '👋', title: 'Leave the queue?', msg: `Token #${t.number} will be cancelled and you will lose your place.`, ok: 'Leave queue', danger: true });
    if (!ok) return;
    t.status = 'left'; t.doneAt = Date.now(); addLog(`#${t.number} left the queue`); commit();
  }

  function demoGuests(n = 5) {
    const names = shuffle(DEMO_NAMES);
    for (let i = 0; i < n; i++) {
      const roll = Math.random();
      addToken({ service: state.settings.desk, name: names[i % names.length], groupSize: roll < 0.2 ? 2 + Math.floor(Math.random() * 2) : 1, priority: roll > 0.92 ? 'emergency' : roll > 0.8 ? 'vip' : 'normal' });
    }
    commit();
    toast({ icon: '🧪', title: `${n} demo guests added`, msg: 'Use Call next to start serving.', kind: 'success' });
  }

  /* ================= Alerts ================= */
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* ignore */ } };
  function speak(text) {
    if (!state.settings.voice || state.settings.silent || !('speechSynthesis' in window)) return;
    try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text)); } catch (e) { /* ignore */ }
  }
  function flash() { document.body.classList.remove('flash'); void document.body.offsetWidth; document.body.classList.add('flash'); setTimeout(() => document.body.classList.remove('flash'), 800); }

  function alertUser(title, msg, pattern, icon, kind) {
    toast({ icon, title, msg, kind, ttl: 7000 });
    if (state.settings.silent) { buzz(pattern); flash(); } else { speak(`${title}. ${msg}`); }
    if (state.settings.sysNotif && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification(title, { body: msg, icon: 'assets/favicon.svg', tag: 'quickqueue' }); } catch (e) { /* ignore */ }
    }
  }
  function checkAlerts() {
    const t = myToken(); if (!t) return;
    if (t.status === 'serving' && !t.notifiedTurn) {
      t.notifiedTurn = true; save();
      alertUser("It's your turn", `Token #${t.number} — please proceed to ${t.service}.`, [300, 120, 300, 120, 600], '🎉', 'success');
    } else if (t.status === 'waiting' && !t.notifiedNear && state.settings.notifyOn) {
      const a = aheadOf(t);
      if (a <= state.settings.notifyAt) {
        t.notifiedNear = true; save();
        alertUser('Almost your turn', a === 0 ? "You're next. Please head over now." : `${plural(a, 'person')} ahead of you. Please head over.`, [200, 100, 200], '⏰', 'warn');
      }
    }
  }

  /* ================= UI helpers ================= */
  const icon = path => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;

  function toast({ icon: ic = '🔔', title, msg = '', kind = '', ttl = 4200 }) {
    const el = document.createElement('div');
    el.className = 'toast ' + kind; el.setAttribute('role', 'status');
    el.innerHTML = `<div class="ic">${ic}</div><div><b>${esc(title)}</b>${msg ? `<span>${esc(msg)}</span>` : ''}</div>`;
    const box = $('#toasts'); box.prepend(el);
    while (box.children.length > 3) box.lastElementChild.remove();
    const kill = () => { el.classList.add('out'); setTimeout(() => el.remove(), 350); };
    el.addEventListener('click', kill);
    setTimeout(kill, ttl);
  }

  function openSheet(html, onClose) {
    closeSheet(true);
    const root = $('#sheet-root');
    root.innerHTML = `<div class="sheet-backdrop" data-action="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grabber"></div>${html}</div>`;
    sheetState.onClose = onClose || null;
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open')));
    const f = $('.sheet button, .sheet input', root); if (f) setTimeout(() => f.focus({ preventScroll: true }), 120);
  }
  function closeSheet(immediate) {
    const root = $('#sheet-root');
    if (!root.firstChild) return;
    root.classList.remove('open');
    const cb = sheetState.onClose; sheetState.onClose = null;
    const res = sheetState.resolve; sheetState.resolve = null;
    if (cb) cb(); if (res) res(false);
    if (immediate) root.innerHTML = ''; else setTimeout(() => { if (!root.classList.contains('open')) root.innerHTML = ''; }, 420);
  }
  function confirmSheet({ icon: ic, title, msg, ok = 'OK', danger = false }) {
    return new Promise(resolve => {
      openSheet(`<div class="icon-big">${ic || '❓'}</div><h2>${esc(title)}</h2><p class="msg">${esc(msg)}</p>
        <div class="btn-row"><button class="btn gray" data-action="close-sheet">Cancel</button><button class="btn ${danger ? 'danger' : ''}" data-action="confirm-yes">${esc(ok)}</button></div>`);
      sheetState.resolve = resolve;
    });
  }

  /* ================= Views ================= */
  function passHTML(t) {
    const ended = ['done', 'noshow', 'left'].includes(t.status);
    const cls = t.status === 'serving' ? 'turn' : ended ? 'ended' : t.priority !== 'normal' ? t.priority : '';
    const C = 2 * Math.PI * 56;
    let status, progress, ringTxt, facts = '', actions = '';
    const s = serving();
    if (t.status === 'waiting') {
      const a = aheadOf(t), eta = etaFor(t), p = etaParts(eta);
      status = a === 0 ? "You're next" : `${plural(a, 'person')} ahead`;
      progress = t.aheadAtJoin > 0 ? clamp(1 - a / t.aheadAtJoin, 0.04, 1) : 0.96;
      ringTxt = `<b>${p.v}</b><span>${p.u}</span>`;
      facts = `<div class="f"><span>Estimated call</span><b>${clock(Date.now() + eta * 60000)}</b></div>
        <div class="f"><span>Position</span><b>${a + 1} of ${waiting().length}</b></div>
        <div class="f"><span>Now serving</span><b>${s ? '#' + s.number : '—'}</b></div>`;
      actions = `<button class="btn light" data-action="nav" data-view="queue">View live queue</button><button class="btn light" data-action="skip">Skip one place</button><button class="btn light" data-action="download-qr">Save QR</button><button class="btn light" data-action="leave">Leave queue</button>`;
    } else if (t.status === 'serving') {
      status = 'Your turn — please proceed'; progress = 1; ringTxt = '<b>Go</b><span>now</span>';
      facts = `<div class="f"><span>Desk</span><b>${esc(t.service)}</b></div><div class="f"><span>Called at</span><b>${clock(t.calledAt)}</b></div><div class="f"><span>Group</span><b>${plural(t.groupSize, 'person')}</b></div>`;
      actions = `<button class="btn light" data-action="nav" data-view="queue">View live queue</button><button class="btn light" data-action="download-qr">Save QR</button>`;
    } else {
      status = { done: 'Completed', noshow: 'Missed — marked no-show', left: 'Cancelled' }[t.status]; progress = 1;
      ringTxt = `<b>${t.status === 'done' ? '✓' : '–'}</b><span>${t.status === 'done' ? 'done' : 'ended'}</span>`;
      facts = `<div class="f"><span>Joined</span><b>${clock(t.createdAt)}</b></div><div class="f"><span>Waited</span><b>${t.calledAt ? fmtMin((t.calledAt - t.createdAt) / 60000) : '—'}</b></div>`;
      actions = `<button class="btn light" data-action="new-ticket">Get a new token</button>`;
    }
    return `<article class="pass ${cls}" aria-label="Your token">
      <div class="pass-top"><span class="chip">${esc(t.service)}</span><span class="status">${esc(status)}</span></div>
      <div class="pass-main">
        <div><p class="label">Token</p><div class="big-num">${t.number}</div>
          <p class="who">${esc(t.name || 'Guest')} · ${plural(t.groupSize, 'person')}${t.priority !== 'normal' ? ' · ' + prioLabel(t.priority) : ''}</p></div>
        <div class="ring"><svg viewBox="0 0 132 132"><circle class="bg" cx="66" cy="66" r="56" fill="none" stroke-width="10"/><circle class="fg" cx="66" cy="66" r="56" fill="none" stroke-width="10" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - progress)).toFixed(1)}"/></svg><div class="ring-txt">${ringTxt}</div></div>
      </div>
      <div class="pass-sep"></div>
      <div class="pass-bottom"><div class="qr-wrap"><div class="qr-tile" id="qr-tile" aria-label="Token QR code"></div><span class="qr-caption">${t.status === 'serving' ? 'Show this code at the desk now.' : t.status === 'waiting' ? 'Keep this code ready to show when called.' : 'Token QR code'}</span></div><div class="pass-facts">${facts}</div></div>
      <div class="pass-actions">${actions}</div>
    </article>`;
  }

  function prefsHTML() {
    const s = state.settings;
    return `<div class="card"><div class="card-head"><h2>Alerts</h2></div>
      <div class="list">
        <div class="row"><div><span class="row-title">Silent mode</span><span class="row-sub">Vibrate &amp; flash instead of sound</span></div><input class="switch" type="checkbox" data-setting="silent" aria-label="Silent mode" ${s.silent ? 'checked' : ''}></div>
        <div class="row"><div><span class="row-title">Voice announcements</span><span class="row-sub">Spoken updates when tokens are called</span></div><input class="switch" type="checkbox" data-setting="voice" aria-label="Voice announcements" ${s.voice && !s.silent ? 'checked' : ''} ${s.silent ? 'disabled' : ''}></div>
        <div class="row"><div><span class="row-title">Near-turn alert</span><span class="row-sub">Notify when this many are ahead</span></div>
          <div class="stepper"><button data-action="step" data-target="settings.notifyAt" data-d="-1" aria-label="Fewer">−</button><output>${s.notifyAt}</output><button data-action="step" data-target="settings.notifyAt" data-d="1" aria-label="More">+</button></div></div>
        <div class="row"><div><span class="row-title">Browser notifications</span><span class="row-sub">Show alerts if you switch tabs</span></div><input class="switch" type="checkbox" data-setting="sysNotif" aria-label="Browser notifications" ${s.sysNotif ? 'checked' : ''}></div>
      </div></div>`;
  }

  function nowServingMini() {
    const s = serving();
    return `<div class="card center"><p class="section-label" style="margin-left:0">Now serving</p>
      <div class="num" style="font-size:64px;font-weight:700;letter-spacing:-.04em;line-height:1.1">${s ? '#' + s.number : '—'}</div>
      <p class="sub">${plural(waiting().length, 'person')} waiting · avg ${fmtMin(avgMin())}</p></div>`;
  }

  function ticketView() {
    const t = myToken();
    if (t) {
      return `<div class="view-head"><p class="eyebrow">Your token</p><h1 class="title">${t.status === 'serving' ? "It's your turn." : t.status === 'waiting' ? 'Your token is ready.' : 'Your queue visit is complete.'}</h1>
        <p class="sub">${t.status === 'waiting' ? 'Your place and wait estimate update automatically. Keep this page open for alerts.' : t.status === 'serving' ? 'Show your QR code at the desk now.' : 'Your ticket is closed. Join the queue again whenever you’re ready.'}</p></div>
        <div class="grid2"><div>${passHTML(t)}</div><div class="stack">${nowServingMini()}${prefsHTML()}</div></div>`;
    }
    const d = draft;
    const pw = previewWait(d.priority, d.groupSize);
    return `<section class="hero"><p class="eyebrow">QuickQueue</p><h1>Join the queue.<br><span class="grad">Know when to go.</span></h1>
      <p class="lead">Choose a service to get your token. Follow your estimated wait, then show your QR code when it’s your turn.</p></section>
      <div class="live-banner"><span>Now serving <b>${serving() ? '#' + serving().number : '—'}</b></span><span><b>${waiting().length}</b> waiting</span><span>Estimated wait <b>~${fmtMin(pw)}</b></span></div>
      <div class="grid2">
        <form class="card" id="join-form" autocomplete="off"><div class="card-head"><h2>Join the queue</h2></div>
          <p class="form-intro">Tell us what you need and we’ll create your digital token.</p>
          <div class="list join-fields">
            <div class="row field-row"><label for="f-service">Choose a service</label><select id="f-service" data-draft="draft.service">${SERVICES.map(s => `<option ${s === d.service ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
            <div class="row field-row"><label for="f-name">Your name <span class="optional">(optional)</span></label><input id="f-name" type="text" maxlength="40" inputmode="text" autocomplete="name" autocapitalize="words" placeholder="Type your name here" value="${esc(d.name)}" data-draft="draft.name"></div>
            <div class="row group-row"><div><span class="row-title">People in your group</span><span class="row-sub">Include yourself</span></div><div class="stepper"><button type="button" data-action="step" data-target="draft.groupSize" data-d="-1" aria-label="Decrease">−</button><output>${d.groupSize}</output><button type="button" data-action="step" data-target="draft.groupSize" data-d="1" aria-label="Increase">+</button></div></div>
          </div>
          <div class="mt"><div class="segmented" role="group" aria-label="Priority (optional)">${['normal', 'vip', 'emergency'].map(p => `<button type="button" data-action="prio" data-target="draft" data-val="${p}" aria-pressed="${d.priority === p}">${prioLabel(p)}</button>`).join('')}</div>
            <p class="hint">${{ normal: 'Standard order: first come, first served.', vip: 'VIP tokens go ahead of standard tokens.', emergency: 'For urgent cases only; served first.' }[d.priority]}</p></div>
          <button class="btn block mt-l" type="submit">Get my token</button>
        </form>
        <div class="stack">${prefsHTML()}
          <div class="card"><h2>What happens next?</h2><ol class="steps">
            <li><span>1</span><div><b>Get your token</b><small>Choose the service you need.</small></div></li>
            <li><span>2</span><div><b>Track your place</b><small>Your wait estimate updates as the queue moves.</small></div></li>
            <li><span>3</span><div><b>Show your QR code</b><small>Go to the desk when it’s your turn.</small></div></li>
          </ol></div>
        </div>
      </div>`;
  }

  function queueView() {
    const s = serving(), w = waiting(), mine = state.myId;
    const recent = state.tokens.filter(t => t.status === 'done' || t.status === 'noshow').sort((a, b) => b.doneAt - a.doneAt).slice(0, 5);
    return `<div class="view-head"><p class="eyebrow">${esc(state.settings.desk)}</p><h1 class="title">Queue status</h1><p class="sub">See who’s being served and who’s next. Wait estimates can change as the queue moves.</p></div>
      <div class="card serving ${s ? '' : 'idle'}"><p class="section-label" style="margin-left:0">Now serving</p>
        <div class="num">${s ? s.number : '—'}</div>
        <p class="meta">${s ? esc((s.name || 'Guest') + ' · ' + s.service) : 'Waiting for staff to call the next token'}</p>
        ${s ? `<span class="timer" data-live="elapsed" data-since="${s.calledAt}">${mmss(Date.now() - s.calledAt)}</span>` : ''}</div>
      <div class="grid3 mt-l"><div class="stat"><div class="k">Tokens waiting</div><div class="v">${w.length}</div><div class="n">${plural(w.reduce((n, t) => n + t.groupSize, 0), 'person')} in total</div></div>
        <div class="stat"><div class="k">Avg service time</div><div class="v">${Math.round(avgMin() * 10) / 10}<small> min</small></div><div class="n">${state.learned.samples ? 'Learned from ' + plural(state.learned.samples, 'visit') : 'Using your default'}</div></div>
        <div class="stat"><div class="k">Estimated queue finish</div><div class="v">${w.length || s ? clock(Date.now() + totalClearTime() * 60000) : '—'}</div><div class="n">${w.length || s ? 'About ' + fmtMin(totalClearTime()) + ' from now' : 'Nobody waiting'}</div></div></div>
      <p class="section-label mt-l">Up next</p>
      <div class="list card" style="padding:0">${w.length ? w.map((t, i) => `<div class="qrow ${t.id === mine ? 'mine' : ''}"><div class="pos ${t.priority}">${t.number}</div>
        <div class="main"><b>${esc(t.name || 'Guest')} ${t.id === mine ? '<span class="badge you">You</span>' : ''} ${t.priority !== 'normal' ? `<span class="badge ${t.priority}">${prioLabel(t.priority)}</span>` : ''}</b><span>${esc(t.service)} · ${plural(t.groupSize, 'person')}</span></div>
        <div class="end">${i === 0 ? 'Next' : '~' + fmtMin(etaFor(t))}</div></div>`).join('') : '<div class="empty"><span class="emoji">☕️</span>No one is waiting. Enjoy the calm.</div>'}</div>
      ${recent.length ? `<p class="section-label mt-l">Recently finished</p><div class="list card" style="padding:0">${recent.map(t => `<div class="qrow"><div class="pos" style="background:rgba(120,120,128,.16);color:var(--muted)">${t.number}</div><div class="main"><b>${esc(t.name || 'Guest')}</b><span>${t.status === 'done' ? 'Completed' : 'Missed turn'} · ${clock(t.doneAt)}</span></div><div class="end">${t.status === 'done' ? '<span class="badge ok">Done</span>' : '<span class="badge">Missed</span>'}</div></div>`).join('')}</div>` : ''}`;
  }

  function staffView() {
    const s = serving(), st = state.settings;
    return `<div class="view-head"><p class="eyebrow">Staff console</p><h1 class="title">Run the desk</h1><p class="sub">Call the next person, select a ticket from the list, or add a walk-in.</p></div>
      <div class="grid2"><div class="stack">
        <div class="card"><div class="card-head"><h2>Now serving</h2>${s ? `<span class="badge ok">Live</span>` : ''}</div>
          <div class="center" style="padding:6px 0 18px"><div style="font-size:84px;font-weight:700;letter-spacing:-.05em;line-height:1;${s ? '' : 'color:var(--muted);opacity:.5'}">${s ? s.number : '—'}</div>
          <p class="sub">${s ? esc((s.name || 'Guest') + ' · ' + plural(s.groupSize, 'person') + (s.priority !== 'normal' ? ' · ' + prioLabel(s.priority) : '')) : plural(waiting().length, 'person') + ' waiting'}</p>
          ${s ? `<span class="timer badge" style="font-size:14px;margin-top:10px" data-live="elapsed" data-since="${s.calledAt}">${mmss(Date.now() - s.calledAt)}</span>` : ''}</div>
          <button class="btn block green" data-action="call-next">${s ? 'Finish &amp; call next' : 'Call next'}</button>
          <div class="btn-row mt-s"><button class="btn gray sm" data-action="recall" ${s ? '' : 'disabled'}>Call again</button><button class="btn gray sm" data-action="finish" ${s ? '' : 'disabled'}>Complete</button><button class="btn danger sm" data-action="noshow" ${s ? '' : 'disabled'}>Mark no-show</button></div></div>
        <div class="card"><div class="card-head"><h2>Waiting list</h2><span class="badge">${waiting().length}</span></div>
          ${waiting().length ? `<div class="list wl">${waiting().slice(0, 8).map((t, i) => `<div class="wl-row"><div class="pos ${t.priority}">${t.number}</div>
            <div class="main"><b>${esc(t.name || 'Guest')}${t.priority !== 'normal' ? ` <span class="badge ${t.priority}">${prioLabel(t.priority)}</span>` : ''}</b><span>${plural(t.groupSize, 'person')} · ${i === 0 ? 'next up' : '~' + fmtMin(etaFor(t))}</span></div>
            <button class="btn tinted sm" data-action="call-token" data-id="${t.id}" aria-label="Call token ${t.number}">Call</button>
            <button class="btn gray sm" data-action="remove-token" data-id="${t.id}" aria-label="Remove token ${t.number}">✕</button></div>`).join('')}${waiting().length > 8 ? `<p class="hint">+ ${waiting().length - 8} more in Queue</p>` : ''}</div>` : '<div class="empty" style="padding:22px 0 8px"><span class="emoji">☕️</span>No one is waiting.</div>'}
          <p class="hint kbd-hint">Shortcut: press <kbd>N</kbd> to call the next token.</p></div>
        <div class="card"><div class="card-head"><h2>Check a token</h2></div>
          <form id="validate-form" autocomplete="off"><div class="list"><div class="row"><label for="v-in">Token number or QR</label><input id="v-in" type="text" placeholder="e.g. 12 or paste QR contents"></div></div>
          <div class="btn-row mt"><button class="btn tinted" type="submit">Check token</button><button class="btn gray" type="button" data-action="scan">Scan QR</button></div></form></div>
      </div><div class="stack">
        <form class="card" id="walk-form" autocomplete="off"><div class="card-head"><h2>Add walk-in</h2></div>
          <div class="list"><div class="row"><label for="w-name">Name <span class="optional">(optional)</span></label><input id="w-name" type="text" maxlength="40" placeholder="Guest name" value="${esc(walk.name)}" data-draft="walk.name"></div>
            <div class="row"><div><span class="row-title">People in group</span><span class="row-sub">Include the guest</span></div><div class="stepper"><button type="button" data-action="step" data-target="walk.groupSize" data-d="-1" aria-label="Decrease">−</button><output>${walk.groupSize}</output><button type="button" data-action="step" data-target="walk.groupSize" data-d="1" aria-label="Increase">+</button></div></div></div>
          <p class="section-label mt-s" style="margin-left:0">Priority</p>
          <div class="segmented" role="group" aria-label="Walk-in priority">${['normal', 'vip', 'emergency'].map(p => `<button type="button" data-action="prio" data-target="walk" data-val="${p}" aria-pressed="${walk.priority === p}">${prioLabel(p)}</button>`).join('')}</div>
          <p class="hint">${{ normal: 'Standard order: first come, first served.', vip: 'VIP guests go ahead of standard tokens.', emergency: 'Use only for urgent cases; called first.' }[walk.priority]}</p>
          <button class="btn block mt" type="submit">Issue token</button></form>
        <div class="card"><div class="card-head"><h2>Desk settings</h2></div><div class="list">
          <div class="row"><label for="s-desk">Service desk</label><select id="s-desk" data-draft="settings.desk">${SERVICES.map(x => `<option ${x === st.desk ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
          <div class="row"><div><span class="row-title">Default service time</span><span class="row-sub">Starting point for the smart ETA</span></div><div class="stepper"><button data-action="step" data-target="settings.baseAvg" data-d="-1" aria-label="Decrease">−</button><output>${st.baseAvg}m</output><button data-action="step" data-target="settings.baseAvg" data-d="1" aria-label="Increase">+</button></div></div></div>
          <p class="hint">The ETA learns from real service times (visits of 1 minute or longer) and blends them with this default.</p>
          <div class="btn-row mt"><button class="btn tinted" data-action="demo">Add demo guests</button><button class="btn danger" data-action="reset">Reset queue</button></div></div>
      </div></div>`;
  }

  function playView() {
    let body;
    if (!quiz) {
      body = `<div class="center" style="padding:10px 0 6px"><div class="icon-big" style="font-size:34px;width:72px;height:72px;margin:0 auto 14px;border-radius:20px;background:var(--card-2);display:grid;place-items:center">🧠</div>
        <h2>Waiting-room quiz</h2><p class="sub">5 quick questions. Earn 1 coin per correct answer, plus 2 bonus coins for a perfect round.</p></div>
        <button class="btn block mt" data-action="quiz-start">Start quiz</button>`;
    } else if (quiz.done) {
      const reward = quiz.score + (quiz.score === quiz.qs.length ? 2 : 0);
      body = `<div class="center"><p class="eyebrow">Round complete</p><div class="score-big">${quiz.score}/${quiz.qs.length}</div>
        <p class="sub">${quiz.score === quiz.qs.length ? 'Perfect round! 🎉' : quiz.score >= 3 ? 'Nice work!' : 'Good effort — try again.'}</p>
        <p class="mt" style="font-size:20px;font-weight:600">+${reward} coins 🪙</p></div>
        <div class="btn-row mt-l"><button class="btn" data-action="quiz-start">Play again</button><button class="btn gray" data-action="quiz-quit">Done</button></div>`;
    } else {
      const q = quiz.qs[quiz.i];
      body = `<div class="progress"><i style="width:${(quiz.i + (quiz.locked ? 1 : 0)) / quiz.qs.length * 100}%"></i></div>
        <p class="section-label" style="margin-left:0">Question ${quiz.i + 1} of ${quiz.qs.length}</p><p class="q-text">${esc(q.q)}</p>
        <div class="opts">${q.o.map((o, i) => `<button class="opt ${quiz.locked ? (i === q.c ? 'right' : i === quiz.pick ? 'wrong' : '') : ''}" data-action="quiz-answer" data-i="${i}" ${quiz.locked ? 'disabled' : ''}><span>${esc(o)}</span>${quiz.locked && i === q.c ? '✓' : quiz.locked && i === quiz.pick ? '✕' : ''}</button>`).join('')}</div>
        <button class="link mt" data-action="quiz-quit">End quiz</button>`;
    }
    const t = myToken(); const canSkip = t && t.status === 'waiting';
    const rewardHint = !t ? 'Get a token before redeeming coins.'
      : t.status === 'serving' ? 'Your turn has started. You can redeem coins only while waiting.'
        : t.status !== 'waiting' ? 'This token has ended. Join the queue again to use coins.'
          : state.coins < SKIP_COST ? `Earn ${SKIP_COST - state.coins} more ${SKIP_COST - state.coins === 1 ? 'coin' : 'coins'} to redeem.`
            : `This will move token #${t.number} up one place.`;
    return `<div class="view-head"><p class="eyebrow">Make the wait fun</p><h1 class="title">Earn rewards</h1><p class="sub">Answer 5 quick questions to earn coins. Spend ${SKIP_COST} coins to move your waiting token up one place.</p></div>
      <div class="grid2"><div class="card">${body}</div><div class="stack">
        <div class="card center"><p class="section-label" style="margin-left:0">Your coins</p><div class="coin"><i></i>${state.coins}</div></div>
        <div class="card"><div class="card-head"><h2>Rewards</h2></div><div class="list"><div class="row"><div><span class="row-title">Skip one place</span><span class="row-sub">${SKIP_COST} coins · cannot pass VIP or Emergency tokens</span></div>
          <button class="btn sm" data-action="skip" ${canSkip && state.coins >= SKIP_COST ? '' : 'disabled'}>Redeem</button></div></div>
          <p class="hint">${esc(rewardHint)}</p></div>
      </div></div>`;
  }

  function insightsView() {
    const waited = state.tokens.filter(t => t.calledAt).map(t => (t.calledAt - t.createdAt) / 60000);
    const avgWait = waited.length ? waited.reduce((a, b) => a + b, 0) / waited.length : null;
    return `<div class="view-head"><p class="eyebrow">Your queue records</p><h1 class="title">Activity &amp; data</h1><p class="sub">Review queue totals and recent actions, or manage a backup of this browser’s data.</p></div>
      <div class="grid4"><div class="stat"><div class="k">Tokens issued</div><div class="v">${state.nextNumber - 1}</div></div>
      <div class="stat"><div class="k">Completed</div><div class="v">${state.stats.served}</div><div class="n">${plural(state.stats.noShow, 'missed turn')}</div></div>
      <div class="stat"><div class="k">Average time waiting</div><div class="v">${avgWait == null ? '—' : Math.round(avgWait * 10) / 10}<small>${avgWait == null ? '' : ' min'}</small></div></div>
        <div class="stat"><div class="k">Paper slips saved</div><div class="v">${state.stats.paperSaved} 🌱</div><div class="n">Digital tokens only</div></div></div>
      <div class="grid2 mt-l"><div><p class="section-label">Recent actions</p><div class="card list" style="padding:0"><div class="log">${state.log.length ? state.log.slice(0, 20).map(l => `<div class="log-item"><time>${clock(l.t)}</time><span>${esc(l.m)}</span></div>`).join('') : '<div class="empty">No activity yet. Queue actions will appear here.</div>'}</div></div></div>
        <div class="stack"><div class="card"><div class="card-head"><h2>Back up or clear your data</h2></div><p class="sub">Your queue is saved only in this browser. Download a backup before moving or clearing it.</p><div class="btn-row mt" style="flex-direction:column"><button class="btn tinted" data-action="export">Download backup</button><button class="btn tinted" data-action="copy">Copy queue summary</button><button class="btn gray" data-action="import">Restore from backup</button><button class="btn danger" data-action="clear">Erase all local data</button></div>
        <p class="hint">Your data stays on this device and is not sent to a server.</p></div></div></div>`;
  }

  const RENDER = { ticket: ticketView, queue: queueView, staff: staffView, play: playView, insights: insightsView };

  function renderNav() {
    const seg = VIEWS.map(v => `<button data-action="nav" data-view="${v.id}" ${v.id === view ? 'aria-current="page"' : ''}>${icon(v.icon)}<span>${v.label}</span></button>`).join('');
    const tab = VIEWS.map(v => `<button data-action="nav" data-view="${v.id}" ${v.id === view ? 'aria-current="page"' : ''}>${icon(v.icon)}<span>${v.label}</span></button>`).join('');
    const a = $('#seg-nav'), b = $('#tabbar');
    if (a.dataset.v !== view) { a.innerHTML = seg; a.dataset.v = view; }
    if (b.dataset.v !== view) { b.innerHTML = tab; b.dataset.v = view; }
    const s = serving();
    $('#live-pill').innerHTML = `<span class="live-dot"></span><span>${s ? 'Serving #' + s.number : 'No one being served'} · ${waiting().length} waiting</span>`;
  }

  function drawQR() {
    const t = myToken(), tile = $('#qr-tile');
    if (!t || !tile || typeof QRCode === 'undefined') return;
    const canvas = document.createElement('canvas');
    QRCode.toCanvas(canvas, qrPayload(t), { width: 252, margin: 0, errorCorrectionLevel: 'M', color: { dark: '#1d1d1f', light: '#ffffff' } }, err => { if (!err) tile.appendChild(canvas); });
  }

  function render() {
    const app = $('#app');
    const changed = lastView !== view; lastView = view;
    renderNav();
    app.innerHTML = `<div class="view ${changed ? '' : 'still'}">${RENDER[view]()}</div>`;
    document.title = (view === 'ticket' ? 'QuickQueue' : VIEWS.find(v => v.id === view).label + ' · QuickQueue');
    drawQR();
  }

  /* ================= Quiz ================= */
  function mathQ() {
    const a = 12 + Math.floor(Math.random() * 38), b = 12 + Math.floor(Math.random() * 38), c = a + b;
    const set = new Set([c]); while (set.size < 4) set.add(c + (Math.floor(Math.random() * 19) - 9) || c + 11);
    const o = shuffle([...set]);
    return { q: `What is ${a} + ${b}?`, o: o.map(String), c: o.indexOf(c) };
  }
  function shuffled(q) { const idx = shuffle(q.o.map((_, i) => i)); return { q: q.q, o: idx.map(i => q.o[i]), c: idx.indexOf(q.c) }; }
  function startQuiz() {
    quiz = { qs: shuffle([...shuffle(BANK).slice(0, 4).map(shuffled), mathQ()]), i: 0, score: 0, locked: false, pick: null, done: false };
    render();
  }
  function answerQuiz(i) {
    if (!quiz || quiz.locked || quiz.done) return;
    quiz.locked = true; quiz.pick = i;
    if (i === quiz.qs[quiz.i].c) quiz.score++;
    render();
    setTimeout(() => {
      if (!quiz) return;
      if (quiz.i + 1 >= quiz.qs.length) {
        const reward = quiz.score + (quiz.score === quiz.qs.length ? 2 : 0);
        state.coins += reward; quiz.done = true;
        addLog(`Quiz finished: ${quiz.score}/${quiz.qs.length} (+${reward} coins)`);
        commit();
      } else { quiz.i++; quiz.locked = false; quiz.pick = null; render(); }
    }, 950);
  }

  /* ================= Staff tools ================= */
  function validate(input) {
    const s = String(input || '').trim();
    if (!s) return toast({ icon: '⌨️', title: 'Enter a token number', msg: 'Or paste the QR data.', kind: 'warn' });
    let tok = null, tampered = false, recognised = false;
    try {
      const p = JSON.parse(s);
      if (p && p.app === 'quickqueue') {
        recognised = true;
        tok = state.tokens.find(t => t.id === p.id) || null;
        if (tok && (p.sig !== sig(tok) || p.number !== tok.number || p.service !== tok.service || p.name !== tok.name || p.ts !== tok.createdAt)) tampered = true;
      }
    } catch (e) { /* not JSON */ }
    if (!recognised) { const n = parseInt(s.replace(/\D/g, ''), 10); if (n) tok = state.tokens.find(t => t.number === n) || null; }
    let ic, title, msg;
    if (!tok) { ic = '❌'; title = 'Token not found'; msg = 'This token isn’t in the current queue.'; }
    else if (tampered) { ic = '⚠️'; title = 'Invalid QR'; msg = 'The signature doesn’t match. This code may have been altered.'; }
    else {
      const label = { waiting: 'Waiting in queue', serving: 'Being served now', done: 'Already served', noshow: 'Marked no-show', left: 'Cancelled by guest' }[tok.status];
      ic = tok.status === 'waiting' || tok.status === 'serving' ? '✅' : 'ℹ️'; title = `Token #${tok.number} is valid`;
      msg = `${tok.name || 'Guest'} · ${tok.service} · ${label}${tok.status === 'waiting' ? ' · position ' + (aheadOf(tok) + 1) : ''}`;
    }
    openSheet(`<div class="icon-big">${ic}</div><h2>${esc(title)}</h2><p class="msg">${esc(msg)}</p><button class="btn block" data-action="close-sheet">Done</button>`);
  }

  async function scanQR() {
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
      return toast({ icon: '📷', title: 'Camera scan unavailable', msg: 'This browser can’t scan QR codes. Paste the QR data or type the token number instead.', kind: 'warn', ttl: 6000 });
    let stream, stop = false;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
    catch (e) { return toast({ icon: '📷', title: 'Camera permission needed', msg: 'Allow camera access to scan tokens.', kind: 'warn' }); }
    const cleanup = () => { stop = true; stream.getTracks().forEach(t => t.stop()); };
    openSheet(`<h2>Scan token</h2><p class="msg">Point the camera at the guest’s QR code.</p><video id="scan-video" playsinline muted></video><button class="btn block gray" data-action="close-sheet">Cancel</button>`, cleanup);
    const video = $('#scan-video'); video.srcObject = stream;
    try { await video.play(); }
    catch (e) {
      closeSheet(true);
      return toast({ icon: '📷', title: 'Could not start camera', msg: 'Check camera access and try again.', kind: 'warn' });
    }
    let det;
    try { det = new BarcodeDetector({ formats: ['qr_code'] }); }
    catch (e) {
      closeSheet(true);
      return toast({ icon: '📷', title: 'QR scanning unavailable', msg: 'Type the token number or paste its QR data instead.', kind: 'warn' });
    }
    const loop = async () => {
      if (stop) return;
      try { const r = await det.detect(video); if (r.length) { const v = r[0].rawValue; closeSheet(true); setTimeout(() => validate(v), 80); return; } } catch (e) { /* keep trying */ }
      setTimeout(loop, 300);
    };
    loop();
  }

  /* ================= Data tools ================= */
  function download(name, text, type = 'application/json') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function importData() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const data = JSON.parse(r.result);
          if (Array.isArray(data)) { // legacy v1 export: plain token array
            const d = defaults();
            d.tokens = data.map(t => ({ id: t.id || uid(), number: t.number, service: t.service || SERVICES[0], name: t.name || '', groupSize: t.groupSize || 1, priority: t.priority || 'normal', status: t.served ? 'done' : 'waiting', createdAt: Date.parse(t.createdAt) || Date.now(), calledAt: t.served ? Date.now() : null, doneAt: t.served ? Date.now() : null, aheadAtJoin: 0, skips: 0, notifiedNear: true, notifiedTurn: true }));
            d.nextNumber = Math.max(0, ...d.tokens.map(t => Number(t.number) || 0)) + 1; state = normalizeState(d);
          } else if (data && data.v === 2 && Array.isArray(data.tokens)) state = normalizeState(data);
          else throw new Error('bad');
          quiz = null; addLog('Data imported'); commit();
          toast({ icon: '📥', title: 'Import complete', msg: plural(state.tokens.length, 'token') + ' loaded.', kind: 'success' });
        } catch (e) { toast({ icon: '⚠️', title: 'Couldn’t import that file', msg: 'Use a JSON file exported from QuickQueue.', kind: 'error' }); }
      };
      r.onerror = () => toast({ icon: '⚠️', title: 'Could not read that file', msg: 'Try selecting the JSON export again.', kind: 'error' });
      r.readAsText(f);
    };
    inp.click();
  }
  function queueText() {
    const w = waiting(); const s = serving();
    return [`QuickQueue — ${state.settings.desk}`, s ? `Now serving: #${s.number} ${s.name || ''}`.trim() : 'Now serving: —', `Waiting: ${w.length}`, ...w.map((t, i) => `${i + 1}. #${t.number} ${t.name || 'Guest'} (${plural(t.groupSize, 'person')}${t.priority !== 'normal' ? ', ' + prioLabel(t.priority) : ''}) ~${fmtMin(etaFor(t))}`)].join('\n');
  }

  /* ================= Events ================= */
  function pathGet(path) { const [o, k] = path.split('.'); return { obj: ({ draft, walk, settings: state.settings })[o], key: k }; }
  const LIMITS = { groupSize: [1, 10], notifyAt: [1, 5], baseAvg: [1, 60] };

  const actions = {
    nav: b => { location.hash = b.dataset.view; },
    step: b => {
      const { obj, key } = pathGet(b.dataset.target); const [lo, hi] = LIMITS[key];
      obj[key] = clamp((Number(obj[key]) || lo) + Number(b.dataset.d), lo, hi);
      if (b.dataset.target.startsWith('settings')) commit(); else render();
    },
    prio: b => { (b.dataset.target === 'walk' ? walk : draft).priority = b.dataset.val; render(); },
    skip: skipAhead,
    leave: leaveQueue,
    'new-ticket': () => { state.myId = null; commit(); },
    'download-qr': () => {
      const c = $('#qr-tile canvas'), t = myToken(); if (!c || !t) return;
      const out = document.createElement('canvas'); out.width = out.height = 400; const x = out.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 400); x.drawImage(c, 20, 20, 360, 360);
      const a = document.createElement('a'); a.href = out.toDataURL('image/png'); a.download = `quickqueue-token-${t.number}.png`; a.click();
    },
    'call-token': b => callSpecific(b.dataset.id),
    'remove-token': b => removeToken(b.dataset.id),
    'call-next': callNext, recall, finish: finishCurrent, noshow: markNoShow, scan: scanQR, demo: () => demoGuests(5),
    reset: async () => {
      if (!await confirmSheet({ icon: '🗑️', title: 'Reset the queue?', msg: 'All tokens will be removed and numbering restarts at 1. Coins and settings are kept.', ok: 'Reset queue', danger: true })) return;
      state.tokens = []; state.servingId = null; state.myId = null; state.nextNumber = 1; addLog('Queue reset'); commit();
      toast({ icon: '🧹', title: 'Queue reset', kind: 'success' });
    },
    'quiz-start': startQuiz,
    'quiz-answer': b => answerQuiz(Number(b.dataset.i)),
    'quiz-quit': () => { quiz = null; render(); },
    export: () => { download(`quickqueue-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state, null, 2)); toast({ icon: '📤', title: 'Exported', msg: 'JSON file downloaded.', kind: 'success' }); },
    copy: () => { (navigator.clipboard ? navigator.clipboard.writeText(queueText()) : Promise.reject()).then(() => toast({ icon: '📋', title: 'Queue copied', kind: 'success' })).catch(() => toast({ icon: '⚠️', title: 'Couldn’t copy', msg: 'Clipboard access was blocked.', kind: 'error' })); },
    import: importData,
    clear: async () => {
      if (!await confirmSheet({ icon: '⚠️', title: 'Erase all data?', msg: 'This removes every token, coin, log and setting from this browser.', ok: 'Erase everything', danger: true })) return;
      try { localStorage.removeItem(KEY); }
      catch (e) { return toast({ icon: '⚠️', title: 'Could not erase data', msg: 'Browser storage is unavailable. Try again in your browser settings.', kind: 'error' }); }
      state = defaults(); quiz = null; render(); toast({ icon: '🧼', title: 'All data erased', kind: 'success' });
    },
    'close-sheet': () => closeSheet(),
    'confirm-yes': () => { const r = sheetState.resolve; sheetState.resolve = null; closeSheet(); if (r) r(true); }
  };

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-action]'); if (!b || b.disabled) return;
    const fn = actions[b.dataset.action]; if (fn) fn(b, e);
  });

  document.addEventListener('input', e => {
    const el = e.target.closest('[data-draft]'); if (!el || el.tagName === 'SELECT') return;
    const { obj, key } = pathGet(el.dataset.draft); obj[key] = el.value;
  });
  document.addEventListener('change', async e => {
    const el = e.target;
    if (el.dataset && el.dataset.draft && el.tagName === 'SELECT') {
      const { obj, key } = pathGet(el.dataset.draft); obj[key] = el.value;
      if (el.dataset.draft.startsWith('settings')) commit(); else render();
    }
    if (el.dataset && el.dataset.setting) {
      const k = el.dataset.setting;
      if (k === 'sysNotif' && el.checked) {
        if (!('Notification' in window)) { el.checked = false; return toast({ icon: '🔕', title: 'Not supported', msg: 'This browser doesn’t support notifications.', kind: 'warn' }); }
        let p;
        try { p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission(); }
        catch (e) { p = 'denied'; }
        if (p !== 'granted') { el.checked = false; state.settings.sysNotif = false; return toast({ icon: '🔕', title: 'Permission denied', msg: 'Enable notifications in your browser settings.', kind: 'warn' }); }
      }
      state.settings[k] = el.checked;
      if (k === 'silent' && el.checked) { buzz(80); }
      commit();
    }
  });

  document.addEventListener('submit', e => {
    e.preventDefault();
    const id = e.target.id;
    if (id === 'join-form') {
      const cur = myToken();
      if (cur && (cur.status === 'waiting' || cur.status === 'serving')) return toast({ icon: 'ℹ️', title: 'You already have a token', msg: `Token #${cur.number} is active.`, kind: 'warn' });
      const tok = addToken({ service: draft.service, name: draft.name, groupSize: draft.groupSize, priority: draft.priority, mine: true });
      state.myId = tok.id; draft.name = ''; draft.groupSize = 1; draft.priority = 'normal';
      commit();
      toast({ icon: '🎟️', title: `Token #${tok.number} issued`, msg: aheadOf(tok) === 0 ? "You're next." : `About ${fmtMin(etaFor(tok))} to go.`, kind: 'success' });
    } else if (id === 'walk-form') {
      const tok = addToken({ service: state.settings.desk, name: walk.name, groupSize: walk.groupSize, priority: walk.priority });
      walk = { name: '', groupSize: 1, priority: 'normal' }; commit();
      toast({ icon: '🎟️', title: `Walk-in #${tok.number} added`, msg: prioLabel(tok.priority), kind: 'success' });
    } else if (id === 'validate-form') validate($('#v-in').value);
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') return closeSheet();
    const typing = /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test((document.activeElement || {}).tagName || '');
    if (e.key.toLowerCase() === 'n' && view === 'staff' && !typing && !e.metaKey && !e.ctrlKey && !$('#sheet-root').firstChild) callNext();
  });

  window.addEventListener('hashchange', () => {
    const v = location.hash.slice(1);
    if (VIEWS.some(x => x.id === v) && v !== view) { view = v; closeSheet(true); render(); window.scrollTo({ top: 0 }); $('#app').focus({ preventScroll: true }); }
  });
  window.addEventListener('storage', e => { if (e.key === KEY) { state = load(); render(); checkAlerts(); } });

  /* ================= Boot ================= */
  let tickCount = 0;
  setInterval(() => {
    tickCount++;
    document.querySelectorAll('[data-live="elapsed"]').forEach(el => { el.textContent = mmss(Date.now() - Number(el.dataset.since)); });
    const typing = document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (tickCount % 15 === 0 && !typing && !$('#sheet-root').firstChild && !(quiz && !quiz.done)) render();
    checkAlerts();
  }, 1000);

  render();
  checkAlerts();
})();
