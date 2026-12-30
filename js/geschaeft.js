'use strict';

/* Geschäftlich: ein freiwilliger, getrennter Bereich für Nebenprojekte. Nur hier merkt sich die App einzelne Buchungen.
   Sie liegen wie alles andere verschlüsselt im Tresor. Ist der Bereich aus, rechnet Kassensturz wie ohne ihn. */
const Biz = (() => {
  const SIDES = { both: 'Einnahmen und Ausgaben', in: 'nur Einnahmen', out: 'nur Ausgaben' };
  const text = (s, n) => typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : '';
  const cleanEntry = (e) => e && typeof e.id === 'string' && e.id && isDate(e.date) && Number.isInteger(e.cents) && e.cents && text(e.name, 60) ? { id: e.id.slice(0, 40), date: e.date, cents: e.cents, name: text(e.name, 60), text: text(e.text, 100), fp: text(e.fp, 20) } : null;
  const cleanWord = (w) => w && typeof w.id === 'string' && w.id && tokens(w.text).length ? { id: w.id.slice(0, 40), text: text(w.text, 60), side: SIDES[w.side] ? w.side : 'both' } : null;
  const once = (list) => { const ids = new Set(); return list.filter((x) => x && !ids.has(x.id) && ids.add(x.id)); };
  const clean = (d) => {
    d = d && typeof d === 'object' ? d : {};
    const learned = {};
    Object.entries(d.learned || {}).forEach(([k, l]) => { if (l) learned[k.slice(0, 161)] = { name: text(l.name, 60), mixed: l.mixed === true, n: whole(l.n, 0, 1e6, 0) }; });
    return { on: d.on === true, asked: d.asked === true, tax: whole(d.tax, 0, 99, 30), entries: once((Array.isArray(d.entries) ? d.entries : []).map(cleanEntry)), words: once((Array.isArray(d.words) ? d.words : []).map(cleanWord)), learned, passed: [...new Set((Array.isArray(d.passed) ? d.passed : []).filter((k) => typeof k === 'string' && k.length < 21))].slice(-600) };
  };
  const merge = (b, m, t, pick, maps) => {
    const by = (list) => Object.fromEntries(list.map((x) => [x.id, x])), last = (k) => b[k] === m[k] ? t[k] : m[k];
    return { on: last('on'), asked: m.asked || t.asked, tax: last('tax'), entries: Object.values(maps(by(b.entries), by(m.entries), by(t.entries))), words: Object.values(maps(by(b.words), by(m.words), by(t.words))), learned: { ...t.learned, ...m.learned }, passed: [...t.passed, ...m.passed] };
  };

  /* ---------- Stichworte ---------- */
  const tokens = (s) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  // Was sich von Mal zu Mal ändert, stört beim Wiedererkennen: Zahlen, Daten, Monate, Quartale
  const VARIES = /\d|^(jan|januar|feb|februar|maerz|mrz|apr|april|mai|jun|juni|jul|juli|aug|august|sep|sept|september|okt|oktober|nov|november|dez|dezember|quartal|kw|woche|jahr|vom|nr|no|und|der|die|das|fuer|von|zu|im|am)$/;
  const general = (s) => String(s || '').split(/[\s,;:/()"„“·|]+/).map((w) => w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '')).filter((w) => w && !VARIES.test(norm(w))).slice(0, 5).join(' ').slice(0, 60);
  const words = (row) => row.tok ||= tokens([row.name, row.payee, row.text].join(' '));
  // Alle Wörter müssen vorkommen, egal in welcher Reihenfolge. Lange Wörter treffen auch Zusammensetzungen: Honorar, Honorarabrechnung.
  const hits = (word, row) => {
    if ((word.side === 'in' && row.cents < 0) || (word.side === 'out' && row.cents > 0)) return false;
    const want = tokens(word.text), have = words(row);
    return want.length > 0 && want.every((w) => have.some((h) => h === w || (w.length > 4 && h.startsWith(w))));
  };
  const wordFor = (row) => DB.biz.words.find((w) => hits(w, row));
  const problem = (s, id = '') => tokens(s).join('').length < 3 ? 'Nimm mindestens drei Buchstaben.' : DB.biz.words.some((w) => w.id !== id && tokens(w.text).join(' ') === tokens(s).join(' ')) ? 'Das steht schon auf deiner Liste.' : '';

  /* ---------- Erkennen ---------- */
  // Finanzämter kürzen ab: „UMS.ST“ wird zu „ums st“. Gilt für Zahlungen und Erstattungen.
  const TAX = [/\b(umsatzsteuer\w*|ums ?st|ust|gewerbesteuer\w*|gew ?st)\b/, 'Umsatz- oder Gewerbesteuer'];
  const EARN = [TAX, [/\bhonorar/, 'Honorar im Betreff'], [/\b(rechnung|rechnungs\w*|invoice|re \d{2,}|rg \d{2,}|rnr)\b/, 'Rechnung im Betreff'], [/\b(gage|tantieme\w*|provision\w*|aufwandsentschaedigung\w*|uebungsleiter\w*|workshop\w*|vortrag\w*|lektorat\w*|autorenhonorar\w*|dozent\w*)\b/, 'klingt nach einem Auftrag']];
  const SPEND = [TAX, [/\b(webhost\w*|hosting|domain\w*|webspace|ionos|strato|hetzner|netcup|github|figma)\b/, 'Hosting oder Domain'], [/\b(meta platforms|meta ads|facebook ads|facebk|instagram ads|google ?ads|adwords|linkedin ads|tiktok ads)\b/, 'Werbung'], [/\b(berufshaftpflicht\w*|betriebshaftpflicht\w*|kuenstlersozialkasse|ihk|berufsgenossenschaft)\b/, 'beruflicher Beitrag']];
  const hint = (row) => { const t = words(row).join(' '), f = (row.cents > 0 ? EARN : SPEND).find(([re]) => re.test(t)); return f && !(row.cents > 0 && Bank.classify(row, {}).cat) ? f[1] : ''; };
  // Hier kauft man beruflich und privat. Das wird nie von allein zugeordnet, nur vorgeschlagen.
  const EITHER = /amazon|paypal|ebay|\bbahn\b|\bdb\b|apple|google|ikea|media ?markt|saturn|rewe|edeka|lidl|aldi|kaufland|\bdm\b|rossmann|tankstelle|aral|shell|bargeld/;
  const keyOf = (row) => (row.cents > 0 ? '+' : '-') + row.key;
  // Setzt an jeder Zeile: biz (gehört dazu), why (Grund), group (done, sure, pick, maybe). over sind deine Haken in diesem Durchgang.
  const scan = (rows, over, skip = () => false) => {
    const b = DB.biz, byFp = new Map(b.entries.filter((e) => e.fp).map((e) => [e.fp, e])), hand = b.entries.filter((e) => !e.fp), taken = new Set(), passed = new Set(b.passed);
    rows.forEach((r) => {
      const known = byFp.get(r.fp);
      if (r.out) { words(r); r.twin = r.word = null; r.why = ''; r.biz = false; r.group = 'out'; return; }
      words(r);
      r.twin = null; r.why = ''; r.word = null;
      let auto = !!known;
      if (known) r.group = 'done';
      else if (b.on) {
        const l = b.learned[keyOf(r)], same = hand.filter((e) => !taken.has(e.id) && e.cents === r.cents && Math.abs(toDay(e.date) - toDay(r.date)) <= 7), twin = same.find((e) => tokens(e.name).some((t) => t.length > 2 && words(r).includes(t)));
        r.word = wordFor(r);
        if (twin) { auto = true; r.twin = twin; r.why = 'hast du schon von Hand eingetragen, zählt nur einmal'; }
        else if (r.word) { auto = true; r.why = 'Stichwort „' + r.word.text + '“'; }
        else if (l && !l.mixed && (l.n > 1 || r.cents > 0) && !EITHER.test(r.key)) { auto = true; r.why = 'hast du bisher immer so zugeordnet'; }
        else if (!passed.has(r.fp) && !skip(r)) r.why = l ? 'hast du schon einmal so zugeordnet' : same[0] ? 'gleicher Betrag wie „' + same[0].name + '“ von Hand' : hint(r);
        if (!twin && same[0] && !auto) r.twin = same[0];
      }
      r.biz = over.has(r.fp) ? over.get(r.fp) : auto;
      if (r.twin && r.biz) taken.add(r.twin.id); else r.twin = null;
      if (!known) r.group = auto ? 'sure' : r.why ? 'maybe' : r.biz ? 'pick' : '';
    });
  };
  // Übernehmen: Buchungen anlegen oder entfernen und dazulernen
  const apply = (rows) => {
    const b = DB.biz, byFp = new Map(b.entries.filter((e) => e.fp).map((e) => [e.fp, e])), gone = new Set(), groups = {};
    let added = 0;
    rows.forEach((r) => {
      const old = byFp.get(r.fp);
      if (r.biz && !old) {
        added++;
        if (r.twin) Object.assign(r.twin, { fp: r.fp, date: r.date, text: r.twin.text || text(r.text, 100) });
        else b.entries.push(cleanEntry({ id: 'b-' + r.fp, date: r.date, cents: r.cents, name: r.name, text: r.text, fp: r.fp }));
      } else if (!r.biz && old) gone.add(old.id);
      if (!r.out) (groups[keyOf(r)] ||= []).push(r);
    });
    b.entries = b.entries.filter((e) => !gone.has(e.id));
    // Was du beim Durchsehen ausgelassen hast, wird nicht noch einmal vorgeschlagen
    b.passed = [...b.passed, ...rows.filter((r) => !r.biz && r.group === 'maybe').map((r) => r.fp)].slice(-600);
    if (b.on) Object.entries(groups).forEach(([k, list]) => {
      const yes = list.filter((r) => r.biz), old = b.learned[k];
      if (yes.length && !yes.every((r) => r.word)) b.learned[k] = { name: list[0].name, mixed: yes.length < list.length || !!(old && old.mixed), n: (old ? old.n : 0) + yes.filter((r) => !byFp.has(r.fp)).length };
      else if (!yes.length && old) b.learned[k] = { ...old, mixed: true };
    });
    return added;
  };

  /* ---------- Rechnen ---------- */
  const inMonth = (ym) => DB.biz.entries.filter((e) => e.date.startsWith(ym)).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  const sum = (list) => { const t = { in: 0, out: 0, n: list.length }; list.forEach((e) => { if (e.cents > 0) t.in += e.cents; else t.out -= e.cents; }); t.net = t.in - t.out; return t; };
  const tax = (net) => net > 0 ? Math.round(net * DB.biz.tax / 100) : 0;
  // Buchungen aus der Bankdatei, die in den privaten Monatssummen fehlen
  const outside = (k) => { const m = DB.months[k]; return m && m.seen ? DB.biz.entries.filter((e) => e.fp && m.seen[e.fp] === 'b') : []; };
  // Die Monatssummen im Rückblick. Ist der Bereich aus, gehört alles wieder zusammen.
  const month = (k) => { const m = DB.months[k]; if (!m || DB.biz.on) return m; const t = sum(outside(k)); return t.n ? { ...m, in: m.in + t.in, out: m.out + t.out } : m; };
  // Zurück zu den privaten Zahlen. Selbst eingetragene Buchungen verschwinden dabei.
  const drop = (ids) => {
    DB.biz.entries.filter((e) => ids.has(e.id) && e.fp).forEach((e) => { const m = DB.months[e.date.slice(0, 7)]; if (m && m.seen && m.seen[e.fp] === 'b') { if (e.cents > 0) m.in += e.cents; else m.out -= e.cents; m.seen[e.fp] = e.cents > 0 ? 'i' : 'o'; } });
    DB.biz.entries = DB.biz.entries.filter((e) => !ids.has(e.id));
  };
  return { SIDES, clean, merge, tokens, general, hits, problem, scan, apply, inMonth, sum, tax, month, outside, drop, keyOf, cleanEntry, cleanWord };
})();
