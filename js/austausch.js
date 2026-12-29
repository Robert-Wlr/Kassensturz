'use strict';

/* Austausch: Excel, Abostapel und verschlüsselte Sicherung */
const Exchange = (() => {
  const STYLES = '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts>'
    + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'
    + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2438E8"/></patternFill></fill></fills>'
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5">'
    + [[0, 0, 0], [0, 1, 2], [164, 0, 0], [14, 0, 0], [1, 0, 0]].map(([f, a, b]) => `<xf numFmtId="${f}" fontId="${a}" fillId="${b}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`).join('')
    + '</cellXfs><cellStyles count="1"><cellStyle name="Standard" xfId="0" builtinId="0"/></cellStyles>';
  const ZERO = toDay('1899-12-30');
  const COLS = [['Bereich', 14, 0], ['Name', 28, 0], ['Betrag in Euro', 16, 2], ['Rhythmus', 18, 0], ['Kategorie', 22, 0], ['Personen', 10, 4], ['Mein Anteil', 14, 2], ['Geteilt mit', 26, 0], ['Nächster Termin', 16, 3], ['Auf Monate verteilt', 18, 0], ['Zählt mit', 11, 0], ['Vertragsende', 14, 3], ['Kündigungsfrist', 15, 0], ['Im Schnitt pro Monat', 20, 2]];
  const UNITS = { d: ['Tag', 'Tage'], w: ['Woche', 'Wochen'], m: ['Monat', 'Monate'] };
  const itemsExcel = () => Xlsx.write({
    name: 'Kassensturz', columns: COLS.map(([, w, s]) => [w, s]), styles: STYLES,
    lists: [['A2:A1000', ['Einkünfte', 'Fixkosten', 'Abo', 'Ansparung']], ['J2:K1000', ['ja', 'nein']]],
    rows: [COLS.map(([t]) => [t, 1]), ...['in', 'fix', 'abo', 'save'].flatMap((t) => DB.items.filter((x) => x.type === t)).map((x) => {
      const day = (iso) => iso ? [toDay(iso) - ZERO, 3] : null;
      return [[{ in: 'Einkünfte', fix: 'Fixkosten', abo: 'Abo', save: 'Ansparung' }[x.type], 0], [x.name, 0], [x.cents / 100, 2], [rhythmText(x), 0], [x.cat, 0], [x.members, 4], x.own === null && x.ownPct === null ? null : [Math.round(share(x)) / 100, 2], [People.names(x).join(', '), 0], day(nextDate(x)), [x.spread ? 'ja' : 'nein', 0], [x.counted && (x.type !== 'save' || x.deduct) ? 'ja' : 'nein', 0], day(x.end), [x.notice ? x.notice + ' ' + UNITS[x.noticeUnit][x.notice === 1 ? 0 : 1] : '', 0], [Math.round(average(x)) / 100, 2]];
    })]
  });
  const monthsExcel = () => Xlsx.write({
    name: 'Rückblick', columns: [[18, 0], [16, 2], [16, 2], [34, 2], [16, 2], [16, 2], [20, 0]], styles: STYLES,
    rows: [['Monat', 'Eingang', 'Ausgegeben', 'Anteil anderer (schon abgezogen)', 'Zurückgelegt', 'Übrig', 'Hinweis'].map((t) => [t, 1]), ...Object.keys(DB.months).sort().map((k) => { const m = Biz.month(k); return [[monthName(k), 0], [m.in / 100, 2], [m.out / 100, 2], [m.shared / 100, 2], [m.saved / 100, 2], [(m.in - m.out) / 100, 2], [m.partial ? 'unvollständig' : '', 0]]; })]
  });

  const bizExcel = () => Xlsx.write({
    name: 'Geschäftlich', columns: [[13, 3], [30, 0], [44, 0], [14, 2], [14, 2], [20, 0]], styles: STYLES,
    rows: [['Datum', 'Von oder an', 'Betreff', 'Einnahme', 'Ausgabe', 'Herkunft'].map((t) => [t, 1]), ...[...DB.biz.entries].sort((a, b) => a.date < b.date ? -1 : 1).map((e) => [[toDay(e.date) - ZERO, 3], [e.name, 0], [e.text, 0], e.cents > 0 ? [e.cents / 100, 2] : null, e.cents < 0 ? [-e.cents / 100, 2] : null, [e.fp ? 'Bankdatei' : 'von Hand', 0]])]
  });

  const rhythmFrom = (text) => {
    const t = norm(text), n = parseInt((/\d+/.exec(t) || ['1'])[0], 10);
    if (/^monat/.test(t)) return { every: 1, unit: 'm' };
    if (/^(jahr|jaehr)/.test(t)) return { every: 12, unit: 'm' };
    if (/^halb/.test(t)) return { every: 6, unit: 'm' };
    if (/^(viertel|quartal)/.test(t)) return { every: 3, unit: 'm' };
    if (/woche|woech/.test(t)) return { every: n, unit: 'w' };
    if (/monate/.test(t)) return { every: n, unit: 'm' };
    return null;
  };
  const cellDate = (v, d1904) => typeof v === 'number' ? (v > 1 && v < 2900000 ? fromDay(Math.floor(v) + ZERO + (d1904 ? 1462 : 0)) : '') : Bank.day(v);
  const yes = (v, or) => { const t = norm(v); return t ? /^(j|ja|x|1|wahr|true)$/.test(t) : or; };
  // Liest die eigene Excel-Datei und die von Abostapel
  const fromExcel = async (file) => {
    const { sheets, date1904 } = await Xlsx.read(file);
    const want = { type: /^bereich/, name: /^name/, price: /^(preis|betrag|vollpreis)/, cycle: /^(rhythmus|abrechnung)/, cat: /^kategorie/, members: /^personen/, own: /^mein anteil/, names: /^geteilt mit/, next: /^(naechster termin|naechste abbuchung)/, spread: /^auf monate/, counted: /^(zaehlt mit|mitrechnen)/, end: /^vertragsende/, notice: /^kuendigungsfrist/, renew: /^verlaengerung/, cancelled: /^gekuendigt/, web: /^website/ };
    for (const rows of sheets) for (const head of rows.slice(0, 20)) {
      const titles = Array.from(head.cells, norm), at = Object.fromEntries(Object.entries(want).map(([k, t]) => [k, titles.findIndex((x) => t.test(x))]));
      if ([at.name, at.price, at.cycle].includes(-1)) continue;
      const items = [];
      let bad = 0;
      rows.slice(rows.indexOf(head) + 1).forEach(({ cells }) => {
        const get = (k) => at[k] < 0 ? '' : cells[at[k]] ?? '', name = String(get('name')).trim();
        if (!name || /^muster:/i.test(name)) return;
        const cents = typeof get('price') === 'number' ? Math.round(get('price') * 100) : parseCents(get('price')), r = rhythmFrom(get('cycle')), t = norm(get('type')), n = /^(\d+)\s*(tag|woche)?/.exec(norm(get('notice')));
        const type = at.type < 0 || /^abo/.test(t) ? 'abo' : /^ein/.test(t) ? 'in' : /^fix/.test(t) ? 'fix' : /^(anspar|zurueck|spar)/.test(t) ? 'save' : '';
        const own = get('own') === '' ? null : typeof get('own') === 'number' ? Math.round(get('own') * 100) : parseCents(get('own')), renew = norm(get('renew'));
        const x = r && type && cleanItem({ type, name, cents, ...r, cat: String(get('cat')), members: Number(get('members')) || 1, own, names: String(get('names')).split(',').map((s) => s.trim()).filter(Boolean), next: cellDate(get('next'), date1904), spread: yes(get('spread'), false), counted: type === 'save' || yes(get('counted'), true), deduct: type !== 'save' || yes(get('counted'), true), end: cellDate(get('end'), date1904), notice: n ? Number(n[1]) : 0, noticeUnit: n && n[2] ? { t: 'd', w: 'w' }[n[2][0]] : 'm', renew: /^end/.test(renew) ? 0 : parseInt(renew, 10) || 1, cancelled: yes(get('cancelled'), false), look: get('web') ? { web: String(get('web')) } : null });
        if (x) items.push(x); else bad++;
      });
      return { items, bad };
    }
    return null;
  };

  /* Abostapel: gleiches Format wie dessen Backup. Hinaus gehen ausschließlich Abos. */
  const toAbostapel = () => ({
    app: 'abostapel', version: 2, saved: new Date().toISOString(),
    items: DB.items.filter((x) => x.type === 'abo').map((x, i) => {
      const year = !isMonthly(x), f = x.unit === 'w' ? 365.25 / 7 / x.every : 12 / x.every, look = x.look || {};
      // Abostapel kennt nur monatlich und jährlich. Andere Rhythmen werden aufs Jahr umgerechnet.
      return { id: x.id, name: x.name, cents: Math.max(1, Math.round(year ? x.cents * f : x.cents)), yearly: year, counted: x.counted, members: x.members, own: x.members < 2 || (x.own === null && x.ownPct === null && x.shares.every((s) => s.c === null && s.p === null)) ? null : Math.round(share(x) * (year ? f : 1)), names: People.names(x), due: nextDate(x), cancelled: x.cancelled, start: look.start || '', term: look.term || 0, end: x.end, notice: x.notice, unit: x.noticeUnit, renew: x.renew, lead: x.lead, web: look.web || '', custom: look.custom || ['#5B3FD6', '#F26B1D', '#0B7A5B', '#F7A8C9', '#8A1C4A', '#A9B8D0'][i % 6], ownColor: look.ownColor === true, useBrand: look.useBrand !== false, brand: look.brand || null, image: look.image || '' };
    })
  });
  const fromAbostapel = (raw) => raw && ['abostapel', 'meine-abos'].includes(raw.app) && Array.isArray(raw.items) ? raw.items.map((x) => {
    if (!x || typeof x !== 'object') return null;
    // Bei Dateien des ursprünglichen Abostapels ist „due“ bei Gekündigtem das Ende
    const old = x.members === undefined && x.end === undefined;
    return cleanItem({ id: x.id, type: 'abo', name: x.name, cents: x.cents, every: x.yearly ? 12 : 1, unit: 'm', counted: x.counted, members: x.members, own: x.own, names: x.names, next: old && x.cancelled ? '' : x.due, cancelled: x.cancelled, end: x.end || (old && x.cancelled ? x.due : ''), notice: x.notice, noticeUnit: x.unit, renew: x.renew, lead: x.lead, look: x });
  }).filter(Boolean) : null;
  // Gleiche Abos (Kennung oder Name) werden aktualisiert, eigene Angaben von Kassensturz bleiben erhalten
  const merge = (list) => {
    const items = [...DB.items];
    let added = 0, updated = 0;
    list.forEach((x) => {
      const i = items.findIndex((y) => y.type === x.type && (y.id === x.id || norm(y.name) === norm(x.name)));
      if (i < 0) { items.push(items.some((y) => y.id === x.id) ? { ...x, id: newId() } : x); added++; return; }
      const old = items[i], history = old.cents !== x.cents && old.every === x.every && old.unit === x.unit ? [...old.history, { date: today(), cents: old.cents }] : old.history;
      // Wer sich hier wie beteiligt, weiß nur Kassensturz
      const kept = old.shares.length ? { shares: old.shares, payer: old.payer, members: Math.max(old.shares.length + 1, x.members), own: old.own, ownPct: old.ownPct, names: x.members > old.shares.length + 1 ? x.names : [] } : {};
      items[i] = cleanItem({ ...old, ...x, ...kept, id: old.id, history, key: old.key, sig: old.sig, ref: old.ref, checked: old.checked, seen: old.seen, trial: old.trial, until: old.until, cat: x.cat || old.cat, spread: old.spread, look: { ...old.look, ...x.look } });
      updated++;
    });
    return { items, added, updated };
  };

  const offer = async (blob, name) => {
    const file = new File([blob], name, { type: blob.type });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    UI.toast(name + ' gespeichert.');
  };
  return { itemsExcel, monthsExcel, bizExcel, fromExcel, toAbostapel, fromAbostapel, merge, offer };
})();
