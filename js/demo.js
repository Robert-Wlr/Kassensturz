'use strict';

/* Demo: erfundene Posten und eine erfundene Bankdatei im Format der GLS Bank. Die Daten sind auf heute bezogen,
   liegen nur im Arbeitsspeicher und verschwinden, sobald du deinen eigenen Kassensturz anlegst. */
const Demo = (() => {
  const day = (back, d) => { const ym = shiftMonth(thisMonth(), -back), last = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0)).getUTCDate(); return ym + '-' + String(Math.min(d, last)).padStart(2, '0'); };
  const ahead = (n) => fromDay(toDay(today()) + n);
  const now = (d) => { const iso = day(0, d); return iso > today() ? today() : iso; };
  const db = () => {
    const months = {};
    // Rückblick für die 12 Monate vor der Musterdatei. Feste Werte, damit die Demo immer gleich aussieht.
    [[21, 34], [34, 40], [-12, 40], [18, 40], [9.500, 40], [-26, 40], [6, 40], [-41, 0], [29, 40], [33, 40], [15, 40], [-8.500, 40]].forEach(([rest, saved], i) => {
      const income = 285000;
      months[shiftMonth(thisMonth(), -(24 - i))] = { in: income, out: income - Math.round(rest * 1000), saved: saved * 1000, shared: 66000, n: 61 + (i * 7) % 23, partial: false, hand: false };
    });
    return cleanDb({
      people: [{ id: 'p-alex', name: 'Alex', agreed: { cents: 66000, date: ahead(-60) } }],
      items: [
        { type: 'in', name: 'Gehalt', cents: 285000, cat: 'Gehalt', key: 'muster arbeitgeber' },
        { type: 'fix', name: 'Miete', cents: 124000, members: 2, names: ['Alex'], cat: 'Wohnen', key: 'hausverwaltung muster' },
        { type: 'fix', name: 'Strom', cents: 4500, members: 2, names: ['Alex'], cat: 'Energie', key: 'stadtwerke beispielstadt' },
        { type: 'fix', name: 'Kfz-Versicherung', cents: 62400, every: 12, next: day(-2, 1), cat: 'Versicherung', key: 'beispiel versicherung' },
        { type: 'fix', name: 'Internet', cents: 3500, members: 2, names: ['Alex'], key: 'netz beispiel', cat: 'Internet und Telefon' },
        { type: 'fix', name: 'Laptop-Rate', cents: 5900, key: 'technik finanz', cat: 'Rate oder Kredit', until: day(-7, 15) },
        { type: 'abo', name: 'Fitnessstudio', cents: 2990, key: 'fitness beispiel', cat: 'Sport', end: ahead(38), notice: 1, renew: 12, lead: 14, checked: ahead(-20) },
        { type: 'abo', name: 'Serien', cents: 1999, members: 4, names: ['Ben'], cat: 'Streaming', history: [{ date: ahead(-12), cents: 1799 }] },
        { type: 'abo', name: 'Musik', cents: 1099, cat: 'Streaming', checked: ahead(-200) },
        { type: 'abo', name: 'Cloudspeicher', cents: 299, cat: 'Software' },
        { type: 'save', name: 'ETF-Sparplan', cents: 25000, cat: 'ETF und Aktien', key: 'muster broker bank' },
        { type: 'save', name: 'Urlaub', cents: 15000, key: 'robin muster#tagesgeld urlaub', sig: 'tagesgeld urlaub', cat: 'Sparziel', goal: 240000, saved: 135000 }
      ], months,
      biz: { on: true, asked: true, tax: 30, words: [{ id: 'w1', text: 'Musterakademie', side: 'both' }, { id: 'w2', text: 'Webhosting Beispiel', side: 'out' }],
        entries: [{ id: 'e1', date: now(4), cents: 65000, name: 'Musterakademie', text: 'Workshop' }, { id: 'e2', date: now(2), cents: -3810, name: 'Bahn', text: 'Fahrt zum Workshop' }] }
    });
  };
  // Bankdatei: 12 volle Monate mit Gehalt, Fixem, Abos, Ansparungen und Alltag
  const csv = () => {
    const rows = [], put = (back, d, who, kind, text, cents) => { const iso = day(back, d); if (iso <= today()) rows.push([iso, who, kind, text, cents]); };
    const shops = [['Supermarkt Muster', 'Kartenzahlung girocard', [38, 64, 27, 51, 73, 44]], ['SumUp', 'Kartenzahlung girocard', [4.500, 12.800, 9.200]], ['Tankstelle Beispiel', 'Kartenzahlung girocard', [62, 58]], ['Bargeldauszahlung', 'Auszahlung girocard', [100]]];
    for (let b = 12; b >= 1; b--) {
      put(b, 1, 'Hausverwaltung Muster', 'Dauerauftrag', 'Miete Musterweg 1', -124000);
      put(b, 3, 'Alex Beispiel', 'Dauerauftragsgutschr.', 'Anteil Wohnung', 66000);
      put(b, 2, 'MUSTER BROKER BANK AG', 'Dauerauftrag', 'Sparplan ETF Welt', -25000);
      put(b, 2, 'Robin Muster', 'Dauerauftrag', 'Tagesgeld Urlaub', -15000);
      put(b, 2, 'Robin Muster', 'Dauerauftrag', 'Rücklage Auto', -5000);
      put(b, 3, 'Stadtwerke Beispielstadt GmbH', 'Basislastschrift', 'Abschlag Strom Vertrag 4711 Rechnung ' + (880000000000 + b * 7411) + ' EREF: R' + b + '77A0123456', -4800);
      put(b, 5, 'Netz Beispiel GmbH', 'Basislastschrift', 'Internet Rechnung', -3500);
      put(b, 9, 'PayPal Europe S.a.r.l. et Cie S.C.A', 'Basislastschrift', '1055/PP.1234.PP/. Musik Beispiel, Ihr Einkauf bei Musik Beispiel EREF: 1055', -1099);
      put(b, 12, 'Serien Streaming Beispiel', 'Basislastschrift', 'Abo Premium', b > 3 ? -1799 : -1999);
      put(b, 14, 'DZ BANK AG', 'Kartenzahlung Debit MC', 'Hoerbuch Abo Beispiel.J72VR4RN5/Musterstr 6/BERLIN/DE/0', -995);
      put(b, 15, 'Fitness Beispiel GmbH', 'Basislastschrift', 'Mitgliedsbeitrag', -2990);
      put(b, 15, 'Technik Finanz', 'Basislastschrift', 'Rate ' + (13 - b) + ' Laptop', -5900);
      // Nebenprojekt
      put(b, 15, 'Webhosting Beispiel', 'Basislastschrift', 'Paket Start Rechnung ' + (5100 + b), -1190);
      if ([11, 9, 6, 4, 1].includes(b)) put(b, 4, 'Musterakademie GmbH', 'Gutschrift', 'Workshop ' + monthName(shiftMonth(thisMonth(), -b), false), [65000, 0, 0, 48000, 0, 78000, 0, 0, 65000, 0, 32000][b - 1]);
      if (b % 3 === 1) put(b, 12, 'Verlag Beispiel', 'Gutschrift', 'Honorar Abrechnung ' + (1 + b % 4) + '. Quartal', 48000);
      if (b === 2 || b === 7) put(b, 18, 'Fachbuch Beispiel', 'Basislastschrift', 'Bestellung Unterlagen', -6400);
      put(b, 27, 'MUSTER ARBEITGEBER GMBH', 'Gehalt/Rente', 'Lohn Gehalt', 285000);
      if (b % 3 === 1) put(b, 20, 'Beitragsservice Muster', 'Basislastschrift', 'Rundfunkbeitrag', -5508);
      if (b === 10) put(b, 1, 'Beispiel Versicherung AG', 'Basislastschrift', 'Kfz-Versicherung Jahresbeitrag', -62400);
      const extra = { 11: ['Möbelhaus Muster', 139000], 8: ['Autowerkstatt Beispiel', 128000], 5: ['Reisebüro Muster', 174000], 2: ['Elektromarkt Muster', 54900], 1: ['Geschenkeladen Beispiel', 112000] }[b];
      if (extra) put(b, 8, extra[0], 'Kartenzahlung girocard', '', -extra[1]);
      put(b, 18, 'Versandhaus Muster', 'Basislastschrift', 'Bestellung ' + (b * 7919), -Math.round(49000 + ((b * 37) % 23) * 1700));
      shops.forEach(([who, kind, list], s) => list.forEach((v, i) => put(b, 4 + i * 4 + s, who, kind, s === 1 ? ['Café Beispiel/Musterplatz 2', 'Bäckerei Muster/Musterweg 5', 'Eisdiele/Musterallee 1'][i] : '', -Math.round(v * (100 + ((b * 13 + i * 29 + s * 7) % 60))))));
    }
    rows.sort((a, b) => a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0);
    let saldo = 842317;
    const de = (c) => String(c / 100).replace('.', ',');
    const head = 'Bezeichnung Auftragskonto;IBAN Auftragskonto;BIC Auftragskonto;Bankname Auftragskonto;Buchungstag;Valutadatum;Name Zahlungsbeteiligter;IBAN Zahlungsbeteiligter;BIC (SWIFT-Code) Zahlungsbeteiligter;Buchungstext;Verwendungszweck;Betrag;Waehrung;Saldo nach Buchung;Bemerkung;Gekennzeichneter Umsatz;Glaeubiger ID;Mandatsreferenz';
    return '\ufeff' + [head, ...rows.map(([iso, who, kind, text, c]) => { const line = ['Musterkonto', '', '', 'Musterbank', german(iso), german(iso), who, '', '', kind, text, de(c), 'EUR', de(saldo), '', '', '', ''].join(';'); saldo -= c; return line; })].join('\r\n') + '\r\n';
  };
  return { db, csv, file: () => new File([csv()], 'muster-umsaetze.csv', { type: 'text/csv' }) };
})();
