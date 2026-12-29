'use strict';

/* Gemeinsame Kosten: Wer trägt welchen Posten mit, und was macht das pro Person in einer Summe?
   Ein Posten kennt seine Beteiligten (x.shares) und wer die Rechnung bezahlt (x.payer: 'me' oder eine Person). */
const People = (() => {
  const get = (id) => DB.people.find((p) => p.id === id);
  const nameOf = (id) => (get(id) || { name: '?' }).name;
  const idFor = (name) => { const base = 'p-' + norm(name).replace(/[^a-z0-9]+/g, '-'); let id = base, n = 2; while (get(id)) id = base + '-' + n++; return id; };
  const add = (name) => {
    const n = catName(name), same = DB.people.find((p) => norm(p.name) === norm(n));
    if (!n || same) return same || null;
    const p = { id: idFor(n), name: n, exact: false, agreed: null };
    DB.people.push(p);
    return p;
  };
  const shareable = () => DB.items.filter((x) => (x.type === 'fix' || x.type === 'abo') && !isOver(x));
  // Zeilen für eine Person. Plus: Sie überweist dir. Minus: Sie bezahlt die Rechnung, du schuldest ihr deinen Anteil.
  const lines = (p, ym = thisMonth()) => shareable().filter((x) => x.counted).map((x) => {
    const times = p.exact ? timesIn(x, ym) : lastDay(x) && lastDay(x).slice(0, 7) < ym ? 0 : perMonth(x), s = splitOf(x);
    const cents = x.payer === p.id ? -s.me : x.payer === 'me' && s.by[p.id] !== undefined ? s.by[p.id] : 0;
    return { x, cents: Math.round(cents * times) };
  }).filter((l) => l.cents);
  // An wen zahlt die Person sonst noch? Das ist deren Sache und kommt in keiner Summe vor.
  const elsewhere = (p) => [...new Set(shareable().filter((x) => x.payer !== 'me' && x.payer !== p.id && x.shares.some((s) => s.id === p.id)).map((x) => nameOf(x.payer)))];
  const net = (p, ym) => lines(p, ym).reduce((t, l) => t + l.cents, 0);
  // Person an- oder abhaken. Platz einer Person ohne Namen wird zuerst besetzt.
  const toggle = (x, id) => {
    const anon = x.members - 1 - x.shares.length;
    if (x.shares.some((s) => s.id === id)) {
      x.shares = x.shares.filter((s) => s.id !== id);
      if (x.payer === id) x.payer = 'me';
      if (!anon) x.members--;
    } else {
      if (x.members >= MAX_MEMBERS && !anon) return false;
      x.shares = [...x.shares, { id, c: null, p: null }];
      if (!anon) x.members++;
    }
    if (x.members < 2) { x.own = null; x.ownPct = null; }
    return true;
  };
  const remove = (id) => {
    DB.items.forEach((x) => { if (x.shares.some((s) => s.id === id)) toggle(x, id); });
    DB.people = DB.people.filter((p) => p.id !== id);
  };
  const letter = (p, ym) => {
    const list = lines(p, ym), sum = net(p, ym), per = p.exact ? 'im ' + monthName(ym) : 'im Monat', row = (l) => l.x.name + (l.cents < 0 ? ' (zahlst du)' : '') + ': ' + num(l.cents) + ' €';
    return 'Hallo ' + p.name + ',\n\nunsere gemeinsamen Kosten ' + per + ':\n\n' + list.map(row).join('\n') + '\n\n' + (!sum ? 'Das gleicht sich genau aus, niemand muss etwas überweisen.' : (sum >= 0 ? 'Zusammen überweist du mir ' + euro(sum) : 'Zusammen überweise ich dir ' + euro(-sum)) + (p.exact ? '.' : ' ' + per + '.'));
  };
  // Gehört eine Buchung aus der Bankdatei zu einer Person, deren Anteil schon verrechnet ist?
  const inBank = (s) => DB.people.find((p) => {
    const first = norm(p.name).split(' ')[0], n = net(p);
    return first.length > 2 && new RegExp('(^|[^a-z])' + first.replace(/[^a-z0-9]/g, '.') + '([^a-z]|$)').test(norm(s.rowsName || s.name)) && (s.type === 'in' ? n > 0 : n < 0);
  });
  const names = (x) => x.shares.map((s) => nameOf(s.id));
  return { get, nameOf, add, idFor, shareable, lines, elsewhere, net, toggle, remove, letter, inBank, names };
})();
