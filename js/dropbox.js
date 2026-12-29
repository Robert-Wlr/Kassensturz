'use strict';

/* Sicherung in Dropbox: Anmeldung mit OAuth und PKCE direkt aus dem Browser, ohne eigenen Server.
   Hochgeladen wird nur der verschlüsselte Tresor. Überschrieben wird nur der Stand, den dieses Gerät kennt, sonst kommt eine Rückfrage. */
const Cloud = (() => {
  const KEY = 'kassensturz-dropbox', BASE = 'kassensturz-abgleich', PKCE = 'kassensturz-dropbox-pkce';
  const read = (k) => { try { return JSON.parse(store.get(k)); } catch { return null; } };
  const write = (k, v) => v ? store.set(k, JSON.stringify(v)) : store.del(k);
  let st = read(KEY), busy = false, again = false, error = '', needLogin = false, timer = 0, changes = 0;
  if (st && !st.rt) st = null;
  const save = () => write(KEY, st);
  // Letzter gemeinsamer Stand mit Dropbox, ebenfalls nur verschlüsselt. Damit lassen sich Änderungen von zwei Geräten zusammenführen.
  const keepBase = (text) => { if (!store.set(BASE, text)) store.del(BASE); };
  const time = (ms) => { const d = new Date(ms), t = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); return (d.toDateString() === new Date().toDateString() ? 'heute um ' : 'am ' + d.toLocaleDateString('de-DE') + ' um ') + t; };
  const home = () => location.origin + location.pathname.replace(/index\.html$/, '');
  const ready = () => !!CONFIG.dropboxKey;
  const status = () => !ready() ? 'Noch nicht eingerichtet. Dafür fehlt der App-Key in config.js, die Anleitung steht im README.'
    : !st ? (error || 'Einmal anmelden. Danach wird jede Änderung automatisch gesichert, verschlüsselt mit deinem Passwort.')
    : busy ? 'Wird gesichert …' : error || (st.dirty ? 'Die letzte Änderung wird gleich gesichert.' : 'Neue Einträge und Änderungen werden automatisch gesichert, verschlüsselt mit deinem Passwort.');
  const last = () => st ? 'Letzte Sicherung: ' + (st.last ? time(st.last) : 'noch keine') : '';
  const paint = () => { if (typeof UI !== 'undefined') UI.cloudChanged(); };

  const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const connect = async () => {
    const verifier = b64(crypto.getRandomValues(new Uint8Array(48))), state = b64(crypto.getRandomValues(new Uint8Array(16)));
    const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    write(PKCE, { verifier, state });
    location.href = 'https://www.dropbox.com/oauth2/authorize?' + new URLSearchParams({ client_id: CONFIG.dropboxKey, response_type: 'code', redirect_uri: home(), code_challenge: challenge, code_challenge_method: 'S256', state, token_access_type: 'offline' });
  };
  // Eine hängende Verbindung darf den Abgleich nicht dauerhaft blockieren
  const limit = (ms = 20000) => AbortSignal.timeout(ms);
  const askToken = async (fields) => {
    const res = await fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST', signal: limit(), body: new URLSearchParams({ client_id: CONFIG.dropboxKey, ...fields }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) throw Object.assign(new Error('login'), { login: res.status >= 400 && res.status < 500 && res.status !== 429 });
    return data;
  };
  const expiry = (d) => Date.now() + ((d.expires_in || 3600) - 60) * 1000;
  // Rückkehr von Dropbox. Liefert eine Meldung für die Oberfläche.
  const finishLogin = async () => {
    const q = new URLSearchParams(location.search), code = q.get('code');
    if (!code && !q.get('error')) return '';
    const pkce = read(PKCE);
    write(PKCE, null);
    history.replaceState(null, '', location.pathname);
    if (!code) return 'Dropbox-Anmeldung abgebrochen.';
    if (!pkce || pkce.state !== q.get('state')) return 'Die Dropbox-Anmeldung passt nicht zu diesem Gerät. Versuche es noch einmal.';
    try {
      const d = await askToken({ code, grant_type: 'authorization_code', redirect_uri: home(), code_verifier: pkce.verifier });
      st = { at: d.access_token, exp: expiry(d), rt: d.refresh_token, rev: '', dirty: Vault.exists(), last: 0 };
      needLogin = false; error = '';
      save();
      if (!Vault.exists()) {
        const f = await download();
        if (!f) return 'In Dropbox liegt noch kein Kassensturz. Leg ein Passwort fest, dann wird er dort gesichert.';
        Vault.put(f.text);
        keepBase(f.text);
        Object.assign(st, { rev: f.rev, dirty: false, last: Date.parse(f.at) });
        save();
        return 'Aus Dropbox geladen. Öffne ihn mit deinem Passwort.';
      }
      return 'Mit Dropbox verbunden.';
    } catch (e) { return e.message === 'scope' ? 'Deiner Dropbox-App fehlen Berechtigungen. Setze im Reiter „Permissions“ die Haken bei files.content.write und files.content.read, drücke „Submit“ und melde dich noch einmal an.' : e.message === 'format' ? 'Die Datei in Dropbox lässt sich nicht lesen.' : 'Die Dropbox-Anmeldung hat nicht geklappt. Versuche es noch einmal.'; }
  };
  const token = async () => {
    if (st.at && Date.now() < st.exp) return st.at;
    const d = await askToken({ grant_type: 'refresh_token', refresh_token: st.rt });
    Object.assign(st, { at: d.access_token, exp: expiry(d) });
    save();
    return st.at;
  };
  const call = async (url, headers, body) => {
    const res = await fetch(url, { method: 'POST', signal: limit(/content\./.test(url) ? 60000 : 20000), headers: { Authorization: 'Bearer ' + await token(), ...headers }, body });
    if (res.status === 409) return null;
    if (!res.ok) {
      const why = await res.text().catch(() => ''), scope = /required[ _]scope\W+([a-z_.]+)/i.exec(why);
      if (res.status === 401) { st.at = ''; save(); }
      // Fehlt der Dropbox-App eine Berechtigung, kommt je nach Fall 400 oder 401 zurück
      if (scope || /missing_scope/.test(why)) throw Object.assign(new Error('scope'), { scope: scope ? scope[1].replace(/\.$/, '') : '' });
      throw Object.assign(new Error('http'), { status: res.status, why: why.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) });
    }
    return res;
  };
  const meta = async () => { const r = await call('https://api.dropboxapi.com/2/files/get_metadata', { 'Content-Type': 'application/json' }, JSON.stringify({ path: CONFIG.dropboxFile })); return r && r.json(); };
  const download = async () => {
    const m = await meta();
    if (!m) return null;
    const r = await call('https://content.dropboxapi.com/2/files/download', { 'Dropbox-API-Arg': JSON.stringify({ path: 'rev:' + m.rev }) });
    if (!r) return null;
    const text = await r.text(), file = Vault.parse(text);
    if (!file) throw new Error('format');
    return { text, file, rev: m.rev, at: m.server_modified };
  };
  const upload = async (rev) => {
    const at = changes, text = Vault.text(), r = await call('https://content.dropboxapi.com/2/files/upload', { 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': JSON.stringify({ path: CONFIG.dropboxFile, mode: rev ? { '.tag': 'update', update: rev } : 'add', autorename: false, mute: true }) }, text);
    if (!r) return false;
    if (st) { Object.assign(st, { rev: (await r.json()).rev, dirty: changes !== at, last: Date.now() }); save(); keepBase(text); }
    return true;
  };
  const take = (f, data) => {
    if (!Vault.put(f.text)) throw new Error('voll');
    keepBase(f.text);
    Vault.adopt(f.file);
    DB = cleanDb(data);
    Object.assign(st, { rev: f.rev, dirty: false, last: Date.parse(f.at) });
    save();
    UI.dataChanged();
  };
  // Beide Seiten geändert: zusammenführen, wenn nicht derselbe Eintrag betroffen ist
  const join = async (f, data, before) => {
    const old = Vault.parse(store.get(BASE)), own = Vault.parse(Vault.text());
    if (!old || old.kid !== f.file.kid || !own) return false;
    const merged = mergeDb(cleanDb(await Vault.peek(old)), cleanDb(DB), cleanDb(data));
    if (!merged || !st || changes !== before || UI.busy()) return false;
    DB = merged;
    const locks = (x) => JSON.stringify([x.pw, x.rec]);
    if (locks(own) === locks(old)) Vault.adopt(f.file); // Passwort dort geändert, hier nicht
    Object.assign(st, { rev: f.rev, dirty: true });
    save(); keepBase(f.text);
    await Vault.save(DB);
    UI.dataChanged();
    if (!await upload(f.rev)) again = true;
    UI.toast('Änderungen von beiden Geräten zusammengeführt.');
    return true;
  };
  const syncOnce = async () => {
    const m = await meta();
    if (!st) return;
    if (!m) { await upload(''); return; }
    if (m.rev === st.rev) { if (st.dirty && !await upload(st.rev)) again = true; return; }
    if (!Vault.isOpen()) return; // gesperrt: Vergleich nach dem Entsperren
    const before = changes, f = await download();
    if (!st || !f || !Vault.isOpen()) return;
    const mine = f.file.kid === Vault.kid(), data = mine ? await Vault.peek(f.file) : null;
    const same = data && JSON.stringify(cleanDb(data)) === JSON.stringify(cleanDb(DB));
    if (data && (same || (!st.dirty && changes === before))) { if (UI.busy()) return; take(f, data); if (!same) UI.toast('Neuester Stand aus Dropbox geladen.'); return; }
    if (UI.busy()) return; // Formular offen: nach dem Speichern oder beim nächsten Abgleich
    if (mine && await join(f, data, before)) return;
    error = 'In Dropbox liegt ein anderer Stand. Tippe auf „Jetzt abgleichen“.';
    const keep = { label: 'Stand dieses Geräts behalten', run: () => { if (st) { Object.assign(st, { rev: f.rev, dirty: true }); save(); sync(); } } };
    if (!mine) UI.ask('Anderer Kassensturz in Dropbox', 'Die Datei dort gehört zu einem anderen Tresor mit eigenem Passwort, geändert ' + time(Date.parse(f.at)) + '.\n\nWenn du sie lädst, werden die Daten auf diesem Gerät ersetzt und du brauchst das Passwort von dort.', [{ label: 'Tresor aus Dropbox laden', run: () => { Vault.put(f.text); Vault.dropPasskey(); Object.assign(st, { rev: f.rev, dirty: false, last: Date.parse(f.at) }); save(); error = ''; UI.lock(); } }, keep], 'Später entscheiden');
    else UI.ask('Welcher Stand soll gelten?', 'Seit dem letzten Abgleich gab es hier und auf einem anderen Gerät Änderungen.\n\nDieses Gerät: ' + DB.items.length + ' Posten\nDropbox: ' + (data.items || []).length + ' Posten, geändert ' + time(Date.parse(f.at)) + '\n\nDer andere Stand wird ersetzt.', [{ label: 'Stand aus Dropbox laden', run: () => { if (st) { take(f, data); error = ''; paint(); } } }, keep], 'Später entscheiden');
  };
  const sync = async (how) => {
    if (!st || !Vault.exists()) return;
    const quiet = how === 'leise', shown = status() + last();
    if (busy) { if (!quiet) again = true; return; }
    if (!quiet) clearTimeout(timer);
    busy = true; error = '';
    if (!quiet) paint();
    try { await syncOnce(); needLogin = false; } catch (e) {
      if (e.login) { needLogin = true; error = 'Deine Dropbox-Anmeldung ist abgelaufen. Auf diesem Gerät ist alles gespeichert.'; }
      else if (e.message === 'scope') { needLogin = true; error = 'Deiner Dropbox-App fehlt eine Berechtigung' + (e.scope ? ' (' + e.scope + ')' : '') + '. Setze im Reiter „Permissions“ die Haken bei files.content.write und files.content.read, drücke „Submit“ und tippe dann hier auf „Neu anmelden“. Auf diesem Gerät ist alles gespeichert.'; }
      else error = e.message === 'http' ? 'Dropbox lehnt die Anfrage ab (Fehler ' + e.status + (e.why ? ': ' + e.why : '') + '). Auf diesem Gerät ist alles gespeichert.' : e.message === 'format' ? 'Die Datei in Dropbox lässt sich nicht lesen. Sie wurde nicht verändert.' : e.message === 'voll' ? 'Der Speicher auf diesem Gerät ist voll.' : 'Dropbox ist gerade nicht erreichbar. Auf diesem Gerät ist alles gespeichert.';
    }
    busy = false;
    if (!quiet || status() + last() !== shown) paint();
    if (again) { again = false; timer = setTimeout(sync, 2000); }
  };
  const changed = () => {
    changes++;
    if (!st) return;
    st.dirty = true;
    save(); paint();
    clearTimeout(timer);
    timer = setTimeout(sync, 1500);
  };
  // Vor dem Abmelden: abgleichen, bis alles oben ist. Liefert true, wenn Dropbox nachweislich den Stand dieses Geräts hat.
  const settle = async (ms = 15000) => {
    const end = Date.now() + ms, wait = (t) => new Promise((r) => { setTimeout(r, t); });
    let asked = false;
    clearTimeout(timer);
    while (st && Date.now() < end) {
      if (busy) { await wait(100); continue; }
      if (asked && !st.dirty && !error) return true;
      if (asked && error) return false;
      asked = true;
      await Promise.race([sync(), wait(Math.max(0, end - Date.now()))]);
    }
    return false;
  };
  const disconnect = () => { clearTimeout(timer); st = null; error = ''; needLogin = false; save(); store.del(BASE); paint(); };
  // Beim Verlassen der App sofort sichern, falls noch etwas offen ist
  document.addEventListener('visibilitychange', () => { if (!document.hidden || (st && st.dirty)) sync(); });
  window.addEventListener('online', sync);
  // Solange die App offen ist, regelmäßig nachsehen, ob ein anderes Gerät etwas geändert hat
  setInterval(() => { if (!document.hidden && Vault.isOpen() && !needLogin && navigator.onLine !== false) sync('leise'); }, 20000);
  return { ready, connect, finishLogin, sync, settle, changed, disconnect, status, last, on: () => !!st, needLogin: () => needLogin, alarm: () => !!error, busy: () => busy };
})();
