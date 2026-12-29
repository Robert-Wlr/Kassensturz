'use strict';

/* Erinnerung an Kündigungsfristen: Google Kalender per Link, Mail über ein Skript im eigenen Google-Konto.
   Das Skript bekommt nur Posten, bei denen „Auch per Mail erinnern“ angehakt ist. */
const Remind = (() => {
  const STAND = 'kassensturz-mail-stand', APP = 'https://robert-wlr.github.io/Kassensturz/';
  // Erinnerungstag laut Einstellung. Ist der schon vorbei, drei Tage vor der Frist oder heute.
  const dayFor = (x, deadline) => {
    const wish = fromDay(toDay(deadline) - x.lead);
    return wish >= today() ? wish : daysTo(deadline) > 3 ? fromDay(toDay(deadline) - 3) : today();
  };
  const price = (x) => euro(share(x)) + ' ' + (isMonthly(x) ? 'im Monat' : rhythmText(x));
  const event = (x) => {
    const c = contractOf(x);
    return c && c.deadline ? { day: dayFor(x, c.deadline), title: x.name + ' kündigen, möglich bis ' + german(c.deadline), text: 'Kostet ' + price(x) + '. Vertragsende: ' + german(c.end) + '.' } : null;
  };
  const googleLink = (x) => {
    const e = event(x);
    if (!e) return '';
    const d = e.day.replace(/-/g, '');
    // Mit Uhrzeit statt ganztägig: Dafür meldet sich Google Kalender von selbst
    return 'https://calendar.google.com/calendar/render?' + Object.entries({ action: 'TEMPLATE', text: e.title, dates: d + 'T090000/' + d + 'T091500', ctz: 'Europe/Berlin', details: e.text }).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  };
  const icsFile = (x) => {
    const e = event(x), d = e.day.replace(/-/g, ''), t = (s) => s.replace(/([\\;,])/g, '\\$1');
    return new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kassensturz//DE', 'BEGIN:VEVENT', 'UID:' + newId() + '@kassensturz', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART:' + d + 'T090000', 'DTEND:' + d + 'T091500', 'SUMMARY:' + t(e.title), 'DESCRIPTION:' + t(e.text), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + t(e.title), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')], { type: 'text/calendar' });
  };

  /* ---------- Mail ---------- */
  const on = () => !!(DB.mail && DB.mail.to && DB.mail.url);
  // Bei Verträgen, die sich verlängern, gleich die nächsten drei Fristen, damit die Mail auch kommt, wenn du die App lange nicht öffnest
  const list = () => DB.items.filter((x) => x.mail && (x.type === 'abo' || x.type === 'fix')).flatMap((x) => {
    const c = contractOf(x);
    if (!c || !c.deadline) return [];
    return Array.from({ length: x.renew >= 3 ? 3 : 1 }, (_, i) => {
      const end = addMonths(c.end, i * x.renew), deadline = beforeEnd(end, x.notice, x.noticeUnit);
      return { id: x.id + '-' + deadline, date: i ? fromDay(toDay(deadline) - x.lead) : dayFor(x, deadline), until: deadline, subject: x.name + ' kündigen? Möglich bis ' + german(deadline),
        text: x.name + ' kostet dich ' + price(x) + '.\n\nLetzter Tag zum Kündigen: ' + german(deadline) + '\nVertragsende: ' + german(end) + '\n\nBrauchst du es noch?\n\n' + APP };
    });
  });
  const ERRORS = { key: 'Das Skript gehört zu einem anderen Kassensturz. Kopiere es hier neu, ersetze den Text im Google-Editor und stelle eine neue Version bereit.', einrichten: 'Im Skript fehlt noch Schritt 3: Führe dort einmal „einrichten“ aus.', mail: 'Google konnte an diese Adresse nichts senden. Prüfe sie.' };
  const call = async (setup, body) => {
    let data;
    const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 30000);
    try {
      // Als einfacher Text ohne eigene Kopfzeilen, sonst lehnt Google die Anfrage ab
      const res = await fetch(setup.url, { method: 'POST', body: JSON.stringify({ ...body, key: setup.key, to: setup.to }), credentials: 'omit', signal: abort.signal });
      data = await res.json();
    } catch { throw new Error('Das Skript antwortet nicht. Prüfe Internet und Adresse und ob beim Bereitstellen als Zugriff „Jeder“ gewählt ist.'); } finally { clearTimeout(timer); }
    if (!data || !data.ok) throw new Error(ERRORS[data && data.error] || 'Das Skript meldet einen Fehler. Kopiere es neu und stelle es noch einmal bereit.');
  };
  const hash = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, '0')).join('');
  let busy = false, again = false, error = '', timer = 0;
  // Überträgt nur, wenn sich etwas geändert hat. Klappt es nicht, folgt der nächste Versuch beim Entsperren oder sobald wieder Internet da ist.
  const sync = async () => {
    if (!Vault.isOpen() || !on()) return;
    if (busy) { again = true; return; }
    busy = true;
    const setup = { ...DB.mail }, reminders = list();
    try {
      const state = await hash(JSON.stringify([setup, reminders]));
      if (store.get(STAND) !== state) { await call(setup, { action: 'sync', reminders }); store.set(STAND, state); }
      error = '';
    } catch (e) { error = e.message; }
    busy = false;
    if (again) { again = false; sync(); }
  };
  const changed = () => { clearTimeout(timer); timer = setTimeout(sync, 2000); };
  const test = (setup) => call(setup, { action: 'test' });
  const stop = (setup) => call(setup, { action: 'sync', reminders: [] }).then(() => store.del(STAND));
  const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
  window.addEventListener('online', sync);

  const script = (key) => String.raw`// Mail-Erinnerung für Kassensturz. Läuft in deinem eigenen Google-Konto.
// Einfügen, speichern, „einrichten“ einmal ausführen, dann als Web-App bereitstellen (ausführen als „Ich“, Zugriff „Jeder“).
var SCHLUESSEL = '__KEY__'; // nur Anfragen aus deinem Kassensturz werden angenommen

function einrichten() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('taeglich').timeBased().everyDays(1).atHour(7).create();
  Logger.log('Fertig. Mails heute noch möglich: ' + MailApp.getRemainingDailyQuota());
}

function doPost(e) {
  var sperre = LockService.getScriptLock();
  sperre.waitLock(20000);
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.key !== SCHLUESSEL) return antwort({ ok: false, error: 'key' });
    if (!ScriptApp.getProjectTriggers().length) return antwort({ ok: false, error: 'einrichten' });
    if (d.action === 'test') {
      try { MailApp.sendEmail(d.to, 'Kassensturz: Test', 'Es klappt. Ab jetzt erinnere ich dich hier an Kündigungsfristen.', { name: 'Kassensturz' }); } catch (x) { return antwort({ ok: false, error: 'mail' }); }
      return antwort({ ok: true });
    }
    if (d.action !== 'sync' || !Array.isArray(d.reminders)) return antwort({ ok: false });
    var p = PropertiesService.getScriptProperties(), alt = p.getProperties(), neu = { an: String(d.to) };
    d.reminders.slice(0, 200).forEach(function (r) {
      neu['r_' + r.id] = JSON.stringify(r);
      if (alt['s_' + r.id]) neu['s_' + r.id] = alt['s_' + r.id]; // schon verschickt
    });
    p.setProperties(neu, true);
    verschicken();
    return antwort({ ok: true });
  } finally { sperre.releaseLock(); }
}

function taeglich() {
  var sperre = LockService.getScriptLock();
  sperre.waitLock(20000);
  try { verschicken(); } finally { sperre.releaseLock(); }
}

function verschicken() {
  var p = PropertiesService.getScriptProperties(), alle = p.getProperties(), heute = Utilities.formatDate(new Date(), 'Europe/Berlin', 'yyyy-MM-dd');
  Object.keys(alle).forEach(function (k) {
    if (k.indexOf('r_') !== 0) return;
    var r = JSON.parse(alle[k]), id = k.slice(2);
    if (alle['s_' + id] || r.date > heute || r.until < heute) return;
    MailApp.sendEmail(alle.an, r.subject, r.text, { name: 'Kassensturz' });
    p.setProperty('s_' + id, heute);
  });
}

function antwort(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
`.replace('__KEY__', key);
  return { event, googleLink, icsFile, on, list, sync, changed, test, stop, newKey, script, error: () => error };
})();
