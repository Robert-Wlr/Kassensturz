'use strict';

/* ---------- Kleine Helfer ---------- */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const norm = (s) => String(s ?? '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* egal */ } }
};

/* ---------- Datum: JJJJ-MM-TT, gerechnet in UTC. Monate als JJJJ-MM ---------- */
const DAY = 86400000;
const toDay = (iso) => Date.parse(iso + 'T00:00:00Z') / DAY;
const fromDay = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(toDay(s)) && fromDay(toDay(s)) === s;
const isMonth = (s) => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const today = () => { const d = new Date(); return fromDay(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };
const thisMonth = () => today().slice(0, 7);
const addMonths = (iso, count) => {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + count, 0)).getUTCDate();
  return fromDay(Date.UTC(y, m - 1 + count, Math.min(d, last)) / DAY);
};
const shiftMonth = (ym, n) => addMonths(ym + '-01', n).slice(0, 7);
const monthNo = (ym) => { const [y, m] = ym.split('-').map(Number); return y * 12 + m; };
const monthName = (ym, year = true) => new Date(ym + '-01T00:00:00Z').toLocaleDateString('de-DE', { month: 'long', year: year ? 'numeric' : undefined, timeZone: 'UTC' });
const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const german = (iso) => iso.split('-').reverse().join('.');
const longDate = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: iso.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric', timeZone: 'UTC' });
const daysTo = (iso) => toDay(iso) - toDay(today());
const inDays = (iso) => { const n = daysTo(iso); return n === 0 ? 'heute' : n === 1 ? 'morgen' : 'in ' + n + ' Tagen'; };

