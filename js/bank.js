'use strict';

/* Bankdatei lesen und regelmäßige Zahlungen erkennen. Alles läuft im Browser, gespeichert werden nur Ergebnisse. */
const Bank = (() => {
  /* ---------- Datei ---------- */
  const decode = (buf) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); } };
  const splitCsv = (text, sep) => {
    const rows = [[]];
    let cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
      else if (c === '"' && cell === '') quoted = true;
      else if (c === sep) { rows[rows.length - 1].push(cell); cell = ''; }
      else if (c === '\n') { rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
      else if (c !== '\r') cell += c;
    }
    rows[rows.length - 1].push(cell);
    return rows.map((r) => r.map((v) => v.trim())).filter((r) => r.some(Boolean));
  };
  const parseCsv = (text) => {
    text = text.replace(/^\ufeff/, '');
    return [';', ',', '\t', '|'].map((s) => splitCsv(text, s)).sort((a, b) => score(b) - score(a))[0];
  };
  const FIELDS = {
    date: ['Buchungsdatum', /^(buchungstag|buchungsdatum|buchung|datum|date|booking date|tag)\b/, /valuta|wertstellung/],
    amount: ['Betrag', /^(betrag|amount|umsatz$|umsatz in|summe)/, /betrag/],
    debit: ['Belastung (Soll)', /^(soll$|belastung|lastschrift$|ausgang)/],
    credit: ['Gutschrift (Haben)', /^(haben$|gutschrift|eingang)/],
    sign: ['Kennzeichen S/H', /^(soll\/haben|s\/h|kennzeichen)/],
    payee: ['Empfänger', /^(name zahlungsbeteiligter|zahlungsempfaenger|beguenstigter|empfaenger|auftraggeber|payee|name|partner name)/, /empfaenger|beguenstigter|auftraggeber/],
    payer: ['Zahlender', /^zahlungspflichtige/],
    purpose: ['Verwendungszweck', /^(verwendungszweck|buchungsdetails|beschreibung|description|referenz|payment reference)/, /verwendungszweck|vorgang/],
    kind: ['Buchungsart', /^(buchungstext|umsatztyp|umsatzart|buchungsart|type|transaktionstyp)/]
  };
  const hits = (row) => Object.values(FIELDS).filter(([, ...tests]) => row.some((c) => tests[0].test(norm(c)))).length;
  const score = (rows) => Math.max(0, ...rows.slice(0, 30).map((r) => r.length > 2 ? hits(r) * 100 + Math.min(r.length, 30) : 0));
  const guess = (head) => {
    const map = {}, names = head.map(norm), used = new Set();
    [1, 2].forEach((round) => Object.entries(FIELDS).forEach(([key, tests]) => {
      if (map[key] >= 0 || !tests[round]) return;
      const i = names.findIndex((n, j) => !used.has(j) && tests[round].test(n) && !/iban|bic|bank|konto/.test(n.replace(/kontonummer.*/, 'konto')));
      if (i >= 0) { map[key] = i; used.add(i); }
    }));
    return map;
  };
  const read = async (file) => {
    const buf = await file.arrayBuffer(), sig = new Uint8Array(buf.slice(0, 2));
    let rows;
    if (sig[0] === 0x50 && sig[1] === 0x4b) {
      const { sheets, date1904 } = await Xlsx.read(file);
      const all = sheets.map((s) => s.map((r) => Array.from(r.cells, (c) => c ?? '')));
      rows = all.sort((a, b) => score(b.map((r) => r.map(String))) - score(a.map((r) => r.map(String))))[0] || [];
      rows.excel = date1904 ? 1462 : 0;
    } else if (sig[0] === 0xd0 && sig[1] === 0xcf) throw new Error('xls');
    else rows = parseCsv(decode(buf));
    if (rows.length < 2) throw new Error('leer');
    const top = rows.slice(0, 30), filled = (r) => r.filter((c) => String(c).trim()).length, most = Math.max(...top.map(filled));
    let best = top.reduce((b, r, i) => hits(r.map(String)) > hits(top[b].map(String)) ? i : b, 0);
    // Unbekannte Spaltennamen: Die Kopfzeile ist die erste breite Zeile. Steht darin schon ein Datum, hat die Datei keine.
    if (hits(top[best].map(String)) < 2) best = top.findIndex((r) => filled(r) >= most * 0.7);
    if (rows[best].some((c) => day(c, rows.excel))) {
      const n = Math.max(...top.map((r) => r.length)), body = rows.slice(best);
      return { head: Array.from({ length: n }, (_, i) => 'Spalte ' + (i + 1) + ': ' + String(body[0][i] ?? '').slice(0, 24)), body, excel: rows.excel, map: {}, sign: 'ohne kopfzeile ' + n };
    }
    const head = rows[best].map(String), body = rows.slice(best + 1), plainSign = head.map(norm).join('|');
    // Zahlen (Kontonummer, Datum) wechseln von Datei zu Datei und gehören nicht zum Erkennungszeichen
    return { head, body, excel: rows.excel, map: guess(head), sign: plainSign.replace(/\d+/g, '#'), oldSign: plainSign };
  };
  // Gemerkte Spalten für diese Bank. Hat die Bank Spalten ergänzt oder verschoben, zählen die Namen.
  const recall = (src, saved) => {
    const same = saved[src.sign] || saved[src.oldSign];
    if (same) return { ...same };
    const names = src.sign.split('|');
    for (const [sign, map] of Object.entries(saved)) {
      const old = sign.replace(/\d+/g, '#').split('|');
      if (old.length < 3 || old.filter((n) => names.includes(n)).length < old.length * 0.7) continue;
      const moved = Object.entries(map).map(([k, i]) => [k, old[i] ? names.indexOf(old[i]) : -1]);
      if (moved.length && moved.every(([, i]) => i >= 0)) return Object.fromEntries(moved);
    }
    return null;
  };

  /* ---------- Werte ---------- */
  const cents = (v) => {
    if (typeof v === 'number') return Math.round(v * 100);
    let t = String(v).replace(/[\s'€]|EUR/gi, '').replace(/−/g, '-'), minus = /^-|-$|^\(.*\)$/.test(t);
    t = t.replace(/[-+()]/g, '');
    if (!/^\d[\d.,]*$/.test(t)) return NaN;
    const comma = t.lastIndexOf(','), dot = t.lastIndexOf('.');
    if (comma > dot) t = t.replace(/\./g, '').replace(',', '.');
    else if (dot > comma && comma >= 0) t = t.replace(/,/g, '');
    else if (dot >= 0 && /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    const n = Math.round(Number(t) * 100);
    return minus ? -n : n;
  };
  const day = (v, excel) => {
    if (typeof v === 'number') return v > 20000 && v < 80000 ? fromDay(Math.floor(v) + (excel || 0) + toDay('1899-12-30')) : '';
    const t = String(v).trim(), m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/.exec(t);
    const iso = m ? (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : t.slice(0, 10);
    return isDate(iso) ? iso : '';
  };
  // Prüfziffer aus Datum, Betrag, Empfänger und Zweck. Zwei völlig gleiche Buchungen am selben Tag zählen durch.
  const stamp = (rows) => {
    const times = {};
    rows.forEach((r) => {
      const base = r.date + '|' + r.cents + '|' + norm(r.payee + '|' + r.purpose).replace(/[^a-z0-9|]/g, ''), n = times[base] = (times[base] || 0) + 1;
      let a = 0x811c9dc5, b = 0x9747b28c;
      for (const ch of base + '#' + n) { const c = ch.charCodeAt(0); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 15; }
      r.fp = (a >>> 0).toString(36) + (b >>> 0).toString(36);
    });
  };
  const rowsOf = (src) => {
    const { map } = src, at = (r, k) => map[k] >= 0 ? r[map[k]] ?? '' : '', list = [];
    let bad = 0;
    src.body.forEach((r) => {
      const d = day(at(r, 'date'), src.excel);
      let c = NaN;
      if (map.amount >= 0) { c = cents(at(r, 'amount')); if (/^(s|soll)$/i.test(String(at(r, 'sign')).trim())) c = -Math.abs(c); }
      if (isNaN(c) && (map.debit >= 0 || map.credit >= 0)) { const s = cents(at(r, 'debit')) || 0, h = cents(at(r, 'credit')) || 0; c = Math.abs(h) - Math.abs(s); }
      if (!d || isNaN(c)) { bad++; return; }
      if (!c) return;
      const payee = String((c > 0 && at(r, 'payer')) || at(r, 'payee') || '');
      const row = { date: d, cents: c, payee, purpose: String(at(r, 'purpose')), kind: norm(at(r, 'kind')) };
      Object.assign(row, whoIs(row));
      row.base = row.key;
      row.text = subject(row);
      row.sig = signature(row);
      list.push(row);
    });
    list.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    splitBySubject(list);
    stamp(list);
    return { rows: list, bad };
  };

  /* ---------- Wer steckt dahinter? ---------- */
  const LEGAL = /\b(gmbh|mbh|ag|se|kg|kgaa|ohg|ug|gbr|e\.? ?v\.?|e\.? ?k\.?|eg|inc|ltd|llc|s\.?a\.?r\.?l\.?|s\.?c\.?a\.?|b\.?v\.?|plc|co|cie|et|europe|germany|deutschland|international|haftungsbeschraenkt)\b\.?/g;
  // Bei Kartenzahlungen steht als Empfänger oft nur der Zahlungsdienst. Der Laden steht dann im Verwendungszweck.
  const PROCESSOR = /^(sumup|dz bank|payone|first data|concardis|nets|adyen|stripe|worldline|elavon|telecash|vr payment|bs payone|zettle|izettle|unzer|landesbank|evo payments|visa|mastercard|card process)/;
  const isCard = (row) => /karte|girocard|debit|visa|mastercard|\bpos\b|ec-/.test(row.kind) && !/abrechnung/.test(row.kind);
  const tidy = (s) => {
    s = s.replace(/\s+/g, ' ').replace(/[\s,;:/*.-]+$/, '').trim();
    if (s === s.toUpperCase() && /[A-Z]{4}/.test(s)) s = s.toLowerCase().replace(/(^|[\s.\-/&])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
    return s.replace(/\s+(GmbH|Gmbh|mbH|AG|Ag|SE|KG|Kg|eG|e\.V\.|S\.a\.r\.l\.).*$/, '').slice(0, 60) || 'Unbekannt';
  };
  const whoIs = (row) => {
    let name = row.payee;
    const pay = norm(name), text = row.purpose;
    if (/paypal/.test(pay) || (!pay && /paypal/i.test(text))) {
      const m = /(?:Ihr(?:en)? Eink(?:auf|äufe) bei|Einkauf bei|Zahlung an)\s+(.+?)(?=,|\s+(?:EREF|MREF|CRED|IBAN|ABWA)\b|\/|$)/i.exec(text) || /PP\.\d+\.PP\s*\/?\s*\.?\s*([^,/]+)/i.exec(text);
      name = m && m[1].trim() ? m[1] : 'PayPal';
    } else if (isCard(row) && (PROCESSOR.test(pay) || !pay)) {
      name = text.split('/')[0].replace(/\.[A-Z0-9]{6,}$/i, '').replace(/\s+-\s+.*$/, '') || name;
    } else if (!pay) name = text.replace(/\b(EREF|MREF|CRED|IBAN|BIC|SVWZ)\b.*$/, '').split(/[,;/]/)[0];
    const nice = tidy(name);
    const key = norm(name).replace(LEGAL, ' ').replace(/[^a-z0-9+& ]/g, ' ').replace(/\b\w*\d{3,}\w*\b/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' ');
    return { name: nice, key: key || norm(nice) };
  };

  /* ---------- Betreff ---------- */
  const FILL = new Set('ihr ihre ihren vom von der die das den des dem fuer und oder nr no bei an am im in zu zum zur mit per ref referenz sagt danke vielen dank uhr um'.split(' '));
  const MONTH = /^(jan(uar)?|feb(ruar)?|maerz|mrz|apr(il)?|mai|juni?|juli?|aug(ust)?|sept?(ember)?|okt(ober)?|nov(ember)?|dez(ember)?)$/;
  const bare = (w) => norm(w).replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
  // Lange Kennungen, die nur Maschinen etwas sagen: Buchungsnummern, IBAN, Mandate
  const machine = (w) => { const b = bare(w); return !b || (/\d/.test(b) && b.replace(/[^a-z0-9]/g, '').length > 11) || /^\d+(-\d+)+$/.test(b) && b.length > 10; };
  const when = (w) => /^\d{1,2}[.:]\d{1,2}([.:]\d{0,4})?$/.test(bare(w)) || /^(19|20)\d\d([-/.]\d\d)*$/.test(bare(w));
  // Lesbarer Teil des Verwendungszwecks, ohne Bank-Kürzel und Kennungen
  const subject = (row) => {
    let t = row.purpose.replace(/\s+/g, ' ').trim();
    if (isCard(row)) {
      // Laden/Straße/Ort/Land, danach nur noch Technik
      const parts = t.split('/').map((p) => p.trim()), end = parts.findIndex((p, i) => i && (/^(DE|DEU|[A-Z]{2,3})(\s|$)/.test(p) || /^\d/.test(p)));
      const use = (end > 0 ? parts.slice(0, end) : parts.slice(0, 2)).map((p) => p.replace(/\.[A-Z0-9]{6,}$/, '').replace(/\s+-\s+\S*$/, ''));
      return [...new Set([use[0], use.length > 1 ? use[use.length - 1] : ''])].filter(Boolean).map(tidy).join(', ');
    }
    t = t.replace(/\bSVWZ\s*[+:]\s*/gi, ' ').replace(/\b(EREF|KREF|MREF|CRED|DEBT|ABWA|ABWE|IBAN|BIC)\s*[+:].*?(?=\b(?:EREF|KREF|MREF|CRED|DEBT|ABWA|ABWE|IBAN|BIC|SVWZ)\s*[+:]|$)/gi, ' ');
    t = t.replace(/\d*\/?PP\.\d+\.PP\s*\/?\s*\.?/gi, ' ');
    const shop = /^\W*(.+?)\s*,\s*Ihr(?:en)? Eink(?:auf|äufe) bei\s+(.+)$/i.exec(t);
    if (shop) t = shop[1];
    const words = t.split(' ').filter((w) => w && !machine(w) && /[\p{L}\d]/u.test(w));
    while (words.length && (FILL.has(bare(words[words.length - 1])) || when(words[words.length - 1]))) words.pop();
    return words.join(' ').replace(/^[^\p{L}\d]+/u, '').replace(/[\s,;:/-]+$/, '');
  };
  // Kern des Betreffs, der von Monat zu Monat gleich bleibt. Daran erkennt die App Zahlungen beim nächsten Einlesen wieder.
  const signature = (row) => isCard(row) ? '' : row.text.split(/[\s,/]+/).map(bare).filter((w) => w.length > 1 && !/\d/.test(w) && !MONTH.test(w) && !FILL.has(w)).slice(0, 4).join(' ');
  // Derselbe Empfänger, aber verschiedene wiederkehrende Betreffs: als eigene Zahlungen führen
  const splitBySubject = (rows) => groupBy(rows.filter((r) => !isCard(r)), (r) => (r.cents > 0 ? '+' : '-') + r.base).forEach((list) => {
    const parts = [...groupBy(list.filter((r) => r.sig), (r) => r.sig).values()].filter((g) => g.length > 1);
    if (parts.length < 2 || rhythmOf(list.map((r) => r.date))) return;
    parts.forEach((g) => g.forEach((r) => { r.key = r.base + '#' + r.sig; }));
  });
  const ruleFor = (row, rules) => { const r = rules[row.base + '#' + row.sig] || rules[row.base]; return r && r.type === 'save' && wrongSave(row) ? undefined : r; };
  // Bis Version 1.10 landeten Edeka („deka“) und Kartenzahlungen der DKB bei den Ansparungen. Was davon gelernt wurde, gilt nicht mehr.
  const wrongSave = (row) => cardText(row) || (/edeka/.test(norm(row.payee)) && !/\bdeka/.test(norm(row.payee)));
  const forgetWrong = (rows, rules) => rows.filter(wrongSave).forEach((r) => [r.base, r.base + '#' + r.sig].forEach((k) => { if (rules[k] && rules[k].type === 'save') delete rules[k]; }));
  const setRule = (rules, key, value) => {
    if (!key.includes('#')) Object.keys(rules).forEach((k) => { if (k.startsWith(key + '#')) delete rules[k]; });
    rules[key] = value;
  };
  // Was in (fast) allen Buchungen gleich ist. Gibt es nichts Gemeinsames, die verschiedenen Betreffs nebeneinander.
  const commonText = (list) => {
    const last = list[list.length - 1], cut = (s) => s.length > 90 ? s.slice(0, 88).replace(/\s+\S*$/, '') + ' …' : s;
    if (list.length === 1) return cut(last.text);
    const sets = list.map((r) => new Set(r.text.split(' ').map(bare))), need = list.length < 5 ? list.length : Math.ceil(list.length * 0.8);
    const words = last.text.split(' ').filter((w) => bare(w) && !when(w) && sets.filter((s) => s.has(bare(w))).length >= need);
    while (words.length && FILL.has(bare(words[words.length - 1]))) words.pop();
    if (words.some((w) => !FILL.has(bare(w)) && /[a-z]{3}/.test(bare(w)))) return cut(words.join(' ').replace(/[\s,;:/-]+$/, ''));
    const all = [...groupBy([...list].reverse().filter((r) => r.text), (r) => r.sig || norm(r.text)).values()].map((g) => g[0].text);
    return cut(all.slice(0, 3).join(' · ') + (all.length > 3 ? ' · …' : ''));
  };
  const about = (list) => {
    const last = list[list.length - 1], text = commonText(list);
    return { base: last.base, sig: last.sig, split: last.key !== last.base, rowsName: last.name, ref: norm(text) === norm(last.name) ? '' : text, rows: list.slice(-6).reverse().map((r) => ({ date: r.date, cents: r.cents, text: r.text })) };
  };

  /* ---------- Was ist es? ---------- */
  const SAVE_AT = /trade republic|scalable|comdirect|flatex|degiro|consors|smartbroker|finanzen ?net zero|justtrade|union investment|\bdeka(bank|\b)|fondsdepot|ebase|\bfnz\b|fil fonds|dws\b|allianz global invest|vanguard|ishares|growney|quirion|visualvest|oskar|whitebox|raisin|weltsparen|bitpanda|coinbase|interactive brokers|bausparkasse|\blbs\b|schwaebisch hall|wuestenrot|\bbhw\b|metallrente|riester/;
  const SAVE_TEXT = /\b(sparplan|sparrate|sparen|spareinlage|sparbuch|sparkonto|sparziel|ansparung|ansparen|etf|depot|wertpapier\w*|wp-kauf|fondssparen|fonds|tagesgeld|festgeld|geldmarkt|ruecklagen?|notgroschen|bausparen|bausparvertrag|altersvorsorge|vermoegenswirksam\w*|vl)\b/;
  const BANKISH = /\bbank\b|sparkasse|volksbank|raiffeisen|direktbank|\bing\b|\bdkb\b|\bn26\b|\bc24\b|postbank|\w+bank\b/;
  const NOT_SAVE = /kredit|darlehen|tilgung|\brate\b|leasing|zins|entgelt|gebuehr|kontofuehrung|abschluss|kreditkarte|miete/;
  // Liefert einen Grund, wenn eine Zahlung nach Ansparung aussieht. Kartenzahlungen zählen nie: Dort steht oft eine Bank als Dienstleister.
  // Die DKB nennt Kartenzahlungen und Abhebungen nur im Verwendungszweck
  const cardText = (row) => /debitkartenumsatz/.test(norm(row.purpose));
  const saveReason = (row) => {
    if (isCard(row) || cardText(row) || /paypal/.test(norm(row.payee))) return '';
    const who = norm(row.payee), text = norm(row.purpose).replace(/\b(eref|mref|cred|iban|bic)\b.*$/, '');
    if (NOT_SAVE.test(text) || NOT_SAVE.test(who)) return '';
    if (SAVE_AT.test(who)) return 'geht an einen Broker oder eine Sparstelle';
    const m = SAVE_TEXT.exec(text) || SAVE_TEXT.exec(who);
    if (m) return 'Betreff „' + m[1] + '“';
    if (row.cents < 0 && BANKISH.test(who)) return 'geht an eine Bank';
    return '';
  };
  const ABO = /netflix|spotify|disney|dazn|\bwow\b|sky\b|joyn|rtl\+|audible|kindle unlimited|prime (video|mitglied)|amazon prime|youtube|apple services|apple\.com|icloud|google one|microsoft|office 365|adobe|canva|openai|chatgpt|claude|anthropic|dropbox|notion|strava|komoot|zwift|fitness|gym|mcfit|urban sports|wellpass|zeitung|verlag|zeit\b|spiegel|abo\b|abonnement|mitglied|patreon|steady|playstation|nintendo|xbox|deezer|tidal|readly|blinkist|babbel|duolingo|adac/;
  const FIX = [['Wohnen', /miete|wohnung|hausverwaltung|hausgeld|nebenkosten|immobilien|wohnbau/], ['Energie', /strom|\bgas\b|stadtwerke|enbw|vattenfall|e\.?on\b|energie|yello|fernwaerme/], ['Versicherung', /versicher|allianz|huk|axa|ergo|debeka|barmenia|wgv|generali|signal iduna|krankenkasse|haftpflicht/], ['Internet und Telefon', /telekom|vodafone|telefonica|\bo2\b|1&1|congstar|mobilfunk|freenet|internet/], ['Mobilität', /kfz|deutschlandticket|vvs|\bssb\b|bahn|tuev|leasing|stellplatz|garage/], ['Rate oder Kredit', /kredit|darlehen|tilgung|\brate\b|finanzierung|klarna/], ['Steuern und Gebühren', /finanzamt|bundeskasse|rundfunk|beitragsservice|stadt |landratsamt|entgelt|kontofuehrung/], ['Spende', /spende|unicef|aerzte ohne|greenpeace|\bdrk\b|caritas/]];
  const classify = (row, rules) => {
    const rule = ruleFor(row, rules);
    if (rule && TYPES[rule.type] && (row.cents > 0) === (rule.type === 'in')) return { type: rule.type, why: 'von dir gelernt', learned: true };
    if (row.cents > 0) return { type: 'in', cat: /gehalt|lohn|bezuege|besoldung|landesamt fuer besoldung|lbv/.test(norm(row.purpose + ' ' + row.payee + ' ' + row.kind)) ? 'Gehalt' : /kindergeld|familienkasse|rente/.test(norm(row.purpose + ' ' + row.payee)) ? 'Familie und Staat' : '' };
    const why = !(rule && rule.type === 'none') && saveReason(row);
    if (why) return { type: 'save', why, cat: /etf|depot|wertpapier|fonds|broker/.test(norm(row.purpose) + why) ? 'ETF und Aktien' : /tagesgeld/.test(norm(row.purpose)) ? 'Tagesgeld' : '' };
    const text = norm(row.name + ' ' + row.purpose.replace(/\b(EREF|MREF|CRED|IBAN|BIC)\b.*$/, ''));
    if (ABO.test(text)) return { type: 'abo' };
    const f = FIX.find(([, t]) => t.test(text));
    return { type: 'fix', cat: f ? f[0] : '' };
  };

  /* ---------- Regelmäßigkeit ---------- */
  const STEPS = [[7, 1, 'w', 1], [14, 2, 'w', 2], [21, 3, 'w', 2], [42, 6, 'w', 3], [61, 2, 'm', 5], [91.500, 3, 'm', 8], [122, 4, 'm', 8], [183, 6, 'm', 10], [365, 12, 'm', 15]];
  const rhythmOf = (dates) => {
    if (dates.length < 2) return null;
    const gaps = dates.slice(1).map((d, i) => toDay(d) - toDay(dates[i]));
    // Monatlich: höchstens eine Buchung pro Monat, Wochenenden und Feiertage verschieben den Tag
    if (gaps.length >= 3 && gaps.every((g) => g === 28)) return { every: 4, unit: 'w' };
    const near = (g, s, t) => Math.abs(g - s) <= t;
    if (gaps.every((g) => near(g, 30.5, 6))) return { every: 1, unit: 'm' };
    // Ein fehlender Monat ist verzeihlich, wenn es sonst passt
    if (gaps.length >= 4 && gaps.filter((g) => near(g, 30.5, 6)).length >= gaps.length - 1 && gaps.every((g) => near(g, 30.5, 6) || near(g, 61, 7))) return { every: 1, unit: 'm' };
    const s = STEPS.find(([len, , , t]) => gaps.every((g) => near(g, len, t)));
    return s ? { every: s[1], unit: s[2] } : null;
  };
  const near = (a, b, part) => Math.abs(a - b) <= Math.max(1, Math.max(Math.abs(a), Math.abs(b)) * part);
  const groupBy = (list, f) => { const m = new Map(); list.forEach((x) => { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; };
  const find = (rows, db) => {
    const out = [], add = (list, rhythm, conf) => {
      const last = list[list.length - 1], first = list[0], kind = classify(last, db.rules), abs = list.map((r) => Math.abs(r.cents)), vary = !abs.every((c) => near(c, abs[abs.length - 1], 0.01));
      // Preis hat sich genau einmal geändert und blieb dann gleich
      const jump = vary ? abs.findIndex((c, i) => i && !near(c, abs[i - 1], 0.01)) : -1;
      const step = jump > 0 && abs.slice(0, jump).every((c) => near(c, abs[0], 0.01)) && abs.slice(jump).every((c) => near(c, abs[jump], 0.01));
      const sorted = [...abs].sort((a, b) => a - b);
      const s = { id: newId(), key: last.key, ...about(list), name: last.key !== last.base ? tidy(commonText(list)) : last.name, ...kind, cents: vary && !step ? sorted[Math.floor(sorted.length / 2)] : abs[abs.length - 1], ...rhythm, conf, n: list.length, first: first.date, last: last.date, vary: vary && !step, rise: step ? { cents: abs[0], date: list[jump].date } : null };
      let next = last.date;
      while (next < today()) next = rhythm.unit === 'w' ? fromDay(toDay(next) + rhythm.every * 7) : addMonths(next, rhythm.every);
      s.next = next;
      // Kam seit über zwei Rhythmen nichts mehr, ist es wohl beendet
      const gap = rhythm.every * (rhythm.unit === 'w' ? 7 : 30.5);
      if (toDay(rows[rows.length - 1].date) - toDay(last.date) > gap * 1.6 + 5) return;
      out.push(s);
    };
    groupBy(rows, (r) => (r.cents > 0 ? '+' : '-') + r.key).forEach((list) => {
      const card = list.every(isCard), abs = list.map((r) => Math.abs(r.cents)), whole = rhythmOf(list.map((r) => r.date)), spreadOk = Math.max(...abs) / Math.min(...abs) <= (list[0].cents > 0 ? 2.5 : 1.7);
      const allSame = abs.every((c) => near(c, abs[0], 0.01));
      if (whole && (allSame || (!card && spreadOk && list.length >= 3)) && (list.length >= 3 || !card)) { add(list, whole, list.length >= 3 ? 'sicher' : 'vermutlich'); return; }
      // Mehrere Verträge beim selben Empfänger: nach Betrag trennen
      const groups = [];
      list.forEach((r) => { const g = groups.find((x) => near(x[0].cents, r.cents, 0.01)); if (g) g.push(r); else groups.push([r]); });
      let any = false;
      groups.forEach((g) => { const r = rhythmOf(g.map((x) => x.date)); if (r && (g.length >= 3 || (!card && list.length <= 6))) { any = true; add(g, r, g.length >= 3 ? 'sicher' : 'vermutlich'); } });
      if (any) return;
      // Nur einmal gesehen, aber der Text spricht für etwas Regelmäßiges
      if (list.length > 4) return;
      groupBy(list, (x) => x.sig).forEach((few) => {
      const r = few[few.length - 1], text = norm(r.name + ' ' + r.purpose), k = classify(r, db.rules);
      const typical = /dauerauftrag|gehalt|lohn|bezuege/.test(r.kind + ' ' + text) || (r.cents < 0 && ((ABO.test(text) && !/tvod|leih/.test(text)) || k.type === 'save' || (!card && k.cat && k.cat !== 'Mobilität')));
      if (!typical || few.length > 2) return;
      // Lange her und typisch jährlich, z. B. eine Versicherung: als Jahreszahlung vorschlagen
      const old = toDay(rows[rows.length - 1].date) - toDay(r.date) > 45;
      if (!old || ['Versicherung', 'Steuern und Gebühren'].includes(k.cat)) add([r], { every: old ? 12 : 1, unit: 'm' }, 'offen');
      });
    });
    const twins = (s) => out.filter((o) => o.base === s.base && (o.type === 'in') === (s.type === 'in')).length > 1;
    return out.filter((s) => !db.ignored.includes(s.key + '|' + s.type) && !(s.split && db.ignored.includes(s.base + '|' + s.type))).map((s) => {
      const same = db.items.filter((x) => (x.key && (x.key === s.key || x.key.split('#')[0] === s.base)) || norm(x.name) === norm(s.name) || (norm(x.name).length > 3 && norm(s.name).includes(norm(x.name)))).filter((x) => (x.type === 'in') === (s.type === 'in'));
      // Erst gleicher Betreff, dann gleicher Betrag. Hat der Empfänger mehrere Zahlungen, reicht der Name allein nicht.
      const byRef = s.sig && same.find((i) => i.key === s.base + '#' + s.sig || (i.sig && i.sig === s.sig && i.key.split('#')[0] === s.base));
      const x = byRef || same.find((i) => near(i.cents, s.cents, 0.01)) || (twins(s) ? undefined : same.find((i) => !i.sig || !s.sig || i.sig === s.sig) || same[0]);
      return { ...s, known: x ? x.id : '', changed: !!x && !s.vary && !near(x.cents, s.cents, 0.01), old: x ? x.cents : 0, isRent: !!x && s.vary };
    }).sort((a, b) => ['in', 'save', 'fix', 'abo'].indexOf(a.type) - ['in', 'save', 'fix', 'abo'].indexOf(b.type) || b.cents - a.cents);
  };

  /* ---------- Überweisungen, die Ansparungen sein könnten ---------- */
  const transfers = (rows, rules) => {
    const list = [];
    groupBy(rows.filter((r) => !isCard(r)), (r) => r.key).forEach((g, key) => {
      const sum = g.reduce((t, r) => t + r.cents, 0), known = ruleFor(g[g.length - 1], rules), rule = known && known.type !== 'share' ? known : null, hit = g.find((r) => saveReason(r));
      const manual = g.some((r) => /ueberweisung|dauerauftrag|umbuchung|uebertrag/.test(r.kind));
      if (!rule && !hit && !manual) return;
      if (rule && rule.type !== 'save' && rule.type !== 'none') return;
      // Reine Gutschriften sind nur dann Rückbuchungen vom Sparkonto, wenn du das selbst markierst
      const on = rule ? rule.type === 'save' : !!hit && g.some((r) => r.cents < 0);
      list.push({ key, ...about(g), name: g[g.length - 1].name, cents: -sum, n: g.length, on, first: on, why: rule ? 'von dir gelernt' : hit ? saveReason(hit) : '' });
    });
    return list.sort((a, b) => (b.on - a.on) || Math.abs(b.cents) - Math.abs(a.cents));
  };
  // Gutschriften, mit denen andere ihren Anteil bezahlen könnten. Vorgemerkt sind deine Personen und was du früher markiert hast.
  const shares = (rows, rules, isPerson) => [...groupBy(rows.filter((r) => r.cents > 0 && !isCard(r)), (r) => r.key)].map(([key, g]) => {
    const last = g[g.length - 1], rule = ruleFor(last, rules);
    if ((rule && (rule.type === 'in' || rule.type === 'save')) || classify(last, {}).cat) return null;
    const on = rule ? rule.type === 'share' : isPerson(last);
    return { key, ...about(g), name: last.name, cents: g.reduce((t, r) => t + r.cents, 0), n: g.length, on, first: on };
  }).filter(Boolean).sort((a, b) => (b.on - a.on) || b.cents - a.cents);
  // Wie zählt eine Buchung? b geschäftlich, s zurückgelegt, h Anteil anderer, i Eingang, o Ausgabe, x zählt nicht mit
  const kindOf = (r, saveKeys, shareKeys) => r.out ? 'x' : r.biz ? 'b' : saveKeys.has(r.key) && !isCard(r) ? 's' : r.cents > 0 && shareKeys.has(r.key) && !isCard(r) ? 'h' : r.cents > 0 ? 'i' : 'o';
  const count = (m, cents, kind, times = 1) => {
    const c = cents * times;
    if (kind === 's') m.saved -= c; else if (kind === 'h') { m.shared += c; m.out -= c; } else if (kind === 'i') m.in += c; else if (kind === 'o') m.out -= c;
  };
  const monthly = (rows, saveKeys, shareKeys = new Set()) => {
    const months = {};
    if (!rows.length) return months;
    rows.forEach((r) => {
      const m = months[r.date.slice(0, 7)] ||= { in: 0, out: 0, saved: 0, shared: 0, n: 0, partial: false, hand: false, seen: {}, gaps: false }, k = kindOf(r, saveKeys, shareKeys);
      m.n++;
      m.seen[r.fp] = k;
      count(m, r.cents, k);
    });
    // Erster und letzter Monat der Datei können angeschnitten sein
    const first = rows[0].date, last = rows[rows.length - 1].date, end = fromDay(toDay(shiftMonth(last.slice(0, 7), 1) + '-01') - 1);
    if (Number(first.slice(8)) > 4) months[first.slice(0, 7)].partial = true;
    if (toDay(end) - toDay(last) > 3 || last.slice(0, 7) === thisMonth()) months[last.slice(0, 7)].partial = true;
    return months;
  };
  // Gespeicherten Monat ergänzen: Neues kommt dazu, anders Zugeordnetes wird umgebucht, der Rest bleibt.
  // Mit only werden nur Buchungen umgebucht, die neu geschäftlich sind oder nicht mitzählen, oder umgekehrt.
  const extend = (old, fresh, rows, saveKeys, shareKeys, only = false) => {
    const m = { ...old, seen: { ...old.seen }, gaps: !old.seen || old.gaps === true };
    let added = 0, moved = 0;
    rows.forEach((r) => {
      const now = kindOf(r, saveKeys, shareKeys), was = m.seen[r.fp];
      if (was === now) return;
      if (only) {
        if (!'bx'.includes(now) && !(was && 'bx'.includes(was))) return;
        // In lückenhaften Monaten steckt die Buchung als private Zahl schon drin
        if (!was && !m.gaps) return;
        count(m, r.cents, was || (r.cents > 0 ? 'i' : 'o'), -1);
        moved++;
      } else if (was) { count(m, r.cents, was, -1); moved++; } else { m.n++; added++; }
      count(m, r.cents, now);
      m.seen[r.fp] = now;
    });
    if (!only) m.partial = old.partial && fresh.partial;
    return { m, added, moved };
  };
  return { setRule, saveReason, forgetWrong, extend, isCard, read, rowsOf, recall, find, transfers, shares, monthly, FIELDS, whoIs, classify, cents, day, parseCsv, guess };
})();
