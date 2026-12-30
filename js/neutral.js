'use strict';

/* Zählt nicht mit: Buchungen, die weder Einnahme noch Ausgabe sind, etwa Umbuchungen zwischen eigenen Konten oder geparktes Geld.
   Gemerkt werden nur Prüfziffern und, wenn du es willst, der Name für alle künftigen Buchungen. */
const Neutral = (() => {
  const list = (a) => [...new Set((Array.isArray(a) ? a : []).filter((k) => typeof k === 'string' && /^[a-z0-9]{1,20}$/.test(k)))].slice(-3000);
  const clean = (d) => {
    d = d && typeof d === 'object' ? d : {};
    return { on: list(d.on), off: list(d.off), names: Object.fromEntries(Object.entries(d.names || {}).filter(([, n]) => typeof n === 'string' && n).map(([k, n]) => [k.slice(0, 161), n.slice(0, 80)])) };
  };
  // Dreiweg-Abgleich: Neues von beiden Geräten bleibt, auf einem Gerät Entferntes geht
  const merge = (b, m, t) => {
    const both = (x, y, z) => [...new Set([...y, ...z])].filter((k) => (y.includes(k) && z.includes(k)) || !x.includes(k)), names = { ...t.names, ...m.names };
    return { on: both(b.on, m.on, t.on), off: both(b.off, m.off, t.off), names: Object.fromEntries(both(Object.keys(b.names), Object.keys(m.names), Object.keys(t.names)).map((k) => [k, names[k]])) };
  };
  const keyOf = (r) => (r.cents > 0 ? '+' : '-') + r.key;
  // Derselbe Name kann je nach Datei mit oder ohne Betreff geführt werden
  const nameKey = (r) => { const s = r.cents > 0 ? '+' : '-'; return [s + r.key, s + r.base + '#' + r.sig, s + r.base].find((k) => DB.out.names[k]); };
  // Setzt an jeder Zeile out (zählt nicht mit). over sind deine Haken in diesem Durchgang.
  const mark = (rows, over) => {
    const on = new Set(DB.out.on), off = new Set(DB.out.off), biz = new Set(DB.biz.entries.map((e) => e.fp));
    rows.forEach((r) => { r.outBefore = on.has(r.fp); r.out = over.has(r.fp) ? over.get(r.fp) : r.outBefore || (!off.has(r.fp) && !biz.has(r.fp) && !!nameKey(r)); r.outWhy = ''; });
  };
  const hints = (rows, skip) => {
    const off = new Set(DB.out.off);
    rows.forEach((r) => {
      if (r.biz || r.outBefore || off.has(r.fp) || nameKey(r) || skip(r)) return;
      const t = norm([r.kind, r.name, r.purpose].join(' ')).replace(/\b(eref|mref|cred|iban|bic)\b.*$/, '');
      r.outWhy = /\bumbuchung|\buebertrag\b|eigenes konto|kontoausgleich/.test(t) ? 'sieht nach einer Umbuchung aus' : r.cents > 0 && /kreditkarte/.test(t) && !/erstattung|gutschrift aus|retoure/.test(t) ? 'kommt von einer Kreditkarte' : '';
    });
  };
  const apply = (rows, always) => {
    const o = DB.out, on = new Set(o.on), off = new Set(o.off);
    rows.forEach((r) => {
      if (r.out) { on.add(r.fp); off.delete(r.fp); } else { on.delete(r.fp); if (r.outWhy || r.outBefore || nameKey(r)) off.add(r.fp); }
    });
    always.forEach((name, k) => { if (name) o.names[k] = name; else delete o.names[k]; });
    // Ganz abgewählt: Der Name gilt nicht mehr
    const by = {};
    rows.forEach((r) => { const k = nameKey(r); if (k && !always.get(k)) (by[k] ||= []).push(r); });
    Object.entries(by).forEach(([k, l]) => { if (!l.some((r) => r.out)) delete o.names[k]; });
    DB.out = clean({ on: [...on], off: [...off], names: o.names });
  };
  return { clean, merge, keyOf, nameKey, mark, hints, apply };
})();