/* ---------- Geld: gespeichert in Cent ---------- */
const parseCents = (text) => {
  let t = String(text).replace(/[\s€]|EUR/g, '').replace(/−/g, '-');
  if (/^-?\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, '');
  t = t.replace(',', '.');
  return /^\d+(\.\d{0,2})?$/.test(t) ? Math.round(Number(t) * 100) : NaN;
};
const num = (cents) => (Math.round(cents) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace('-', '−');
const plain = (cents) => (cents / 100).toFixed(2).replace('.', ',');
const euro = (cents) => num(cents) + ' €';
const signed = (cents) => (cents > 0 ? '+' : '') + num(cents);
// Beträge stecken immer in .amt, damit der Diskret-Knopf sie unkenntlich machen kann
const amt = (text) => '<span class="amt">' + esc(text) + '</span>';

/* ---------- Datenmodell ---------- */
const TYPES = { in: { name: 'Einkünfte', one: 'Einkunft' }, fix: { name: 'Fixkosten', one: 'Fixkosten' }, abo: { name: 'Abos', one: 'Abo' }, save: { name: 'Zurückgelegt', one: 'Ansparung' } };
// Vorgaben. Die eigene Liste steht in DB.cats und lässt sich in den Einstellungen ändern.
const CATS = {
  in: ['Gehalt', 'Nebenjob', 'Familie und Staat', 'Kapital und Miete', 'Sonstiges'],
  fix: ['Wohnen', 'Energie', 'Versicherung', 'Mobilität', 'Internet und Telefon', 'Rate oder Kredit', 'Steuern und Gebühren', 'Spende', 'Sonstiges'],
  abo: ['Streaming', 'Software', 'Sport', 'Medien', 'Mitgliedschaft', 'Sonstiges'],
  save: ['ETF und Aktien', 'Tagesgeld', 'Altersvorsorge', 'Sparziel', 'Sonstiges']
};
const RHYTHMS = [['1m', 'monatlich'], ['3m', 'alle 3 Monate'], ['6m', 'halbjährlich'], ['12m', 'jährlich']];
const rhythmText = (x) => {
  const known = RHYTHMS.find(([k]) => k === x.every + x.unit);
  return known ? known[1] : 'alle ' + (x.every === 1 ? '' : x.every + ' ') + (x.unit === 'w' ? (x.every === 1 ? 'Woche' : 'Wochen') : 'Monate');
};
const isMonthly = (x) => x.every === 1 && x.unit === 'm';
const whole = (n, min, max, or) => Number.isInteger(n) && n >= min && n <= max ? n : or;
const date = (s) => isDate(s) ? s : '';
const MAX_MEMBERS = 12;
const catName = (s) => typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
const cleanItem = (x) => {
  if (!x || typeof x !== 'object' || !TYPES[x.type] || typeof x.name !== 'string' || !x.name.trim() || !Number.isInteger(x.cents) || x.cents <= 0) return null;
  const canShare = x.type === 'fix' || x.type === 'abo', ids = new Set(), pct = (p) => typeof p === 'number' && p >= 0 && p <= 100 ? p : null;
  // Beteiligte: c = fester Betrag, p = Prozent, beides leer = teilt sich den Rest gleichmäßig
  const shares = (canShare && Array.isArray(x.shares) ? x.shares : []).filter((s) => s && typeof s.id === 'string' && s.id && !ids.has(s.id) && ids.add(s.id)).slice(0, MAX_MEMBERS - 1).map((s) => ({ id: s.id.slice(0, 60), c: pct(s.p) === null ? whole(s.c, 0, 1e9, null) : null, p: pct(s.p) }));
  const members = canShare ? Math.max(shares.length + 1, whole(x.members, 1, MAX_MEMBERS, 1)) : 1;
  return {
    id: typeof x.id === 'string' && x.id ? x.id.slice(0, 40) : newId(), type: x.type, name: x.name.trim().slice(0, 60), cents: x.cents,
    every: whole(x.every, 1, 60, 1), unit: x.unit === 'w' ? 'w' : 'm', spread: x.spread === true, next: date(x.next), until: date(x.until),
    cat: catName(x.cat), counted: x.counted !== false, deduct: x.deduct !== false,
    members, own: members > 1 && pct(x.ownPct) === null ? whole(x.own, 0, 1e9, null) : null, ownPct: members > 1 ? pct(x.ownPct) : null, shares, payer: ids.has(x.payer) ? x.payer : 'me',
    // Namen aus Abostapel, Excel und älteren Versionen. adoptNames macht daraus Personen.
    names: (Array.isArray(x.names) ? x.names : []).slice(0, members - 1).map((n) => String(n ?? '').trim().slice(0, 40)),
    cancelled: x.cancelled === true, end: date(x.end), notice: whole(x.notice, 0, 999, 0), noticeUnit: ['d', 'w', 'm'].includes(x.noticeUnit) ? x.noticeUnit : 'm', renew: whole(x.renew, 0, 120, 1), lead: whole(x.lead, 1, 366, 14),
    mail: x.mail === true, trial: date(x.trial), checked: date(x.checked) || today(), seen: date(x.seen),
    goal: whole(x.goal, 0, 1e11, 0), saved: whole(x.saved, 0, 1e11, 0),
    history: (Array.isArray(x.history) ? x.history : []).filter((h) => h && isDate(h.date) && Number.isInteger(h.cents)).slice(-20).map((h) => ({ date: h.date, cents: h.cents })),
    key: typeof x.key === 'string' ? x.key.slice(0, 160) : '', sig: typeof x.sig === 'string' ? x.sig.slice(0, 80) : '', ref: typeof x.ref === 'string' ? x.ref.slice(0, 100) : '',
    // Aussehen aus Abostapel: wird hier nicht gezeigt, geht beim Austausch aber nicht verloren
    look: x.look && typeof x.look === 'object' ? { custom: x.look.custom, ownColor: x.look.ownColor, useBrand: x.look.useBrand, brand: x.look.brand, image: x.look.image, web: x.look.web, start: x.look.start, term: x.look.term } : null
  };
};
// in und out sind bereinigt: Was andere dir für geteilte Kosten überweisen (shared), ist schon von den Ausgaben abgezogen und zählt nicht als Eingang.
const cleanMonth = (m) => m && ['in', 'out', 'saved'].every((k) => Number.isInteger(m[k])) ? { in: m.in, out: m.out, saved: m.saved, shared: whole(m.shared, 0, 1e12, 0), n: whole(m.n, 0, 1e6, 0), partial: m.partial === true, hand: m.hand === true, ...(m.seen && typeof m.seen === 'object' ? { seen: Object.fromEntries(Object.entries(m.seen).filter(([k, v]) => /^[a-z0-9]{1,16}$/.test(k) && /^[bshiox]$/.test(v))), gaps: m.gaps === true } : {}) } : null;
// seen: Prüfziffern der verrechneten Buchungen und wie sie gezählt wurden. So kommt beim nächsten Einlesen nichts doppelt dazu.
// gaps: ein Monat aus einer älteren Version oder von Hand, bei dem die Prüfziffern nicht vollständig sind.
// Namen in Personen umwandeln. Die Kennung hängt am Namen, damit zwei Geräte dieselbe Person nicht doppelt anlegen.
const adoptNames = (items, people) => {
  items.forEach((x) => {
    x.names.filter(Boolean).forEach((name) => {
      let p = people.find((q) => norm(q.name) === norm(name));
      if (!p) { p = { id: 'p-' + norm(name).replace(/[^a-z0-9]+/g, '-'), name, exact: false, agreed: null }; if (people.some((q) => q.id === p.id)) p.id += '-' + (people.length + 1); people.push(p); }
      if (!x.shares.some((s) => s.id === p.id) && x.shares.length < x.members - 1) x.shares.push({ id: p.id, c: null, p: null });
    });
    x.names = [];
    x.shares = x.shares.filter((s) => people.some((p) => p.id === s.id));
    if (x.payer !== 'me' && !x.shares.some((s) => s.id === x.payer)) x.payer = 'me';
  });
};
const cleanDb = (d) => {
  const out = { v: 1, people: [], items: [], months: {}, rules: {}, ignored: [], mappings: {}, lock: 5, cats: Object.fromEntries(Object.entries(CATS).map(([t, l]) => [t, [...l]])), catAlias: {}, mail: null, biz: Biz.clean(null), out: Neutral.clean(null) };
  if (!d || typeof d !== 'object') return out;
  const seen = new Set();
  out.items = (Array.isArray(d.items) ? d.items : []).map(cleanItem).filter((x) => x && !seen.has(x.id) && seen.add(x.id));
  const ids = new Set();
  out.people = (Array.isArray(d.people) ? d.people : []).filter((p) => p && typeof p.id === 'string' && p.id && catName(p.name) && !ids.has(p.id) && ids.add(p.id)).map((p) => ({ id: p.id.slice(0, 60), name: catName(p.name), exact: p.exact === true, agreed: p.agreed && Number.isInteger(p.agreed.cents) && isDate(p.agreed.date) ? { cents: p.agreed.cents, date: p.agreed.date } : null }));
  adoptNames(out.items, out.people);
  Object.entries(d.months || {}).forEach(([k, m]) => { const c = isMonth(k) && cleanMonth(m); if (c) out.months[k] = c; });
  Object.entries(d.rules || {}).forEach(([k, r]) => { if (r && (TYPES[r.type] || r.type === 'none' || r.type === 'share')) out.rules[k.slice(0, 160)] = { type: r.type, name: String(r.name || k).slice(0, 120) }; });
  out.ignored = (Array.isArray(d.ignored) ? d.ignored : []).filter((k) => typeof k === 'string').slice(-500);
  Object.entries(d.mappings || {}).forEach(([k, m]) => { if (m && typeof m === 'object') out.mappings[k] = Object.fromEntries(Object.entries(m).filter(([, v]) => Number.isInteger(v))); });
  Object.keys(TYPES).forEach((t) => {
    if (d.cats && Array.isArray(d.cats[t])) out.cats[t] = d.cats[t].map(catName).filter((c, i, l) => c && l.findIndex((o) => norm(o) === norm(c)) === i).slice(0, 60);
    // Was ein Posten benutzt, steht auch in der Liste
    out.items.forEach((x) => { if (x.type === t && x.cat && !out.cats[t].includes(x.cat)) out.cats[t].push(x.cat); });
  });
  Object.entries(d.catAlias || {}).forEach(([k, v]) => { if (typeof v === 'string') out.catAlias[k] = catName(v); });
  if (d.mail && /^[0-9a-f]{48}$/.test(d.mail.key)) out.mail = { key: d.mail.key, to: String(d.mail.to || '').slice(0, 120), url: String(d.mail.url || '').slice(0, 300) };
  out.biz = Biz.clean(d.biz);
  out.out = Neutral.clean(d.out);
  out.lock = [1, 5, 15, 60, 0].includes(d.lock) ? d.lock : 5;
  return out;
};
let DB = cleanDb(null);
// Vorschläge aus der Bankdatei nennen die Vorgaben. Umbenannte werden übersetzt, gelöschte fallen weg.
const knownCat = (type, cat) => { const c = DB.catAlias[type + '|' + cat] || cat || ''; return DB.cats[type].includes(c) ? c : ''; };
const addCat = (type, name) => {
  const c = catName(name), same = DB.cats[type].find((o) => norm(o) === norm(c));
  if (!c || same) return same || '';
  DB.cats[type].push(c);
  return c;
};

/* ---------- Zwei Geräte zusammenführen ----------
   base ist der letzte gemeinsame Stand. Was nur auf einer Seite geändert wurde, gilt. Liefert null, wenn beide Seiten
   denselben Eintrag verschieden geändert haben, dann muss ein Mensch entscheiden. */
const mergeDb = (base, mine, theirs) => {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let clash = false;
  const pick = (b, m, t) => { if (same(m, t) || same(t, b)) return m; if (same(m, b)) return t; clash = true; return m; };
  const maps = (b, m, t) => Object.fromEntries([...new Set([...Object.keys(m), ...Object.keys(t)])].map((k) => [k, pick(b[k], m[k], t[k])]).filter(([, v]) => v !== undefined));
  const lists = (b, m, t) => same(m, b) ? t : same(t, b) ? m : [...m.filter((x) => t.includes(x) || !b.includes(x)), ...t.filter((x) => !m.includes(x) && !b.includes(x))];
  // „checked“ und „seen“ sind nur Merker des Abowächters: der spätere gilt, daran soll nichts scheitern
  const byId = (d) => Object.fromEntries(d.items.map((x) => [x.id, x]));
  const [b, m, t] = [base, mine, theirs].map(byId), folk = (d) => Object.fromEntries(d.people.map((p) => [p.id, p]));
  Object.keys(m).forEach((id) => { if (t[id]) ['checked', 'seen'].forEach((k) => { const v = m[id][k] > t[id][k] ? m[id][k] : t[id][k]; m[id] = { ...m[id], [k]: v }; t[id] = { ...t[id], [k]: v }; if (b[id]) b[id] = { ...b[id], [k]: v }; }); });
  const out = {
    ...mine, people: Object.values(maps(folk(base), folk(mine), folk(theirs))), items: Object.values(maps(b, m, t)), months: maps(base.months, mine.months, theirs.months), rules: maps(base.rules, mine.rules, theirs.rules),
    mappings: maps(base.mappings, mine.mappings, theirs.mappings), catAlias: maps(base.catAlias, mine.catAlias, theirs.catAlias), ignored: lists(base.ignored, mine.ignored, theirs.ignored),
    cats: Object.fromEntries(Object.keys(TYPES).map((k) => [k, lists(base.cats[k], mine.cats[k], theirs.cats[k])])), lock: pick(base.lock, mine.lock, theirs.lock), mail: pick(base.mail, mine.mail, theirs.mail), biz: Biz.merge(base.biz, mine.biz, theirs.biz, pick, maps), out: Neutral.merge(base.out, mine.out, theirs.out)
  };
  return clash ? null : cleanDb(out);
};

/* ---------- Rechnen ---------- */
// Wer trägt wie viel? Feste Beträge und Prozente zuerst, den Rest teilen sich alle ohne eigene Angabe.
const splitOf = (x) => {
  if (x.members < 2) return { me: x.cents, by: {}, open: 1, sum: x.cents };
  const set = (c, p) => p !== null ? x.cents * p / 100 : c, mine = set(x.own, x.ownPct), others = x.shares.map((s) => set(s.c, s.p));
  const fixed = [mine, ...others].reduce((t, v) => t + (v || 0), 0), open = [mine, ...others].filter((v) => v === null).length + x.members - 1 - x.shares.length, rest = open ? Math.max(0, x.cents - fixed) / open : 0;
  return { me: mine === null ? rest : mine, by: Object.fromEntries(x.shares.map((s, i) => [s.id, others[i] === null ? rest : others[i]])), open, sum: fixed + rest * open };
};
const share = (x) => splitOf(x).me;
const perMonth = (x) => x.unit === 'w' ? 365.25 / 7 / 12 / x.every : 1 / x.every;
const average = (x) => share(x) * perMonth(x);
const lastDay = (x) => x.until || (x.end && (x.cancelled || (x.type === 'abo' && x.renew === 0)) ? x.end : '');
const isOver = (x) => { const l = lastDay(x); return !!l && l < today(); };
// Was fällt in diesem Monat an? Ohne bekanntes Datum wird ein seltener Posten gleichmäßig verteilt.
const inMonth = (x, ym) => { const n = timesIn(x, ym); return n && n * share(x); };
const timesIn = (x, ym) => {
  const last = lastDay(x);
  if (last && last.slice(0, 7) < ym) return 0;
  if (isMonthly(x)) return 1;
  if (x.spread || !x.next) return perMonth(x);
  if (x.unit === 'm') return (monthNo(ym) - monthNo(x.next.slice(0, 7))) % x.every === 0 ? 1 : 0;
  const step = x.every * 7, first = toDay(ym + '-01'), end = toDay(shiftMonth(ym, 1) + '-01'), a = toDay(x.next);
  let hits = 0;
  for (let d = first + (((a - first) % step) + step) % step; d < end; d += step) if (!last || d <= toDay(last)) hits++;
  return hits;
};
const nextDate = (x, from = today()) => {
  if (!x.next) return '';
  if (x.next >= from) return x.next;
  if (x.unit === 'w') { const s = x.every * 7; return fromDay(toDay(x.next) + Math.ceil((toDay(from) - toDay(x.next)) / s) * s); }
  let k = Math.max(0, Math.floor((monthNo(from.slice(0, 7)) - monthNo(x.next.slice(0, 7))) / x.every));
  while (addMonths(x.next, k * x.every) < from) k++;
  return addMonths(x.next, k * x.every);
};
const totals = (ym, off = new Set()) => {
  const t = { in: 0, fix: 0, abo: 0, save: 0, kept: 0 };
  DB.items.forEach((x) => {
    if (!x.counted || off.has(x.id)) return;
    const c = inMonth(x, ym);
    t[x.type] += c;
    if (x.type === 'save' && !x.deduct) t.kept += c;
  });
  t.rest = t.in - t.fix - t.abo - (t.save - t.kept);
  return t;
};
const goalText = (x) => {
  const left = x.goal - x.saved, per = average(x);
  if (!x.goal) return '';
  if (left <= 0) return 'Ziel ' + num(x.goal) + ' erreicht';
  return 'Ziel ' + num(x.goal) + ' im ' + monthName(shiftMonth(thisMonth(), Math.ceil(left / per)));
};

/* ---------- Abowächter ---------- */
const beforeEnd = (end, n, unit) => !n ? end : unit === 'm' ? addMonths(end, -n) : fromDay(toDay(end) - n * (unit === 'w' ? 7 : 1));
const contractOf = (x) => {
  if (x.cancelled || !x.end) return null;
  if (x.renew === 0) return { ends: x.end };
  let k = 0, end = x.end;
  while (beforeEnd(end, x.notice, x.noticeUnit) < today()) end = addMonths(x.end, ++k * x.renew);
  if (k && x.renew === 1) return { open: true };
  return { end, deadline: beforeEnd(end, x.notice, x.noticeUnit) };
};
const lastRise = (x) => { const h = x.history[x.history.length - 1]; return h && h.cents < x.cents && x.type !== 'in' && x.type !== 'save' ? h : null; };
const watch = () => {
  const list = [];
  let asked = false;
  DB.items.filter((x) => (x.type === 'abo' || x.type === 'fix') && !isOver(x) && !x.cancelled).forEach((x) => {
    const c = contractOf(x), rise = lastRise(x);
    if (x.trial && daysTo(x.trial) >= 0 && daysTo(x.trial) <= 7) list.push({ id: x.id, kind: 'trial', sort: x.trial, title: x.name + ': Probezeit endet', text: longDate(x.trial) + ', ' + inDays(x.trial) + '. Danach kostet es ' + euro(share(x)) + '.' });
    if (c && c.deadline && daysTo(c.deadline) <= x.lead) list.push({ id: x.id, kind: 'end', sort: c.deadline, title: x.name + ' kündigen?', text: 'Möglich bis ' + longDate(c.deadline) + ', ' + inDays(c.deadline) + '.' });
    if (rise && x.seen < rise.date && daysTo(rise.date) >= -90) list.push({ id: x.id, kind: 'rise', sort: '8', title: x.name + ' ist teurer geworden', text: num(rise.cents) + ' → ' + num(x.cents) + ', im Jahr ' + euro((x.cents - rise.cents) * (x.unit === 'w' ? 52 / x.every : 12 / x.every)) + ' mehr.' });
    if (x.until && daysTo(x.until) >= 0 && daysTo(x.until) <= 45) list.push({ id: x.id, kind: 'until', sort: x.until, title: x.name + ' läuft aus', text: 'Letztes Mal bis ' + longDate(x.until) + '. Danach sind ' + euro(average(x)) + ' im Monat mehr frei.' });
  });
  DB.people.forEach((p) => {
    const n = p.exact ? 0 : People.net(p);
    if (!p.exact && p.agreed && p.agreed.cents !== n) list.push({ id: p.id, kind: 'person', sort: '7', title: p.name + ': neue Summe', text: num(Math.abs(p.agreed.cents)) + ' → ' + euro(Math.abs(n)) + ' im Monat' + (n < 0 ? ', die du überweist.' : '.') });
  });
  // Höchstens eine „Nutzt du das noch?“-Frage auf einmal
  DB.items.filter((x) => x.type === 'abo' && x.counted && !isOver(x) && !x.cancelled && daysTo(x.checked) <= -180).sort((a, b) => a.checked < b.checked ? -1 : 1).forEach((x) => {
    if (!asked && !list.some((n) => n.id === x.id)) { asked = true; list.push({ id: x.id, kind: 'use', sort: '9', title: 'Nutzt du ' + x.name + ' noch?', text: 'Kostet dich ' + euro(average(x) * 12) + ' im Jahr.' }); }
  });
  return list.sort((a, b) => a.sort < b.sort ? -1 : 1);
};
