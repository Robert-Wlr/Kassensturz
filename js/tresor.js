'use strict';

/* Tresor: Alle Daten sind mit einem zufälligen Schlüssel verschlüsselt (AES-256-GCM).
   Dieser Schlüssel liegt nur verpackt vor: einmal mit dem Passwort, einmal mit dem Wiederherstellungscode und,
   wenn eingerichtet, einmal pro Gerät mit dem Passkey. Entschlüsselt wird ausschließlich im Browser. */
const Vault = (() => {
  const FILE = 'kassensturz-tresor', BIO = 'kassensturz-passkey', USER = 'kassensturz-passkey-nutzer', ITER = 600000;
  const b64 = (buf) => { let s = ''; new Uint8Array(buf).forEach((b) => { s += String.fromCharCode(b); }); return btoa(s); };
  const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
  const utf = (s) => new TextEncoder().encode(s);
  let raw = null, key = null, head = null, queue = Promise.resolve();

  const seal = async (k, bytes) => { const iv = rand(12); return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes)) }; };
  const unseal = (k, box) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(box.iv) }, k, un64(box.ct));
  const aes = (bytes) => crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const fromPassword = async (pw, salt, iter) => {
    const base = await crypto.subtle.importKey('raw', utf(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  };
  const wrap = async (secret) => { const salt = rand(16); return { salt: b64(salt), iter: ITER, ...await seal(await fromPassword(secret, salt, ITER), raw) }; };
  const unwrap = async (secret, box) => new Uint8Array(await unseal(await fromPassword(secret, un64(box.salt), box.iter), box));
  // Ohne leicht verwechselbare Zeichen (0/O, 1/I/L)
  const makeCode = () => { const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; while (s.length < 24) { const [b] = rand(1); if (b < 248) s += abc[b % 31]; } return s.match(/.{4}/g).join('-'); };
  const cleanCode = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

  const parse = (text) => {
    try {
      const f = JSON.parse(text);
      return f && f.app === 'kassensturz' && f.kid && f.pw && f.rec && f.data && f.data.ct ? f : null;
    } catch { return null; }
  };
  const text = () => store.get(FILE);
  const use = async (bytes, file) => {
    const k = await aes(bytes), data = JSON.parse(new TextDecoder().decode(await unseal(k, file.data)));
    raw = bytes; key = k; head = { kid: file.kid, pw: file.pw, rec: file.rec };
    return data;
  };
  // Schreibvorgänge nacheinander, damit nie ein älterer Stand gewinnt
  const save = (db) => {
    const plainText = JSON.stringify(db), k = key, h = head;
    queue = queue.catch(() => {}).then(async () => {
      const file = JSON.stringify({ app: 'kassensturz', v: 1, ...h, saved: new Date().toISOString(), data: await seal(k, utf(plainText)) });
      if (!store.set(FILE, file)) throw new Error('voll');
      return file;
    });
    return queue;
  };
  const create = async (pw, db) => {
    raw = rand(32); key = await aes(raw);
    const code = makeCode();
    head = { kid: b64(rand(9)), pw: await wrap(pw), rec: await wrap(cleanCode(code)) };
    store.del(BIO);
    await save(db);
    return code;
  };
  const open = async (secret, file = parse(text())) => use(await unwrap(secret, file.pw), file);
  const openWithCode = async (code, file = parse(text())) => use(await unwrap(cleanCode(code), file.rec), file);
  const checkPassword = async (pw) => { try { await unwrap(pw, head.pw); return true; } catch { return false; } };
  const changePassword = async (pw, db) => { head = { ...head, pw: await wrap(pw) }; await save(db); };
  const newCode = async (db) => { const code = makeCode(); head = { ...head, rec: await wrap(cleanCode(code)) }; await save(db); return code; };
  const lock = () => { raw = null; key = null; head = null; };
  // Stand aus Dropbox mit demselben Schlüssel lesen. Passwort-Änderungen von anderen Geräten kommen so mit.
  const peek = async (file) => JSON.parse(new TextDecoder().decode(await unseal(key, file.data)));
  const adopt = (file) => { head = { kid: file.kid, pw: file.pw, rec: file.rec }; };

  /* Passkey mit PRF: Gesicht, Finger oder Geräte-PIN geben ein Geheimnis frei, das den Schlüssel auspackt */
  const bio = () => { try { const b = JSON.parse(store.get(BIO)); return b && b.id && b.kid ? b : null; } catch { return null; } };
  const hasPasskey = () => { const b = bio(), f = parse(text()); return !!b && !!f && b.kid === f.kid; };
  const canPasskey = async () => { try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } };
  const prfKey = async (secret) => crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: utf('Kassensturz-Passkey-v1'), info: utf('Tresorschluessel') }, await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const prfGet = async (id, salt) => {
    const a = await navigator.credentials.get({ publicKey: { challenge: rand(32), rpId: location.hostname, userVerification: 'required', timeout: 60000, allowCredentials: [{ type: 'public-key', id }], extensions: { prf: { eval: { first: salt } } } } });
    const r = a.getClientExtensionResults().prf;
    if (!r || !r.results || !r.results.first) throw new Error('noprf');
    return r.results.first;
  };
  let half = null; // Passkey angelegt, Geheimnis fehlt noch: iOS verlangt dafür ein zweites Antippen
  const addPasskey = async () => {
    if (!half) {
      const salt = rand(32);
      let user = store.get(USER);
      if (!user) { user = b64(rand(16)); store.set(USER, user); }
      const c = await navigator.credentials.create({ publicKey: { challenge: rand(32), rp: { name: 'Kassensturz', id: location.hostname }, user: { id: un64(user), name: 'Kassensturz', displayName: 'Kassensturz' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'required', requireResidentKey: true }, timeout: 120000, attestation: 'none', extensions: { prf: { eval: { first: salt } } } } });
      const p = c.getClientExtensionResults().prf;
      if (p && p.enabled === false) throw new Error('noprf');
      half = { id: new Uint8Array(c.rawId), salt, secret: p && p.results && p.results.first || null };
      if (!half.secret) return false;
    }
    const secret = half.secret || await prfGet(half.id, half.salt);
    store.set(BIO, JSON.stringify({ kid: head.kid, id: b64(half.id), salt: b64(half.salt), ...await seal(await prfKey(secret), raw) }));
    half = null;
    return true;
  };
  const openWithPasskey = async () => {
    const b = bio(), secret = await prfGet(un64(b.id), un64(b.salt));
    return use(new Uint8Array(await unseal(await prfKey(secret), b)), parse(text()));
  };
  const dropPasskey = () => { half = null; store.del(BIO); };
  return { exists: () => !!parse(text()), text, parse, put: (t) => store.set(FILE, t), wipe: () => { store.del(FILE); store.del(BIO); lock(); }, isOpen: () => !!key, kid: () => head && head.kid, create, open, openWithCode, checkPassword, changePassword, newCode, save, lock, peek, adopt, hasPasskey, canPasskey, addPasskey, openWithPasskey, dropPasskey };
})();
