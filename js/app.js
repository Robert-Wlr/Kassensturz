'use strict';

/* ---------- Oberfläche ---------- */
const UI = (() => {
  let allNotes = false, demo = false, view = 'bon', arg = '', ym = thisMonth(), year = '', F = null, I = null, off = new Set(), whatIf = false, gate = '', note = '', idle = 0, hiddenAt = 0, pendingCode = '', asking = false, tab = 'alles', G = null, gWas = '', W = null, wordNote = false;
  const PARENT = { person: 'personen', monat: 'jahr', kategorien: 'mehr', mail: 'mehr' };
  const wide = () => matchMedia('(min-width: 900px)').matches;
  const opt = (list, value) => list.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const EYE = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M2 12s3.500-6.500 10-6.500S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle>';
  const NEXT = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square"><path d="M9 5l7 7-7 7"></path></svg>';
  const BACK = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square"><path d="M15 5l-7 7 7 7"></path></svg>';

  /* ---------- Meldungen ---------- */
  let toastTimer = 0;
  const toast = (text) => { clearTimeout(toastTimer); $('toast').textContent = text; $('toast').hidden = !text; toastTimer = setTimeout(() => { $('toast').hidden = true; }, 6000); };
  const ask = (title, text, buttons, no = 'Abbrechen') => {
    $('ask-title').textContent = title;
    $('ask-text').textContent = text;
    $('ask-buttons').replaceChildren(...[...buttons, { label: no }].map((b, i) => {
      const el = document.createElement('button');
      el.type = 'button'; el.textContent = b.label; el.className = i === 0 ? 'primary' : 'outline';
      el.addEventListener('click', () => { $('ask').close(); if (b.run) b.run(); });
      return el;
    }));
    if (!$('ask').open) $('ask').showModal();
  };
  const busy = () => !!F || !!I || $('ask').open;

  /* ---------- Speichern ---------- */
  const commit = async () => {
    if (demo) return true;
    try { await Vault.save(DB); Cloud.changed(); Remind.changed(); return true; } catch (e) { toast(e.message === 'voll' ? 'Der Speicher auf diesem Gerät ist voll.' : 'Speichern hat nicht geklappt.'); return false; }
  };

  /* ---------- Start und Sperre ---------- */
  const field = (label, html, hint = '') => `<label class="field"><span>${esc(label)}</span>${html}</label>${hint ? `<p class="hint">${esc(hint)}</p>` : ''}`;
  const pw = (id, label, auto) => field(label, `<input type="password" id="${id}" autocomplete="${auto}" maxlength="200">`);
  const drawGate = () => {
    $('app').hidden = true;
    $('gate').hidden = false;
    const msg = `<p id="gate-note" class="error" role="alert"${note ? '' : ' hidden'}>${esc(note)}</p>`;
    let body;
    if (pendingCode) body = `<h1>Dein Ersatzschlüssel</h1><p>Falls du dein Passwort vergisst, kommst du nur mit diesem Code wieder an deine Daten. Niemand kann ihn für dich zurücksetzen.</p><p class="code" id="code">${esc(pendingCode)}</p><div class="stack"><button type="button" class="outline" data-act="copyCode">Kopieren</button><button type="button" class="primary" data-act="codeDone">Ich habe ihn aufgeschrieben</button></div><p class="hint">Am besten auf Papier oder im Passwortmanager, nicht in Dropbox neben der Datei.</p>`;
    else if (asking) body = `<h1>Verdienst du nebenher etwas?</h1><p>Zum Beispiel mit Workshops, Texten oder einem kleinen Shop. Dafür gibt es den Bereich <strong>Geschäftlich</strong>. Er hält Einnahmen und Ausgaben deiner Nebenprojekte getrennt von deinem privaten Geld.</p>
      <div class="sample" aria-hidden="true"><p class="band biz"><span>Geschäftlich</span><span>+1.016,00</span></p><p class="line"><span>Einnahmen</span><span>1.130,00</span></p><p class="line"><span>Ausgaben</span><span>−114,00</span></p></div>
      <p>Die Beträge dürfen jeden Monat anders sein. Beim Einlesen deiner Bankdatei schlägt die App vor, was dazugehört.</p><div class="stack"><button type="button" class="primary" data-act="bizYes">Ja, Bereich einschalten</button><button type="button" class="outline" data-act="bizNo">Nein, brauche ich nicht</button></div><p class="hint">In den Einstellungen kannst du das jederzeit ändern.</p>`;
    else if (gate === 'new') body = `<h1>Passwort festlegen</h1><p>Damit wird alles verschlüsselt, was du einträgst.</p><form data-form="create">${pw('pw1', 'Neues Passwort', 'new-password')}${pw('pw2', 'Noch einmal', 'new-password')}${msg}<button class="primary">Kassensturz anlegen</button></form><button type="button" class="text" data-act="gate" data-arg="">Zurück</button><p class="hint">Mindestens 10 Zeichen. Ein Satz aus mehreren Wörtern ist am sichersten.</p>`;
    else if (Vault.exists() && gate === 'code') body = `<h1>Mit Ersatzschlüssel öffnen</h1><form data-form="code">${field('Ersatzschlüssel', '<input id="rec" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" placeholder="XXXX-XXXX-…">')}${pw('pw1', 'Neues Passwort', 'new-password')}${pw('pw2', 'Noch einmal', 'new-password')}${msg}<button class="primary">Öffnen und Passwort ändern</button></form><button type="button" class="text" data-act="gate" data-arg="">Zurück</button>`;
    else if (Vault.exists()) body = `<h1>Kassensturz</h1><p>Der Bon ist verschlossen.</p>${Vault.hasPasskey() ? '<button type="button" class="primary" data-act="bioOpen">Mit Gesicht oder Finger öffnen</button>' : ''}<form data-form="open">${pw('pw', 'Passwort', 'current-password')}${msg}<button class="${Vault.hasPasskey() ? 'outline' : 'primary'}">Öffnen</button></form><div class="links"><button type="button" class="text" data-act="gate" data-arg="code">Passwort vergessen</button><button type="button" class="text" data-act="demo">Demo ansehen</button><a class="text" href="about.html">Was Kassensturz kann</a><a class="text" href="hilfe.html">Hilfe</a></div>`;
    else body = `<h1>Kassensturz</h1><p>Was bleibt dir im Monat, wenn alles Feste durch ist?</p>${msg}<div class="stack"><button type="button" class="primary" data-act="gate" data-arg="new">Neu anfangen</button><button type="button" class="outline" data-act="demo">Erst die Demo ansehen</button></div><div class="tear"></div><h2 class="gate-sub">Schon auf einem anderen Gerät?</h2><p class="hint">Melde dich bei Dropbox an und gib dein Kassensturz-Passwort ein. Danach haben alle Geräte denselben Stand.</p>${Cloud.ready() ? '<div class="stack"><button type="button" class="outline" data-act="cloudConnect">Aus Dropbox laden</button></div>' : ''}<button type="button" class="text" data-act="pick" data-arg="vault">Aus einer Sicherungsdatei laden</button><p class="hint">Alles bleibt auf deinem Gerät und wird verschlüsselt. Bankdateien werden nur hier im Browser gelesen.</p><a class="text" href="about.html">Was Kassensturz kann</a><a class="text" href="hilfe.html">Hilfe</a>`;
    $('gate').innerHTML = `<div class="paper"><div class="sheet">${body}</div></div>`;
    const first = $('gate').querySelector('input');
    if (first && !Vault.hasPasskey() && matchMedia('(pointer: fine)').matches) first.focus();
  };
  const say = (text) => { note = text; const el = $('gate-note'); if (el) { el.textContent = text; el.hidden = !text; } };
  const enter = (data) => {
    toast('');
    DB = cleanDb(data); demo = false; gate = ''; note = ''; view = 'bon'; ym = thisMonth(); year = '';
    history.replaceState(null, '');
    draw(); touch(); Cloud.sync(); Remind.changed();
  };
  const lock = () => {
    if (demo) return;
    Vault.lock(); DB = cleanDb(null); F = I = G = W = null; asking = false; off.clear(); whatIf = false; view = 'bon'; gate = ''; note = '';
    if ($('ask').open) $('ask').close();
    ['left', 'right'].forEach((id) => { $(id).innerHTML = ''; });
    drawGate();
  };
  // Abmelden: Eingaben sichern, Speicherstand nachlesen, mit Dropbox abgleichen und erst dann abschließen
  let leaving = false;
  const stored = async () => {
    try { await Vault.save(DB); return JSON.stringify(await Vault.peek(Vault.parse(Vault.text()))) === JSON.stringify(DB); } catch { return false; }
  };
  const logout = async () => {
    if (demo || leaving || !Vault.isOpen()) return;
    leaving = true; $('logout').disabled = true;
    const stay = 'Angemeldet bleiben', again = { label: 'Noch einmal versuchen', run: () => logout() }, anyway = { label: 'Trotzdem abmelden', run: () => lock() };
    try {
      toast(Cloud.on() ? 'Speichern und Dropbox werden geprüft …' : 'Speichern wird geprüft …');
      if (!await stored()) { toast(''); return ask('Nicht gespeichert', 'Deine letzten Änderungen ließen sich auf diesem Gerät nicht speichern. Wenn du dich jetzt abmeldest, gehen sie verloren.', [again, anyway], stay); }
      const cloud = Cloud.on(), safe = !cloud || await Cloud.settle();
      if (!Vault.isOpen()) return;
      // Dropbox hat etwas gefragt oder es wurde inzwischen weitergearbeitet: angemeldet bleiben
      if (busy()) return toast('');
      if (!safe) { toast(''); return ask('Noch nicht in Dropbox', 'Auf diesem Gerät ist alles gespeichert, aber der Abgleich mit Dropbox hat nicht geklappt. Er wird nachgeholt, sobald du Kassensturz hier wieder öffnest.\n\n' + Cloud.status(), [again, anyway], stay); }
      lock();
      toast(cloud ? 'Abgemeldet. Alles ist gespeichert, auch in Dropbox.' : 'Abgemeldet. Auf diesem Gerät ist alles gespeichert.');
    } finally { leaving = false; $('logout').disabled = false; }
  };
  const askLogout = () => {
    if (F && stateOf(F) !== before) return ask('Eingaben noch speichern?', 'Du hast einen Posten offen, der noch nicht gespeichert ist.', [{ label: 'Speichern und abmelden', run: async () => { await saveForm(); if (!F) logout(); } }, { label: 'Verwerfen und abmelden', run: () => { F = null; leave(); logout(); } }], 'Weiter bearbeiten');
    guard(() => { F = I = null; if (view !== 'bon') leave(); logout(); });
  };
  const touch = () => { clearTimeout(idle); if (!demo && Vault.isOpen() && DB.lock) idle = setTimeout(lock, DB.lock * 60000); };
  const newPassword = () => {
    const a = $('pw1').value;
    if (a.length < 10) { say('Nimm mindestens 10 Zeichen.'); return ''; }
    if (a !== $('pw2').value) { say('Die beiden Passwörter sind verschieden.'); return ''; }
    return a;
  };
  const working = async (form, fn) => {
    const b = form.querySelector('.primary, .outline'), text = b.textContent;
    b.disabled = true; b.textContent = 'Moment …'; say('');
    try { await fn(); } finally { if (b.isConnected) { b.disabled = false; b.textContent = text; } }
  };

  /* ---------- Bon ---------- */
  const rowName = (x) => {
    const extra = [];
    if (x.members > 1) extra.push(x.shares.length && x.shares.length === x.members - 1 ? 'mit ' + People.names(x).join(', ') : '1/' + x.members);
    if (!isMonthly(x)) extra.push(x.spread || !x.next ? 'anteilig' : rhythmText(x));
    if (x.type === 'save' && !x.deduct) extra.push('nicht abgezogen');
    return `<span class="name">${esc(x.name)}${extra.length ? ` <small>${esc(extra.join(', '))}</small>` : ''}</span>`;
  };
  const section = (type, t) => {
    const list = DB.items.filter((x) => x.type === type && x.counted && inMonth(x, ym) > 0).sort((a, b) => inMonth(b, ym) - inMonth(a, ym));
    const later = DB.items.filter((x) => x.type === type && x.counted && !isMonthly(x) && !x.spread && x.next && !inMonth(x, ym)).map((x) => ({ x, d: nextDate(x, shiftMonth(ym, 1) + '-01') })).filter(({ x, d }) => monthNo(d.slice(0, 7)) - monthNo(ym) <= 3 && (!lastDay(x) || d <= lastDay(x))).sort((a, b) => a.d < b.d ? -1 : 1);
    const out = DB.items.filter((x) => x.type === type && !x.counted);
    if (!list.length && !later.length && !out.length) return `<h2 class="band ${type}"><span>${TYPES[type].name}</span><button type="button" class="band-add" data-act="add" data-arg="${type}">eintragen</button></h2>`;
    const row = (x) => whatIf
      ? `<li><button type="button" class="row${off.has(x.id) ? ' off' : ''}" data-act="toggle" data-arg="${x.id}" aria-pressed="${off.has(x.id)}">${rowName(x)}<span>${amt(num(inMonth(x, ym)))}</span></button></li>`
      : `<li><button type="button" class="row" data-act="edit" data-arg="${x.id}">${rowName(x)}<span>${amt(num(inMonth(x, ym)))}</span></button>${x.goal ? `<p class="sub">${amt(goalText(x))}</p>` : ''}${x.cancelled && x.end ? `<p class="sub">gekündigt, läuft bis ${german(x.end)}</p>` : ''}</li>`;
    return `<h2 class="band ${type}"><span>${TYPES[type].name}</span><span>${amt((type === 'in' ? '+' : '−') + num(t[type]))}</span></h2><ul>${list.map(row).join('')}${later.map(({ x, d }) => `<li><button type="button" class="row soft" data-act="edit" data-arg="${x.id}"><span class="name">im ${esc(monthName(d.slice(0, 7), false))}: ${esc(x.name)}</span><span>${amt(num(share(x)))}</span></button></li>`).join('')}${out.map((x) => `<li><button type="button" class="row soft" data-act="edit" data-arg="${x.id}"><span class="name">${esc(x.name)} <small>zählt nicht mit</small></span><span>${amt(num(average(x)))}</span></button></li>`).join('')}</ul>`;
  };
  const drawBon = () => {
    const t = totals(ym, whatIf ? off : undefined), real = totals(ym), notes = whatIf ? [] : watch(), done = DB.items.filter(isOver);
    // Nur Personen, mit denen du etwas verrechnest. Hebt es sich genau auf, steht das statt eines Betrags da.
    const owed = DB.people.map((p) => [p, People.net(p, ym)]).filter(([p, n]) => n || People.lines(p, ym).length);
    const rate = t.in > 0 ? Math.round(t.save / t.in * 100) : 0, text = num(t.rest);
    const biz = DB.biz.on && !whatIf ? Biz.sum(Biz.inMonth(ym)) : null, both = num(t.rest + (biz ? biz.net : 0));
    $('left').innerHTML = `
      ${!demo && !DB.biz.asked && !whatIf ? '<div class="slip"><p><strong>Neu: Geschäftlich</strong><br>Hält Honorare und Ausgaben deiner Nebenprojekte getrennt von deinem privaten Geld.</p><div><button type="button" data-act="bizYes">Einschalten</button><button type="button" data-act="bizNo">Brauche ich nicht</button></div></div>' : ''}
      ${(allNotes ? notes : notes.slice(0, 1)).map((n) => `<div class="slip"><p><strong>${esc(n.title)}</strong><br>${amt(n.text)}</p><div>${n.kind === 'person' ? `<button type="button" data-act="go" data-arg="person|${n.id}">Ansehen</button><button type="button" data-act="personAgree" data-arg="${n.id}">Ist abgemacht</button>` : n.kind === 'use' ? `<button type="button" data-act="used" data-arg="${n.id}">Ja, behalten</button><button type="button" data-act="edit" data-arg="${n.id}">Nein, weg damit</button>` : n.kind === 'rise' ? `<button type="button" data-act="seen" data-arg="${n.id}">Verstanden</button><button type="button" data-act="edit" data-arg="${n.id}">Ansehen</button>` : `<button type="button" data-act="edit" data-arg="${n.id}">Ansehen</button>${n.kind === 'end' ? `<a href="${esc(Remind.googleLink(DB.items.find((x) => x.id === n.id)))}" target="_blank" rel="noopener">Google Kalender</a>` : ''}`}</div></div>`).join('')}${notes.length > 1 ? `<button type="button" class="more-notes" data-act="notes">${allNotes ? 'Hinweise einklappen' : notes.length === 2 ? 'Noch 1 Hinweis zeigen' : 'Noch ' + (notes.length - 1) + ' Hinweise zeigen'}</button>` : ''}
      <div class="paper"><div class="sheet">
        <div class="month"><button type="button" class="step" data-act="month" data-arg="-1" aria-label="Monat zurück">${BACK}</button><button type="button" class="month-name" data-act="month" data-arg="0">${esc(monthName(ym))}</button><button type="button" class="step flip" data-act="month" data-arg="1" aria-label="Monat vor">${BACK}</button></div>
        ${whatIf ? '<p class="hint center">Tippe Posten an, um sie wegzudenken. Gespeichert wird nichts.</p>' : ''}
        ${DB.items.length ? '' : '<p class="empty">Dein Bon ist noch leer. Trag dein Gehalt und deine festen Kosten ein oder lies sie aus einer Bankdatei ein.</p>'}
        ${['in', 'fix', 'abo', 'save'].map((k) => section(k, t)).join('<div class="tear"></div>')}
        <div class="total" aria-live="polite"><span>${t.rest < 0 ? 'Fehlt' : 'Bleibt'}${biz ? ' privat' : ''}</span><strong class="${text.length > 9 ? 'long' : ''}${t.rest < 0 ? ' minus' : ''}">${amt(text)}</strong></div>
        ${whatIf && off.size ? `<p class="center strong">${amt(signed(t.rest - real.rest))} im Monat, ${amt(signed((t.rest - real.rest) * 12))} im Jahr</p>` : ''}
        ${t.save && t.in ? `<p class="line"><span>Sparquote</span><span>${rate} %</span></p>` : ''}
        ${biz ? `<div class="tear"></div><h2 class="band-link"><button type="button" class="band biz" data-act="go" data-arg="geschaeft"><span>Geschäftlich</span><span>${biz.n ? amt(signed(biz.net)) : 'öffnen'}${NEXT}</span></button></h2>
        ${biz.n ? `<ul>${biz.in ? `<li><button type="button" class="row" data-act="go" data-arg="geschaeft"><span class="name">Einnahmen</span><span>${amt(num(biz.in))}</span></button></li>` : ''}${biz.out ? `<li><button type="button" class="row" data-act="go" data-arg="geschaeft"><span class="name">Ausgaben</span><span>${amt('−' + num(biz.out))}</span></button></li>` : ''}</ul>${Biz.tax(biz.net) ? `<p class="line soft in"><span>Steuerrücklage, ${DB.biz.tax} %</span><span>${amt(num(Biz.tax(biz.net)))}</span></p>` : ''}
        <div class="total small"><span>Zusammen</span><strong>${amt(both)}</strong></div>` : '<p class="line soft in">In diesem Monat noch nichts erfasst.</p>'}` : ''}
        ${!whatIf && owed.length ? `<div class="tear"></div><h2 class="band people"><span>Gemeinsame Kosten</span><button type="button" class="band-add" data-act="go" data-arg="personen">verwalten</button></h2><ul>${owed.map(([p, n]) => { return `<li><button type="button" class="row" data-act="go" data-arg="person|${esc(p.id)}"><span class="name">${n < 0 ? 'Du an ' + esc(p.name) : n ? esc(p.name) + ' an dich' : 'Du und ' + esc(p.name)}</span><span${n ? '' : ' class="soft"'}>${n ? amt(num(Math.abs(n))) : 'gleicht sich aus'}</span></button></li>`; }).join('')}</ul>` : ''}
        ${done.length ? `<p class="line soft"><span>Ausgelaufen</span><span>${done.map((x) => `<button type="button" class="inline" data-act="edit" data-arg="${x.id}">${esc(x.name)}</button>`).join(' ')}</span></p>` : ''}
        ${DB.items.length ? `<button type="button" class="outline" data-act="whatif">${whatIf ? 'Wieder normal zeigen' : 'Was wäre, wenn …'}</button>` : ''}
        <button type="button" class="${DB.items.length ? 'text' : 'primary'}" data-act="go" data-arg="import">Bankdatei einlesen</button>
        ${DB.items.length && !owed.length ? '<button type="button" class="text" data-act="go" data-arg="personen">' + (DB.people.length ? 'Gemeinsame Kosten verwalten' : 'Kosten mit anderen teilen') + '</button>' : ''}
      </div></div>`;
  };

  /* ---------- Formular ---------- */
  const blank = (type) => ({ id: '', type, name: '', amount: '', cents: 1, every: 1, unit: 'm', spread: false, next: '', until: '', cat: '', counted: true, deduct: true, members: 1, own: '', names: [], cancelled: false, end: '', notice: '', noticeUnit: 'm', renew: 1, lead: 14, mail: false, newCat: '', trial: '', payer: 'me', shares: [], extra: 0, uneven: false, goal: '', saved: '', history: [], checked: today(), key: '', look: null, open: '' });
  const shareText = (c, p) => p !== null && p !== undefined ? String(p).replace('.', ',') + ' %' : c === null || c === undefined ? '' : plain(c);
  // „40 %“ oder „12,50“. Leer heißt: teilt sich den Rest.
  const readShare = (t) => { t = t.trim(); if (!t) return { c: null, p: null }; const m = /^(\d{1,3}(?:[.,]\d+)?)\s*%$/.exec(t); if (m) return { c: null, p: Number(m[1].replace(',', '.')) }; return { c: parseCents(t), p: null }; };
  const toForm = (x) => ({ ...x, names: [], shares: x.shares.map((s) => ({ id: s.id, text: shareText(s.c, s.p) })), extra: x.members - 1 - x.shares.length, uneven: x.own !== null || x.ownPct !== null || x.shares.some((s) => s.c !== null || s.p !== null), amount: plain(x.cents), own: shareText(x.own, x.ownPct), notice: x.notice ? String(x.notice) : '', goal: x.goal ? plain(x.goal) : '', saved: x.saved ? plain(x.saved) : '', next: nextDate(x), shown: nextDate(x), newCat: '', open: '' });
  const fromForm = (f) => ({ ...f, name: f.name.trim() || '…', cents: parseCents(f.amount) || 1, every: Number(f.every) || 1, members: 1 + f.shares.length + f.extra, own: f.uneven ? readShare(f.own).c : null, ownPct: f.uneven ? readShare(f.own).p : null, shares: f.shares.map((s) => ({ id: s.id, ...(f.uneven ? readShare(s.text) : { c: null, p: null }) })), notice: Number(f.notice) || 0, goal: parseCents(f.goal) || 0, saved: parseCents(f.saved) || 0 });
  const stateOf = (f) => JSON.stringify({ ...f, open: '' });
  let before = '';
  const hintText = () => {
    const x = cleanItem(fromForm(F));
    if (!x || !parseCents(F.amount)) return '';
    const bits = [];
    if (x.members > 1) { const s = splitOf(x); bits.push('Dein Anteil: ' + euro(s.me)); if (F.uneven) x.shares.forEach((p) => bits.push(People.nameOf(p.id) + ': ' + euro(s.by[p.id]))); }
    if (!isMonthly(x)) bits.push('im Schnitt ' + euro(average(x)) + ' pro Monat');
    bits.push(euro(average(x) * 12) + ' im Jahr');
    return bits.join(', ');
  };
  const contractText = () => { const x = cleanItem(fromForm(F)), c = x && contractOf(x); return !c ? '' : c.deadline ? 'Kündigen bis ' + longDate(c.deadline) + ' (' + inDays(c.deadline) + ')' : c.ends ? 'Endet am ' + longDate(c.ends) : 'Mindestlaufzeit vorbei, monatlich kündbar'; };
  const remindBox = () => `<div id="remind"${contractText().startsWith('Kündigen bis') ? '' : ' hidden'}><div class="stack"><button type="button" class="outline" data-act="gcal">In Google Kalender eintragen</button></div><button type="button" class="text" data-act="ics">Andere Kalender-App</button>
      <label class="check"><input type="checkbox" data-f="mail" id="f-mail"${F.mail ? ' checked' : ''}><span>Auch per Mail erinnern</span></label><p class="hint">${demo || !Remind.on() ? 'Dafür brauchst du einmalig die Mail-Erinnerung aus den Einstellungen.' : 'Geht an ' + esc(DB.mail.to) + '.'}</p></div>`;
  const head = (title) => `<div class="panel-head"><button type="button" class="icon ink" data-act="back" aria-label="Zurück">${BACK}</button><h2>${esc(title)}</h2></div>`;
  const shareInfo = () => { const n = F.shares.length + F.extra, who = F.shares.map((s) => People.nameOf(s.id)); return !n ? 'niemandem' : !F.extra ? who.join(', ') : who.length ? who.join(', ') + ' + ' + F.extra : n === 1 ? '1 Person' : n + ' Personen'; };
  const partText = (v) => v === undefined ? '' : plain(Math.round(v));
  const drawShare = () => {
    const f = F, s = splitOf(cleanItem(fromForm(f)) || { members: 1, cents: 0 }), n = f.shares.length + f.extra;
    return `<p class="hint">Wer trägt diese Kosten mit?</p>
      <div class="chips">${DB.people.map((p) => `<button type="button" class="chip" data-act="sharePerson" data-arg="${esc(p.id)}" aria-pressed="${f.shares.some((x) => x.id === p.id)}">${esc(p.name)}</button>`).join('')}</div>
      <div class="cat-new"><input id="f-newPerson" data-f="newPerson" value="${esc(f.newPerson || '')}" maxlength="40" placeholder="Neuer Name" aria-label="Neue Person"><button type="button" class="outline" data-act="shareNew">Hinzufügen</button></div>
      <div class="stepper"><span>Weitere ohne Namen</span><button type="button" data-act="members" data-arg="-1" aria-label="Eine Person weniger"${f.extra < 1 ? ' disabled' : ''}>−</button><output>${f.extra}</output><button type="button" data-act="members" data-arg="1" aria-label="Eine Person mehr"${n >= MAX_MEMBERS - 1 ? ' disabled' : ''}>+</button></div>
      ${n ? `<label class="check"><input type="checkbox" data-f="uneven" id="f-uneven" data-re${f.uneven ? ' checked' : ''}><span>Nicht alle zahlen gleich viel</span></label>
      ${f.uneven ? `<p class="hint">Betrag oder Prozent, z. B. 300 oder 40 %. Wer leer bleibt, teilt sich den Rest.</p>${field('Ich', `<input data-f="own" id="f-own" maxlength="12" value="${esc(f.own)}" placeholder="${partText(s.me)}">`)}${f.shares.map((x) => field(People.nameOf(x.id), `<input data-part="${esc(x.id)}" id="part-${esc(x.id)}" maxlength="12" value="${esc(x.text)}" placeholder="${partText(s.by[x.id])}">`)).join('')}` : ''}
      ${f.shares.length ? field('Wer bezahlt die Rechnung?', `<select data-f="payer" id="f-payer" data-re>${opt([['me', 'Ich'], ...f.shares.map((x) => [x.id, People.nameOf(x.id)])], f.payer)}</select>`, f.payer === 'me' ? 'Die anderen überweisen dir ihren Teil.' : 'Du überweist ' + People.nameOf(f.payer) + ' deinen Teil. Er wird mit dem verrechnet, was du bekommst.' + (f.shares.length > 1 ? ' Was die anderen an ' + People.nameOf(f.payer) + ' zahlen, taucht bei dir nicht auf.' : '')) : ''}` : ''}`;
  };
  const drawForm = () => {
    const f = F, custom = !RHYTHMS.some(([k]) => k === f.every + f.unit) || f.custom, money = f.type === 'fix' || f.type === 'abo';
    const input = (k, more = '') => `<input data-f="${k}" id="f-${k}" value="${esc(f[k])}" ${more}>`;
    const check = (k, label, on = f[k]) => `<label class="check"><input type="checkbox" data-f="${k}" id="f-${k}" data-re${on ? ' checked' : ''}><span>${esc(label)}</span></label>`;
    const card = (id, title, info, body) => `<details class="card" data-card="${id}"${f.open.includes(id) ? ' open' : ''}><summary><span>${esc(title)}</span><span class="info">${esc(info)}</span></summary><div class="card-body">${body}</div></details>`;
    return `<form data-form="item" class="paper" autocomplete="off" novalidate><div class="sheet">${head(f.id ? 'Posten bearbeiten' : 'Neuer Posten')}
      <div class="types" role="group" aria-label="Art">${Object.entries(TYPES).map(([k, t]) => `<button type="button" class="band ${k}" data-act="type" data-arg="${k}" aria-pressed="${f.type === k}">${t.one}</button>`).join('')}${DB.biz.on && !f.id ? '<button type="button" class="band biz" data-act="toBiz" aria-pressed="false">Geschäftlich</button>' : ''}</div>
      ${field('Name', input('name', `maxlength="60" placeholder="${{ in: 'z. B. Gehalt', fix: 'z. B. Miete', abo: 'z. B. Netflix', save: 'z. B. ETF-Sparplan' }[f.type]}"`))}
      ${field(f.shares.length + f.extra && money ? 'Vollpreis in Euro' : 'Betrag in Euro', input('amount', 'class="big" inputmode="decimal" maxlength="12" placeholder="0,00"'))}
      ${field('Wie oft?', `<select id="f-rhythm" data-f="rhythm" data-re>${opt([...RHYTHMS, ['x', 'anderer Rhythmus …']], custom ? 'x' : f.every + f.unit)}</select>`)}
      ${custom ? `<div class="pair">${field('Alle', input('every', 'inputmode="numeric" maxlength="2"'))}${field('Einheit', `<select data-f="unit" id="f-unit">${opt([['w', 'Wochen'], ['m', 'Monate']], f.unit)}</select>`)}</div>` : ''}
      ${f.every + f.unit !== '1m' || custom ? `${field('Nächste Zahlung', input('next', 'type="date"'))}<label class="check"><input type="checkbox" data-f="spread" id="f-spread"${f.spread ? ' checked' : ''}><span>Gleichmäßig auf alle Monate verteilen</span></label><p class="hint">Sonst steht der volle Betrag in dem Monat, in dem er abgebucht wird.</p>` : ''}
      <p class="calc" id="calc">${amt(hintText())}</p>
      ${field('Kategorie', `<select data-f="cat" id="f-cat" data-re>${opt([['', 'keine Angabe'], ...DB.cats[f.type].map((c) => [c, c]), ['+', 'neue Kategorie …']], f.cat)}</select>`)}
      ${f.cat === '+' ? field('Name der neuen Kategorie', input('newCat', 'maxlength="40"')) : ''}
      ${f.type === 'save' ? `${check('deduct', 'Vom freien Geld abziehen')}<p class="hint">An: Das Geld ist weg vom Konto und mindert, was bleibt. Aus: Es steht nur zur Info auf dem Bon.</p>${card('goal', 'Sparziel', f.goal ? 'Ziel ' + f.goal : '', `<div class="pair">${field('Zielbetrag', input('goal', 'inputmode="decimal" maxlength="14"'))}${field('Schon gespart', input('saved', 'inputmode="decimal" maxlength="14"'))}</div><p class="hint" id="goal-text">${amt(goalText(cleanItem(fromForm(f)) || {}))}</p>`)}` : ''}
      ${money ? card('share', 'Geteilt mit', shareInfo(), drawShare()) : ''}
      ${money ? card('contract', 'Vertrag und Kündigung', f.cancelled ? 'gekündigt' : f.end ? german(f.end) : '', `${check('cancelled', 'Schon gekündigt')}${field(f.cancelled ? 'Läuft aus am' : 'Vertragsende', input('end', 'type="date"'))}${f.cancelled ? '' : `<div class="pair">${field('Kündigungsfrist', input('notice', 'inputmode="numeric" maxlength="3" placeholder="0"'))}${field('Einheit', `<select data-f="noticeUnit" id="f-noticeUnit">${opt([['m', 'Monate'], ['w', 'Wochen'], ['d', 'Tage']], f.noticeUnit)}</select>`)}</div>${field('Danach', `<select data-f="renew" id="f-renew">${opt([[1, 'läuft weiter, monatlich kündbar'], [3, 'verlängert sich um 3 Monate'], [6, 'verlängert sich um 6 Monate'], [12, 'verlängert sich um 12 Monate'], [24, 'verlängert sich um 24 Monate'], [0, 'endet von selbst'], ...([0, 1, 3, 6, 12, 24].includes(f.renew) ? [] : [[f.renew, 'verlängert sich um ' + f.renew + ' Monate']])], f.renew)}</select>`)}${field('Erinnern', `<select data-f="lead" id="f-lead">${opt([[7, '1 Woche vorher'], [14, '2 Wochen vorher'], [30, '1 Monat vorher'], [90, '3 Monate vorher'], ...([7, 14, 30, 90].includes(f.lead) ? [] : [[f.lead, f.lead + ' Tage vorher']])], f.lead)}</select>`)}<p class="strong" id="contract-text">${esc(contractText())}</p>${remindBox()}${f.type === 'abo' ? field('Probezeit endet am', input('trial', 'type="date"')) : ''}`}`) : ''}
      ${card('more', 'Weitere Angaben', !f.counted ? 'zählt nicht mit' : f.until ? 'bis ' + german(f.until) : '', `${check('counted', 'Auf dem Bon mitrechnen')}${field('Letztes Mal am', input('until', 'type="date"'), 'Für Raten oder Befristetes. Danach verschwindet der Posten von selbst aus der Rechnung.')}`)}
      ${f.ref ? `<p class="hint">Betreff laut Bank: „${esc(f.ref)}“</p>` : ''}
      ${f.history.length ? `<p class="hint">Früher: ${f.history.map((h) => amt(num(h.cents)) + ' bis ' + german(h.date)).join(', ')}</p>` : ''}
      <p id="form-error" class="error" role="alert" hidden></p>
      <div class="stack"><button class="primary">Speichern</button>${f.id ? '<button type="button" class="text danger" data-act="remove">Posten löschen</button>' : '<button type="button" class="text" data-act="go" data-arg="import">Lieber aus einer Bankdatei einlesen</button>'}</div>
    </div></form>`;
  };
  const openForm = (f) => { F = f; before = stateOf(f); go('posten', f.id); };
  const saveForm = async () => {
    const f = F, fail = (text, id, card) => {
      if (card && !f.open.includes(card)) { f.open += ' ' + card; drawPanel(); }
      $('form-error').textContent = text; $('form-error').hidden = false;
      const el = $(id); if (el) { el.focus(); el.scrollIntoView({ block: 'center' }); }
    };
    const c = parseCents(f.amount);
    if (!f.name.trim()) return fail('Gib einen Namen ein.', 'f-name');
    if (!c) return fail('Gib einen Betrag ein, z. B. 49,90.', 'f-amount');
    if (!/^\d+$/.test(f.every) || Number(f.every) < 1 || Number(f.every) > 60) return fail('Der Rhythmus muss eine Zahl von 1 bis 60 sein.', 'f-every');
    if (f.newPerson && f.newPerson.trim()) return fail('Tippe bei der neuen Person noch auf „Hinzufügen“ oder leere das Feld.', 'f-newPerson', 'share');
    if (f.uneven && f.shares.length + f.extra) {
      const parts = [['f-own', f.own], ...f.shares.map((x) => ['part-' + x.id, x.text])], bad = parts.find(([, t]) => { const v = readShare(t); return v.p !== null ? v.p > 100 : v.c !== null && isNaN(v.c); });
      if (bad) return fail('Gib den Anteil als Betrag oder Prozent ein, z. B. 300 oder 40 %.', bad[0], 'share');
      const sp = splitOf(cleanItem(fromForm(f)));
      if (sp.sum > c + 1 || (!sp.open && Math.abs(sp.sum - c) > 1)) return fail('Zusammen ergeben die Anteile ' + num(sp.sum) + ' statt ' + num(c) + '.', 'f-own', 'share');
    }
    if (f.notice.trim() && !/^\d+$/.test(f.notice.trim())) return fail('Gib die Kündigungsfrist als ganze Zahl ein.', 'f-notice', 'contract');
    if ((f.goal.trim() && isNaN(parseCents(f.goal))) || (f.saved.trim() && isNaN(parseCents(f.saved)))) return fail('Gib beim Sparziel gültige Beträge ein.', 'f-goal', 'goal');
    if (f.cat === '+') { if (!catName(f.newCat)) return fail('Gib der neuen Kategorie einen Namen.', 'f-newCat'); f.cat = addCat(f.type, f.newCat); }
    const old = DB.items.find((x) => x.id === f.id), x = cleanItem({ ...fromForm(f), id: f.id || newId(), next: old && f.next === f.shown ? old.next : f.next });
    if (old && old.cents !== x.cents && old.every === x.every && old.unit === x.unit) x.history = [...old.history, { date: today(), cents: old.cents }];
    DB.items = old ? DB.items.map((y) => y.id === x.id ? x : y) : [...DB.items, x];
    if (x.key) DB.rules[x.key] = { type: x.type, name: x.name };
    if (await commit()) { F = null; leave(); }
  };

  /* ---------- Bankdatei ---------- */
  const analyse = () => {
    const { rows, bad } = Bank.rowsOf(I.src);
    I.rows = rows; I.bad = bad;
    I.ok = rows.length > 0;
    if (!I.ok) return;
    I.transfers = []; I.shares = [];
    I.over ||= new Map(); I.keep ||= new Set(); I.singles ||= new Set(); I.outOver ||= new Map(); I.always ||= new Map();
    const both = [...new Set(rows.map((r) => r.date.slice(0, 7)))].filter((k) => DB.months[k]);
    I.both = both.length;
    // Monate aus älteren Versionen oder von Hand: Welche Buchungen darin stecken, weiß die App nicht
    I.blind = both.filter((k) => !DB.months[k].seen || DB.months[k].gaps).length;
    I.mode = both.length && !I.blind ? 'add' : 'set';
    recount();
    pickDefault();
  };
  const pickDefault = () => { I.pickMonths = new Set(Object.keys(I.months).filter((k) => { const old = DB.months[k], m = I.months[k]; return !old ? !m.partial : I.mode === 'add' ? I.next[k].added + I.next[k].moved > 0 : m.n >= old.n && !m.partial; })); };
  const isMine = (row) => !!People.inBank({ name: row.name, type: 'in' });
  const inMonthRows = (k) => I.rows.filter((r) => r.date.startsWith(k));
  const recount = () => {
    // Geschäftliches zuerst. Was dort landet, steht für nichts anderes mehr zur Wahl.
    // Was gar nicht mitzählt, geht allem anderen vor
    Neutral.mark(I.rows, I.outOver);
    Biz.scan(I.rows, I.over, isMine);
    Neutral.hints(I.rows, (r) => isMine(r) || !!Bank.saveReason(r) || r.group === 'maybe');
    const rest = I.rows.filter((r) => !r.biz && !r.out), carry = (old, now) => now.map((t) => { const o = old.find((x) => x.key === t.key); return o ? { ...t, on: o.on, first: o.first, why: o.why || t.why } : t; });
    I.transfers = carry(I.transfers, Bank.transfers(rest, DB.rules));
    I.shares = carry(I.shares, Bank.shares(rest, DB.rules, isMine));
    const rules = { ...DB.rules };
    // Nur eigene Entscheidungen gehen als Regel ein, nicht was die App selbst vermutet
    I.transfers.forEach((t) => { if (t.on !== t.first) Bank.setRule(rules, t.key, { type: t.on ? 'save' : 'none' }); });
    const shared = new Set(I.shares.filter((t) => t.on).map((t) => t.key));
    const kept = new Map((I.found || []).map((s) => [s.key + '|' + s.n + '|' + s.cents, s]));
    // Der Anteil anderer ist keine Einkunft und wird deshalb nicht vorgeschlagen
    I.found = Bank.find(rest, { ...DB, rules }).filter((s) => s.known || s.type !== 'in' || !shared.has(s.key)).map((s) => {
      const o = kept.get(s.key + '|' + s.n + '|' + s.cents);
      const person = !s.known && (s.type === 'in' || !s.changed) ? People.inBank(s) : null;
      return { ...s, person: person ? person.name : '', pick: o && o.touched ? o.pick : person ? '' : s.known ? (s.changed ? 'yes' : 'known') : s.conf === 'sicher' ? 'yes' : '', touched: !!(o && o.touched), name: o ? o.name : s.name };
    });
    I.saves = new Set(I.transfers.filter((t) => t.on).map((t) => t.key));
    I.shared = shared;
    I.months = Bank.monthly(I.rows, I.saves, shared);
    I.next = Object.fromEntries(Object.entries(I.months).map(([k, m]) => {
      const old = DB.months[k];
      if (!old) return [k, { m, added: m.n, moved: 0 }];
      if (I.mode === 'add') return [k, Bank.extend(old, m, inMonthRows(k), I.saves, shared)];
      // Beim Ersetzen bleiben geschäftliche Buchungen von anderen Konten außen vor
      return [k, { m: { ...m, seen: { ...Object.fromEntries(Object.entries(old.seen || {}).filter(([, v]) => v === 'b')), ...m.seen } }, added: 0, moved: 0 }];
    }));
  };
  const readBank = async (file) => {
    try {
      const src = await Bank.read(file), saved = Bank.recall(src, DB.mappings);
      if (saved) src.map = saved;
      I = { src, name: file.name, columns: false, recalled: !!saved };
      analyse();
      I.columns = !I.ok;
    } catch (e) { I = null; toast(e.message === 'xls' ? 'Das alte Excel-Format .xls geht nicht. Speichere die Datei als .xlsx oder CSV.' : 'Diese Datei lässt sich nicht lesen. Nimm den CSV- oder Excel-Export deiner Bank.'); }
    if (view === 'import') drawPanel(); else go('import');
  };
  /* Geschäftliche Buchungen in der Bankdatei */
  const onBon = (r) => DB.items.find((x) => x.counted && x.key && x.key.split('#')[0] === r.base && (x.type === 'in') === (r.cents > 0) && Math.abs(x.cents - Math.abs(r.cents)) <= x.cents * 0.05);
  const bizText = (r) => r.text && norm(r.text) !== norm(r.name) ? `<span class="ref">„${esc(r.text.length > 70 ? r.text.slice(0, 68) + ' …' : r.text)}“</span>` : '';
  const whyOf = (r) => r.word && Biz.tokens(r.word.text).every((t) => Biz.tokens(r.name).includes(t)) ? 'dein Stichwort' : r.why;
  const wordOffer = (list) => { const lead = list.find((r) => W && W.fp === r.fp) || list.find((r) => r.biz && !r.word && ['maybe', 'pick'].includes(r.group)); return !lead || !lead.biz ? '' : W && W.fp === lead.fp ? wordEditor() : `<button type="button" class="text sub-act" data-act="wordFor" data-arg="${lead.fp}">Künftig automatisch erkennen</button>`; };
  const bizRow = (r, single = true) => `<label class="check wide"><input type="checkbox" id="bz-${r.fp}" data-biz="${r.fp}"${r.biz ? ' checked' : ''}><span class="grow">${single ? esc(r.name) + bizText(r) : german(r.date) + bizText(r)}${single ? `<small>${esc([german(r.date), whyOf(r)].filter(Boolean).join(', '))}</small>` : ''}</span><span>${amt(signed(r.cents))}</span></label>${single ? wordOffer([r]) : ''}`;
  // Mehrere Buchungen desselben Namens: ein Haken für alle, einzeln aufklappbar
  const bizGroups = (rows) => {
    const by = new Map();
    rows.forEach((r) => { const k = Biz.keyOf(r).split('#')[0]; if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
    return [...by.values()].map((l) => {
      if (l.length === 1) return bizRow(l[0]);
      const on = l.filter((r) => r.biz).length, id = 'bg-' + l[0].fp;
      return `<label class="check wide"><input type="checkbox" id="${id}" data-biz="${l.map((r) => r.fp).join(' ')}"${on === l.length ? ' checked' : ''}${on && on < l.length ? ' data-half' : ''}><span class="grow">${esc(l[0].name)}<small>${esc([on && on < l.length ? on + ' von ' + l.length + ' Buchungen' : l.length + ' Buchungen', whyOf(l[0])].filter(Boolean).join(', '))}</small></span><span>${amt(signed(l.reduce((t, r) => t + r.cents, 0)))}</span></label>
        <details class="proof singles" data-card="${id}"${I.singles.has(id) ? ' open' : ''}><summary>Einzeln ansehen</summary>${l.map((r) => bizRow(r, false)).join('')}</details>${wordOffer(l)}`;
    });
  };
  const bizOthers = () => { const q = Biz.tokens(I.q || ''), list = I.rows.filter((r) => !r.group && q.every((t) => (r.tok || []).some((h) => h.startsWith(t)))).reverse(); return (list.slice(0, 30).map((r) => bizRow(r)).join('') || '<p>Nichts gefunden.</p>') + (list.length > 30 ? `<p class="hint">Es gibt ${list.length - 30} weitere. Grenze sie mit der Suche ein.</p>` : ''); };
  const drawBizImport = () => {
    const by = (g) => I.rows.filter((r) => r.group === g).reverse(), done = by('done').length, sure = by('sure'), pick = by('pick'), maybe = by('maybe'), others = I.rows.filter((r) => !r.group).length, known = bizGroups(sure);
    const plan = [...new Map(I.rows.filter((r) => r.biz && r.group !== 'done').map(onBon).filter(Boolean).map((x) => [x.id, x])).values()];
    return `<h3 class="band biz">Geschäftlich?</h3><p class="hint">Haken heißt: Das gehört zu einem Nebenprojekt und zählt nicht zu deinem privaten Geld.</p>
      ${sure.length ? `<h4>Erkannt</h4>${known.slice(0, 8).join('')}${known.length > 8 ? `<details class="card" data-card="sure"${I.sure ? ' open' : ''}><summary><span>Weitere erkannte</span><span class="info">${known.length - 8}</span></summary><div class="card-body">${known.slice(8).join('')}</div></details>` : ''}` : ''}
      ${maybe.length ? `<h4>Könnte dazugehören</h4><p class="hint">Hak an, was stimmt.</p>${bizGroups(maybe).slice(0, 20).join('')}` : ''}
      ${pick.length ? `<h4>Von dir ausgewählt</h4>${bizGroups(pick).join('')}` : ''}
      ${!sure.length && !maybe.length && !pick.length ? `<p>${done ? 'Nichts Neues erkannt.' : 'Nichts erkannt. Such die Buchungen einmal heraus, danach findet die App sie selbst.'}</p>` : ''}
      ${done ? `<p class="hint">${done === 1 ? '1 Buchung ist' : done + ' Buchungen sind'} schon erfasst.</p>` : ''}
      ${plan.map((x) => `<label class="check"><input type="checkbox" data-keep="${x.id}"${I.keep.has(x.id) ? '' : ' checked'}><span>„${esc(x.name)}“ auf dem Bon nicht mehr privat mitrechnen<small>Sonst zählt der Posten doppelt.</small></span></label>`).join('')}
      ${others ? `<details class="card" data-card="biz"${I.bizOpen ? ' open' : ''}><summary><span>Andere Buchung suchen</span><span class="info">${others}</span></summary><div class="card-body"><input class="search" id="biz-q" type="search" value="${esc(I.q || '')}" placeholder="Name oder Betreff" aria-label="Buchung suchen"><div id="biz-list">${bizOthers()}</div></div></details>` : ''}
      <div class="tear"></div>`;
  };
  /* Zählt nicht mit */
  const outRow = (r, single = true) => `<label class="check wide"><input type="checkbox" id="nx-${r.fp}" data-out="${r.fp}"${r.out ? ' checked' : ''}><span class="grow">${single ? esc(r.name) : german(r.date)}${bizText(r)}${single ? `<small>${esc([german(r.date), r.outWhy].filter(Boolean).join(', '))}</small>` : ''}</span><span>${amt(signed(r.cents))}</span></label>`;
  const outGroups = (rows) => {
    const by = new Map();
    rows.forEach((r) => { const k = Neutral.keyOf(r); if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
    return [...by].map(([k, l]) => {
      const id = 'ng-' + l[0].fp, on = l.some((r) => r.out), known = Neutral.nameKey(l[0]) || k, keep = I.always.has(known) ? !!I.always.get(known) : !!DB.out.names[known];
      return (l.length === 1 ? outRow(l[0]) : `<label class="check wide"><input type="checkbox" id="${id}" data-out="${l.map((r) => r.fp).join(' ')}"${l.every((r) => r.out) ? ' checked' : on ? ' data-half' : ''}><span class="grow">${esc(l[0].name)}<small>${esc([l.length + ' Buchungen', l[0].outWhy].filter(Boolean).join(', '))}</small></span><span>${amt(signed(l.reduce((t, r) => t + r.cents, 0)))}</span></label>
        <details class="proof singles" data-card="${id}"${I.singles.has(id) ? ' open' : ''}><summary>Einzeln ansehen</summary>${l.map((r) => outRow(r, false)).join('')}</details>`)
        + (on ? `<label class="check always"><input type="checkbox" id="al-${l[0].fp}" data-always="${esc(known)}" data-name="${esc(l[0].name)}"${keep ? ' checked' : ''}><span>Künftig immer bei „${esc(l[0].name)}“<small>${l[0].cents > 0 ? 'Gilt für alles, was von dort kommt.' : 'Gilt für alles, was dorthin geht.'}</small></span></label>` : '');
    }).join('');
  };
  const outOthers = () => { const q = Biz.tokens(I.oq || ''), list = I.rows.filter((r) => !r.out && !r.outWhy && !r.outBefore && !r.biz && !I.outOver.has(r.fp) && q.every((t) => (r.tok || []).some((h) => h.startsWith(t)))).reverse(); return (list.slice(0, 30).map((r) => outRow(r)).join('') || '<p>Nichts gefunden.</p>') + (list.length > 30 ? `<p class="hint">Es gibt ${list.length - 30} weitere. Grenze sie mit der Suche ein.</p>` : ''); };
  const outNew = () => I.rows.filter((r) => r.out && !r.outBefore);
  const drawOut = () => {
    // Abgewähltes bleibt an seinem Platz stehen, damit ein Fehltipp leicht zurückgeht
    const all = I.rows.filter((r) => !r.biz).reverse(), old = all.filter((r) => r.outBefore), maybe = all.filter((r) => r.outWhy), now = all.filter((r) => !r.outBefore && !r.outWhy && (r.out || I.outOver.has(r.fp))), plan = [...new Map(outNew().map(onBon).filter(Boolean).map((x) => [x.id, x])).values()];
    return `<h3 class="band out">Zählt nicht mit?</h3><p class="hint">Für Umbuchungen zwischen deinen eigenen Konten oder Geld, das du nur geparkt hattest. Haken heißt: weder Einnahme noch Ausgabe.</p>
      ${now.length ? outGroups(now) : ''}
      ${maybe.length ? `<h4>Könnte dazugehören</h4>${outGroups(maybe.slice(0, 40))}` : ''}
      ${old.length ? `<details class="card" data-card="outold"${I.outOld ? ' open' : ''}><summary><span>Schon gemerkt</span><span class="info">${old.length}</span></summary><div class="card-body">${outGroups(old)}</div></details>` : ''}
      ${plan.map((x) => `<label class="check"><input type="checkbox" data-keep="${x.id}"${I.keep.has(x.id) ? '' : ' checked'}><span>„${esc(x.name)}“ auch auf dem Bon nicht mehr mitrechnen</span></label>`).join('')}
      <details class="card" data-card="out"${I.outOpen ? ' open' : ''}><summary><span>Buchung suchen</span></summary><div class="card-body"><input class="search" id="out-q" type="search" value="${esc(I.oq || '')}" placeholder="Name oder Betreff" aria-label="Buchung suchen, die nicht mitzählt"><div id="out-list">${outOthers()}</div></div></details>
      <div class="tear"></div>`;
  };
  // Stichwort anlegen oder ändern. W.fp ist die Buchung, von der es ausgeht.
  const wordPreview = () => {
    const w = { text: W.text, side: W.side }, bad = Biz.problem(W.text, W.id);
    if (bad) return esc(bad);
    const from = I && I.rows ? I.rows : DB.biz.entries, list = from.filter((r) => Biz.hits(w, r)), names = [...new Set(list.map((r) => r.name))], row = W.fp && I && I.rows.find((r) => r.fp === W.fp);
    if (row && !list.includes(row)) return 'Passt nicht mehr auf die gewählte Buchung.';
    const where = I && I.rows ? 'in dieser Datei' : 'bei den erfassten';
    return !list.length ? `Trifft noch keine Buchung ${where}.` : `Trifft ${list.length === 1 ? '1 Buchung' : list.length + ' Buchungen'} ${where}: ${esc(names.slice(0, 3).join(', '))}${names.length > 3 ? ' und ' + (names.length - 3) + ' weitere. Das ist recht allgemein.' : '.'}`;
  };
  const wordEditor = () => {
    const row = W.fp && I && I.rows.find((r) => r.fp === W.fp), a = row ? Biz.general(row.name) || row.name : '', b = row ? Biz.general(row.text) : '';
    return `<div class="editor">${field('Woran erkennen?', `<input id="w-text" maxlength="60" value="${esc(W.text)}" placeholder="Name oder Wort">`)}
      ${row ? `<div class="chips">${a ? `<button type="button" class="chip" data-act="wordFill" data-arg="${esc(a)}" aria-pressed="${norm(W.text) === norm(a)}">Name</button>` : ''}${b && norm(b) !== norm(a) ? `<button type="button" class="chip" data-act="wordFill" data-arg="${esc(b)}" aria-pressed="${norm(W.text) === norm(b)}">Betreff ohne Datum</button>` : ''}</div>` : ''}
      <div class="sides" role="group" aria-label="Gilt für">${[['both', 'Beides'], ['in', 'Einnahmen'], ['out', 'Ausgaben']].map(([k, t]) => `<button type="button" class="chip" data-act="wordSide" data-arg="${k}" aria-pressed="${W.side === k}">${t}</button>`).join('')}</div>
      <button type="button" class="text" id="w-digits" data-act="wordDigits"${/\d/.test(W.text) ? '' : ' hidden'}>Zahlen und Datum entfernen</button>
      <p class="hint" id="w-preview" aria-live="polite">${wordPreview()}</p>
      <div class="pair"><button type="button" class="primary" data-act="wordSave">Merken</button><button type="button" class="outline" data-act="wordStop">Abbrechen</button></div>${W.id ? '<button type="button" class="text danger" data-act="wordDrop">Stichwort löschen</button>' : ''}</div>`;
  };
  const drawImport = () => {
    if (!I) return `<div class="paper"><div class="sheet">${head('Bankdatei einlesen')}<p>Lade den Umsatz-Export aus deinem Online-Banking, als CSV oder Excel. Am besten über mehrere Monate, dann erkennt die App auch, was sich wiederholt.</p><div class="stack"><button type="button" class="primary" data-act="pick" data-arg="bank">Datei wählen</button>${demo ? '<button type="button" class="outline" data-act="sample">Musterdatei einlesen</button>' : ''}<button type="button" class="text" data-act="saveSample">Musterdatei herunterladen</button><button type="button" class="text" data-act="go" data-arg="hilfe|bankdatei">Hilfe dazu</button></div><p class="hint">Die Datei wird nur auf diesem Gerät gelesen und nicht gespeichert. Behalten werden nur die Posten, die du annimmst, und die Monatssummen${DB.biz.on ? ', dazu deine geschäftlichen Buchungen' : ''}.</p></div></div>`;
    const cols = [['', 'nicht vorhanden'], ...I.src.head.map((h, i) => [i, h || 'Spalte ' + (i + 1)])];
    const mapping = `<details class="card" data-card="cols"${I.columns ? ' open' : ''}><summary><span>Spalten</span><span class="info">${!I.ok ? 'bitte zuordnen' : I.recalled ? 'gemerkt' : 'erkannt'}</span></summary><div class="card-body">${Object.entries(Bank.FIELDS).map(([k, [label]]) => field(label, `<select data-map="${k}">${opt(cols, I.src.map[k] ?? '')}</select>`)).join('')}<p class="hint">Nötig sind Datum und Betrag (oder Soll und Haben). Empfänger und Verwendungszweck machen die Vorschläge besser. Die Zuordnung merkt sich die App für diese Bank.</p></div></details>`;
    if (!I.ok) return `<div class="paper"><div class="sheet">${head('Bankdatei einlesen')}<p>Ich finde in <strong>${esc(I.name)}</strong> keine Buchungen. Welche Spalte ist welche?</p>${mapping}<button type="button" class="text" data-act="pick" data-arg="bank">Andere Datei wählen</button></div></div>`;
    const fresh = I.found.filter((s) => s.pick !== 'known'), known = I.found.length - fresh.length, saves = I.transfers.filter((t) => t.on || t.why), sharing = new Set(I.shares.filter((t) => t.on).map((t) => t.key)), others = I.transfers.filter((t) => !t.on && !t.why && !sharing.has(t.key)), gave = I.shares.filter((t) => t.first || t.on), credits = I.shares.filter((t) => !t.first && !t.on);
    const proof = (s) => `<details class="proof"><summary>${s.rows.length < s.n ? 'Letzte ' + s.rows.length + ' Buchungen' : s.n === 1 ? 'Buchung' : 'Buchungen'} ansehen</summary>${s.rows.map((r) => `<p><span>${german(r.date)}</span><span>${amt(num(r.cents))}</span><span>${esc(r.text || 'ohne Betreff')}</span></p>`).join('')}</details>`;
    const refLine = (s) => s.ref && norm(s.ref) !== norm(s.name) ? `<p class="ref">„${esc(s.ref)}“</p>` : '';
    const transfer = (t) => `<label class="check wide"><input type="checkbox" data-save="${esc(t.key)}"${t.on ? ' checked' : ''}><span class="grow">${esc(t.name)}${t.ref ? `<span class="ref">„${esc(t.ref)}“</span>` : ''}<small>${esc([/^Betreff/.test(t.why) ? '' : t.why, t.n + ' ×'].filter(Boolean).join(', '))}</small></span><span>${amt(num(t.cents))}</span></label>`;
    const credit = (t) => `<label class="check wide"><input type="checkbox" data-share="${esc(t.key)}"${t.on ? ' checked' : ''}><span class="grow">${esc(t.name)}${t.ref ? `<span class="ref">„${esc(t.ref)}“</span>` : ''}<small>${t.n} ×</small></span><span>${amt(num(t.cents))}</span></label>`;
    const span = I.rows[0].date.slice(0, 7) === I.rows[I.rows.length - 1].date.slice(0, 7);
    return `<div class="paper"><div class="sheet">${head('Bankdatei einlesen')}
      <p class="line"><span>${I.rows.length} Buchungen${I.bad ? `, ${I.bad} Zeilen übersprungen` : ''}</span><span>${german(I.rows[0].date)}<br>bis ${german(I.rows[I.rows.length - 1].date)}</span></p>
      ${mapping}
      ${I.both ? `<h3 class="ask-mode">${I.both === 1 ? 'Einen dieser Monate' : I.both + ' dieser Monate'} hast du schon gespeichert</h3>
      <div class="sides two" role="group" aria-label="Umgang mit gespeicherten Monaten"><button type="button" class="chip" data-act="mode" data-arg="add" aria-pressed="${I.mode === 'add'}">Ergänzen</button><button type="button" class="chip" data-act="mode" data-arg="set" aria-pressed="${I.mode === 'set'}">Ersetzen</button></div>
      <p class="hint">${I.mode === 'set' ? 'Diese Monate werden mit der Datei neu berechnet.' + (I.blind ? ' Das ist einmal nötig, weil die App bei älteren Einträgen nicht weiß, welche Buchungen darin stecken. Danach kannst du ergänzen.' : ' Was von einem anderen Konto stammt, fällt dabei weg.') : I.blind ? 'Vorsicht: Bei ' + (I.blind === 1 ? 'einem Monat' : I.blind + ' Monaten') + ' weiß die App nicht, was schon drin ist, und zählt alles dazu. Nimm das nur für ein zweites Konto.' : 'Nur neue Buchungen kommen dazu, nichts zählt doppelt. Das passt auch für ein zweites Konto.'}</p><div class="tear"></div>` : ''}
      ${DB.biz.on ? drawBizImport() : ''}
      <h3 class="band save">Zurückgelegt?</h3><p class="hint">Haken heißt: Das ist gespart, nicht ausgegeben. Die App merkt sich das fürs nächste Mal.</p>
      ${saves.map(transfer).join('') || '<p>Keine Ansparung erkannt.</p>'}
      ${others.length ? `<details class="card" data-card="others"${I.others ? ' open' : ''}><summary><span>Weitere Überweisungen</span><span class="info">${others.length}</span></summary><div class="card-body">${others.slice(0, 60).map(transfer).join('')}</div></details>` : ''}
      ${I.shares.length ? `<div class="tear"></div>
      <h3 class="band people">Von anderen für geteilte Kosten?</h3><p class="hint">Haken heißt: Das macht deine Ausgaben kleiner und ist keine Einkunft. Auch das merkt sich die App.</p>
      ${gave.map(credit).join('')}
      ${credits.length ? `<details class="card" data-card="credits"${I.credits ? ' open' : ''}><summary><span>${gave.length ? 'Weitere Gutschriften' : 'Gutschriften ansehen'}</span><span class="info">${credits.length}</span></summary><div class="card-body">${credits.slice(0, 60).map(credit).join('')}</div></details>` : ''}` : ''}
      <div class="tear"></div>
      ${drawOut()}
      <h3 class="band abo">Regelmäßige Zahlungen</h3>
      ${span ? '<p class="hint">Die Datei umfasst nur einen Monat. Wiederholungen erkennt die App erst ab zwei Monaten, deshalb siehst du hier nur Vermutungen.</p>' : ''}
      ${fresh.length ? '' : '<p>Nichts Neues gefunden.</p>'}
      ${fresh.map((s) => `<article class="found ${s.type}${s.pick === 'no' ? ' no' : ''}"><div class="found-top"><input data-sname="${s.id}" value="${esc(s.name)}" maxlength="60" aria-label="Name"><strong>${amt(num(s.cents))}</strong></div>${refLine(s)}<p class="hint">${s.changed ? `Bisher ${amt(num(s.old))}. Übernehmen ändert den Betrag.` : esc([rhythmText(s), s.n > 1 ? s.n + ' × gefunden' : 'erst 1 × gefunden', s.vary ? 'Betrag schwankt, mittlerer Wert' : '', s.split ? 'an ' + s.rowsName : '', /^Betreff/.test(s.why || '') ? '' : s.why].filter(Boolean).join(', '))}${s.rise && !s.changed ? `, vorher ${amt(num(s.rise.cents))}` : ''}</p>${s.person ? `<p class="strong">${s.type === 'in' ? 'Das ist wohl der Anteil von ' + esc(s.person) + '. Er ist auf deinem Bon schon abgezogen, also besser ablehnen.' : 'Das ist wohl dein Anteil an ' + esc(s.person) + '. Er steckt schon in den geteilten Posten, also besser ablehnen.'}</p>` : ''}${proof(s)}<div class="found-actions">${s.known ? '' : `<select data-stype="${s.id}" aria-label="Art">${opt([...(s.type === 'in' ? [['in', 'Einkunft']] : [['fix', 'Fixkosten'], ['abo', 'Abo'], ['save', 'Ansparung']]), ...(DB.biz.on ? [['biz', 'Geschäftlich']] : []), ['out', 'Zählt nicht mit']], s.type)}</select>`}<button type="button" data-act="pickYes" data-arg="${s.id}" aria-pressed="${s.pick === 'yes'}">Annehmen</button><button type="button" data-act="pickNo" data-arg="${s.id}" aria-pressed="${s.pick === 'no'}">Ablehnen</button></div></article>`).join('')}
      ${known ? `<p class="hint">${known === 1 ? '1 Posten steht' : known + ' Posten stehen'} schon unverändert auf deinem Bon.</p>` : ''}
      <div class="tear"></div>
      <h3 class="band in">Monate für den Rückblick</h3>
      ${DB.biz.on ? '<p class="hint">Ohne deine geschäftlichen Buchungen.</p>' : ''}
      ${Object.keys(I.months).sort().map((k) => { const old = DB.months[k], { m, added, moved } = I.next[k]; return `<label class="check wide"><input type="checkbox" id="mo-${k}" data-month="${k}"${I.pickMonths.has(k) ? ' checked' : ''}><span class="grow">${esc(monthName(k))}<small>${esc([m.partial ? 'wohl unvollständig' : '', !old ? '' : I.mode === 'set' ? 'ersetzt den gespeicherten Stand' : added || moved ? [added && added + ' neu', moved && moved + ' anders zugeordnet'].filter(Boolean).join(', ') : 'nichts Neues'].filter(Boolean).join(', '))}</small></span><span class="${m.in - m.out < 0 ? 'minus' : ''}">${amt(signed(m.in - m.out))}</span></label>`; }).join('')}
      <div class="stack stick"><button type="button" class="primary" data-act="importDone">${esc(importLabel())}</button></div><button type="button" class="text" data-act="importStop">Verwerfen</button>
    </div></div>`;
  };
  const importLabel = () => { const a = I.found.filter((s) => s.pick === 'yes').length, b = I.pickMonths.size, c = I.rows.filter((r) => r.biz && r.group !== 'done').length, d = outNew().length; return a + b + c + d ? 'Übernehmen: ' + [a && (a === 1 ? '1 Posten' : a + ' Posten'), c && c + ' geschäftlich', d && d + ' nicht mitgezählt', b && (b === 1 ? '1 Monat' : b + ' Monate')].filter(Boolean).join(', ') : 'Nur Markierungen merken'; };
  const importDone = async () => {
    DB.mappings[I.src.sign] = { ...I.src.map };
    Bank.forgetWrong(I.rows, DB.rules);
    I.transfers.forEach((t) => { const name = t.split && t.ref ? t.name + ': ' + t.ref : t.name; if (t.on) Bank.setRule(DB.rules, t.key, { type: 'save', name }); else if (t.why || (DB.rules[t.key] && DB.rules[t.key].type !== 'share')) Bank.setRule(DB.rules, t.key, { type: 'none', name }); });
    I.shares.forEach((t) => { const name = t.split && t.ref ? t.name + ': ' + t.ref : t.name; if (t.on) Bank.setRule(DB.rules, t.key, { type: 'share', name }); else if (t.first) Bank.setRule(DB.rules, t.key, { type: 'none', name }); });
    I.found.forEach((s) => {
      if (s.pick === 'no') { if (!s.known) DB.ignored.push(s.key + '|' + s.type); return; }
      const old = DB.items.find((x) => x.id === s.known);
      if (old && !old.key) old.key = s.key;
      if (old && !old.sig) Object.assign(old, { sig: s.sig, ref: s.ref });
      if (s.pick !== 'yes') return;
      if (old) { old.history = [...old.history, { date: s.rise ? s.rise.date : s.last, cents: old.cents }]; old.cents = s.cents; return; }
      const x = cleanItem({ type: s.type, name: s.name, cents: s.cents, every: s.every, unit: s.unit, next: s.next, cat: knownCat(s.type, s.cat), key: s.key, sig: s.sig, ref: s.ref, history: s.rise ? [s.rise] : [] });
      if (x) { DB.items.push(x); Bank.setRule(DB.rules, s.key, { type: s.type, name: x.name }); }
    });
    const text = importLabel().replace('Übernehmen: ', ''), some = I.found.some((s) => s.pick === 'yes'), jump = I.pickMonths.size && !some, biz = I.rows.filter((r) => r.biz && r.group !== 'done');
    Object.keys(I.months).forEach((k) => {
      if (I.pickMonths.has(k)) { DB.months[k] = I.next[k].m; return; }
      // Nicht übernommene Monate: nur umbuchen, was jetzt geschäftlich ist oder nicht mehr mitzählt
      const u = DB.months[k] && Bank.extend(DB.months[k], null, inMonthRows(k), I.saves, I.shared, true);
      if (u && u.moved) DB.months[k] = u.m;
    });
    [...I.rows.filter((r) => r.biz && r.group !== 'done'), ...outNew()].map(onBon).filter((x) => x && !I.keep.has(x.id)).forEach((x) => { x.counted = false; });
    Biz.apply(I.rows);
    Neutral.apply(I.rows, I.always);
    if (!await commit()) return;
    if (I.pickMonths.size) year = [...I.pickMonths].sort().pop().slice(0, 4);
    I = null;
    toast(/^Nur/.test(text) ? 'Markierungen gemerkt.' : text + ' übernommen.');
    leave();
    if (biz.length && !some) { ym = biz[biz.length - 1].date.slice(0, 7); go('geschaeft'); } else if (jump) go('jahr');
  };

  /* ---------- Rückblick ---------- */
  const years = () => [...new Set([...Object.keys(DB.months), ...(DB.biz.on ? DB.biz.entries.map((e) => e.date) : [])].map((k) => k.slice(0, 4)).concat(today().slice(0, 4)))].sort();
  // Zahlen eines Monats für die gewählte Ansicht: alles, privat oder geschäftlich
  const monthFor = (k, t = tab) => {
    const m = Biz.month(k), b = DB.biz.on ? Biz.sum(Biz.inMonth(k)) : { n: 0, in: 0, out: 0 };
    if (t === 'biz') return b.n ? { in: b.in, out: b.out, saved: 0, shared: 0, partial: false } : undefined;
    return m && t === 'alles' ? { ...m, in: m.in + b.in, out: m.out + b.out } : m;
  };
  const sumYear = (y, t = tab) => { const s = { n: 0, rest: 0, in: 0, out: 0, saved: 0, shared: 0 }; for (let i = 1; i < 13; i++) { const m = monthFor(y + '-' + String(i).padStart(2, '0'), t); if (m) { s.n++; s.rest += m.in - m.out; ['in', 'out', 'saved', 'shared'].forEach((k) => { s[k] += m[k]; }); } } return s; };
  const drawBizYear = (t, prev) => {
    const top = (sign) => { const by = {}; DB.biz.entries.filter((e) => e.date.startsWith(year) && Math.sign(e.cents) === sign).forEach((e) => { const k = norm(e.name); (by[k] ||= { name: e.name, cents: 0 }).cents += Math.abs(e.cents); }); return Object.values(by).sort((a, b) => b.cents - a.cents); };
    const list = (title, all) => all.length ? `<div class="tear"></div><h3>${title}</h3>${all.slice(0, 5).map((x) => `<p class="line"><span>${esc(x.name)}</span><span>${amt(num(x.cents))}</span></p>`).join('')}${all.length > 5 ? `<p class="line soft"><span>${all.length - 5} weitere</span><span>${amt(num(all.slice(5).reduce((s, x) => s + x.cents, 0)))}</span></p>` : ''}` : '';
    return `<div class="tear"></div><p class="line"><span>Einnahmen</span><span>${amt(num(t.in))}</span></p><p class="line"><span>Ausgaben</span><span>${amt('−' + num(t.out))}</span></p>
      <div class="total"><span>Unterm Strich</span><strong class="${signed(t.rest).length > 8 ? 'long' : ''}${t.rest < 0 ? ' minus' : ''}">${amt(signed(t.rest))}</strong></div>
      ${Biz.tax(t.rest) ? `<p class="line soft"><span>Steuerrücklage, ${DB.biz.tax} %</span><span>${amt(num(Biz.tax(t.rest)))}</span></p>` : ''}
      ${prev.n ? `<p class="line"><span>${year - 1}</span><span>${amt(signed(prev.rest))}</span></p>` : ''}
      ${list('Woher es kam', top(1))}${list('Wofür es ausging', top(-1))}
      <button type="button" class="outline" data-act="excelBiz">Alle Buchungen als Excel</button>`;
  };
  const drawYear = () => {
    const all = years();
    if (!all.includes(year)) year = Object.keys(DB.months).sort().pop()?.slice(0, 4) || today().slice(0, 4);
    const split = DB.biz.on && DB.biz.entries.length > 0;
    if (!split) tab = 'alles';
    const M = Object.fromEntries(Array.from({ length: 12 }, (_, i) => year + '-' + String(i + 1).padStart(2, '0')).map((k) => [k, monthFor(k)])), isBiz = tab === 'biz';
    const list = Array.from({ length: 12 }, (_, i) => year + '-' + String(i + 1).padStart(2, '0')), t = sumYear(year), prev = sumYear(String(year - 1)), have = list.filter((k) => M[k]);
    const rest = (k) => M[k].in - M[k].out, max = Math.max(1, ...have.map((k) => Math.abs(rest(k)))), sorted = [...have].sort((a, b) => rest(a) - rest(b)), over = have.filter((k) => rest(k) < 0).length;
    const full = have.filter((k) => !M[k].partial), text = signed(t.rest);
    const neg = have.some((k) => rest(k) < 0), zero = neg ? 50 : 0, scale = neg ? 50 : 100;
    return `<div class="paper"><div class="sheet">
      <div class="month"><button type="button" class="step" data-act="year" data-arg="-1" aria-label="Jahr zurück"${all.indexOf(year) < 1 ? ' disabled' : ''}>${BACK}</button><h2 class="month-name">Jahresbon ${esc(year)}</h2><button type="button" class="step flip" data-act="year" data-arg="1" aria-label="Jahr vor"${all.indexOf(year) >= all.length - 1 ? ' disabled' : ''}>${BACK}</button></div>
      ${split ? `<div class="sides" role="group" aria-label="Ansicht">${[['alles', 'Alles'], ['privat', 'Privat'], ['biz', 'Geschäftlich']].map(([k, n]) => `<button type="button" class="chip" data-act="tab" data-arg="${k}" aria-pressed="${tab === k}">${n}</button>`).join('')}</div>` : ''}
      <p class="line soft"><span>${isBiz ? 'Einnahmen minus Ausgaben' : 'Tatsächlich übrig'}</span><span>${isBiz ? 'je Monat' : 'laut Konto'}</span></p><div class="tear"></div>
      ${have.length ? '' : `<p class="empty">${isBiz ? 'Für dieses Jahr ist noch nichts Geschäftliches erfasst.' : 'Für dieses Jahr ist noch kein Monat gespeichert. Lies eine Bankdatei ein oder trag einen Monat von Hand nach.'}</p>`}
      <div class="bars">${list.map((k, i) => { const m = M[k]; if (!m) return `<button type="button" class="bar none" data-act="monthOpen" data-arg="${k}" aria-label="${esc(monthName(k))} eintragen"><span>${MONTHS[i]}</span><span></span><span>–</span></button>`; const r = rest(k), w = Math.abs(r) / max * scale; return `<button type="button" class="bar${r < 0 ? ' neg' : ''}${m.partial ? ' part' : ''}" data-act="monthOpen" data-arg="${k}"><span>${MONTHS[i]}</span><svg aria-hidden="true" width="100%" height="20"><rect x="${r < 0 ? zero - w : zero}%" y="1" width="${w}%" height="18"></rect><rect class="axis" x="${zero}%" y="0" width="1" height="20"></rect></svg><span>${amt((r > 0 ? '+' : '') + Math.round(r / 100).toLocaleString('de-DE').replace('-', '−'))}</span></button>`; }).join('')}</div>
      ${have.length && isBiz ? drawBizYear(t, prev) : ''}
      ${have.length && !isBiz ? `<div class="tear"></div>
      ${full.length > 1 ? `<p class="line"><span>Teuerster Monat</span><span>${esc(monthName([...full].sort((a, b) => M[b].out - M[a].out)[0], false))}</span></p><p class="line"><span>Günstigster Monat</span><span>${esc(monthName([...full].sort((a, b) => M[a].out - M[b].out)[0], false))}</span></p>` : ''}
      <p class="line"><span>Überzogen</span><span>${over} von ${have.length}</span></p>
      <p class="line"><span>Eingang</span><span>${amt(num(t.in))}</span></p><p class="line"><span>Ausgegeben</span><span>${amt(num(t.out))}</span></p>${t.shared ? `<p class="line soft"><span>Anteil anderer, abgezogen</span><span>${amt(num(t.shared))}</span></p>` : ''}
      <div class="total"><span>${t.rest < 0 ? 'Drüber' : 'Übrig'}</span><strong class="${text.length > 9 ? 'long' : ''}${t.rest < 0 ? ' minus' : ''}">${amt(text)}</strong></div>
      ${split && tab === 'alles' ? `<p class="line"><span>davon privat</span><span>${amt(signed(sumYear(year, 'privat').rest))}</span></p><p class="line"><span>davon geschäftlich</span><span>${amt(signed(t.rest - sumYear(year, 'privat').rest))}</span></p>` : ''}
      <p class="line"><span>davon zurückgelegt</span><span>${amt(num(t.saved))}</span></p>
      ${prev.n ? `<p class="line"><span>${year - 1} (${prev.n === 1 ? '1 Monat' : prev.n + ' Monate'})</span><span>${amt(signed(prev.rest))}</span></p>` : ''}
      ${have.some((k) => M[k].partial) ? '<p class="hint">Blasse Balken sind unvollständige Monate.</p>' : ''}` : ''}
      <button type="button" class="${Object.keys(DB.months).length ? 'outline' : 'primary'}" data-act="go" data-arg="import">Bankdatei einlesen</button>
    </div></div>`;
  };
  const drawMonth = () => {
    const k = arg, m = Biz.month(k), biz = DB.biz.on ? Biz.sum(Biz.inMonth(k)) : { n: 0 }, plan = totals(k), fixed = plan.fix + plan.abo, skipped = m && m.seen ? Object.values(m.seen).filter((v) => v === 'x').length : 0;
    const line = (a, b, c = '') => `<p class="line ${c}"><span>${esc(a)}</span><span>${amt(b)}</span></p>`;
    return `<form data-form="month" class="paper" autocomplete="off"><div class="sheet">${head(monthName(k))}
      ${m ? `${line('Eingang', num(m.in))}${line('Ausgegeben', num(-m.out))}${m.shared ? line('Anteil anderer, abgezogen', num(m.shared), 'soft') : ''}<div class="total"><span>${m.in < m.out ? 'Drüber' : 'Übrig'}${biz.n ? ' privat' : ''}</span><strong class="${m.in < m.out ? 'minus' : ''}">${amt(num(m.in - m.out))}</strong></div>${line('davon zurückgelegt', num(m.saved))}${skipped ? `<p class="hint">${skipped === 1 ? '1 Buchung zählt' : skipped + ' Buchungen zählen'} nicht mit, zum Beispiel Umbuchungen.</p>` : ''}${m.out > fixed && fixed ? `<div class="tear"></div>${line('Fixes laut deinem Bon', num(fixed))}${line('Alles andere', num(m.out - fixed))}<p class="hint">Einkäufe, Tanken, Bargeld und was sonst noch über das Konto ging. Gerechnet mit deinen heutigen Posten.${!m.shared && DB.people.some((p) => People.net(p) > 0) ? ' Hier steckt womöglich noch drin, was andere dir erstattet haben. Lies die Bankdatei noch einmal ein, dann wird es abgezogen.' : ''}</p>` : ''}${m.partial ? '<p class="hint">Die Bankdatei deckt diesen Monat wohl nicht ganz ab.</p>' : ''}` : '<p>Für diesen Monat ist noch nichts gespeichert.</p>'}
      ${biz.n ? `<div class="tear"></div><h2 class="band-link"><button type="button" class="band biz" data-act="bizMonth" data-arg="${k}"><span>Geschäftlich</span><span>${amt(signed(biz.net))}${NEXT}</span></button></h2>` : ''}
      <details class="card"${m ? '' : ' open'}><summary><span>${m ? 'Von Hand ändern' : 'Von Hand eintragen'}</span></summary><div class="card-body">${field('Eingang in Euro', `<input id="m-in" inputmode="decimal" value="${m ? plain(m.in) : ''}">`)}${field('Ausgegeben in Euro', `<input id="m-out" inputmode="decimal" value="${m ? plain(m.out) : ''}">`, 'Nur dein Teil: ohne das, was andere dir für geteilte Kosten erstatten.')}${field('Zurückgelegt in Euro', `<input id="m-saved" inputmode="decimal" value="${m ? plain(Math.max(0, m.saved)) : ''}">`)}<p id="form-error" class="error" role="alert" hidden></p><button class="primary">Monat speichern</button></div></details>
      ${m ? '<button type="button" class="text danger" data-act="monthDrop">Monat löschen</button>' : ''}</div></form>`;
  };

  /* ---------- Geschäftlich ---------- */
  const bizForm = (e) => ({ id: e.id || '', side: e.side || (e.cents < 0 ? 'out' : 'in'), name: e.name || '', amount: e.amount !== undefined ? e.amount : e.cents ? plain(Math.abs(e.cents)) : '', date: e.date || (ym === thisMonth() ? today() : ym + '-01'), bank: !!e.fp, text: e.text || '' });
  const openBiz = (e) => { G = bizForm(e); gWas = JSON.stringify(G); drawPanel(); $('biz-form').scrollIntoView({ block: 'start' }); if (!G.bank && matchMedia('(pointer: fine)').matches) $('g-name').focus(); };
  const drawBizForm = () => `<form data-form="biz" id="biz-form" class="editor" autocomplete="off" novalidate><h3>${!G.id ? 'Neue Buchung' : G.bank ? 'Buchung aus der Bankdatei' : 'Buchung ändern'}</h3>
      ${G.bank ? '' : `<div class="sides two" role="group" aria-label="Art">${[['in', 'Einnahme'], ['out', 'Ausgabe']].map(([k, t]) => `<button type="button" class="chip" data-act="bizSide" data-arg="${k}" aria-pressed="${G.side === k}">${t}</button>`).join('')}</div>`}
      ${field(G.side === 'in' ? 'Von wem?' : 'Wofür oder an wen?', `<input id="g-name" data-g="name" maxlength="60" value="${esc(G.name)}" placeholder="${G.side === 'in' ? 'z. B. Musterakademie' : 'z. B. Fachbuch'}">`)}
      ${G.bank ? `<p class="line"><span>${german(G.date)}</span><span>${amt((G.side === 'in' ? '+' : '−') + G.amount)}</span></p>${G.text ? `<p class="ref">„${esc(G.text)}“</p>` : ''}` : `<div class="pair">${field('Betrag in Euro', `<input id="g-amount" data-g="amount" inputmode="decimal" maxlength="12" value="${esc(G.amount)}" placeholder="0,00">`)}${field('Datum', `<input id="g-date" data-g="date" type="date" value="${esc(G.date)}">`)}</div>${G.id ? '' : '<p class="hint">Kommt sie später in der Bankdatei vor, zählt sie trotzdem nur einmal.</p>'}`}
      <p id="form-error" class="error" role="alert" hidden></p><div class="pair"><button class="primary">Speichern</button><button type="button" class="outline" data-act="bizClose">Abbrechen</button></div>
      ${G.id ? `<button type="button" class="text${G.bank ? '' : ' danger'}" data-act="bizDrop">${G.bank ? 'Doch privat' : 'Buchung löschen'}</button>` : ''}</form>`;
  const drawBiz = () => {
    const list = Biz.inMonth(ym), t = Biz.sum(list), part = (title, sign, total) => { const l = list.filter((e) => Math.sign(e.cents) === sign); return l.length ? `<h3 class="band biz"><span>${title}</span><span>${amt(total)}</span></h3><ul>${l.map((e) => `<li><button type="button" class="row tall" data-act="bizEdit" data-arg="${esc(e.id)}"><span class="name">${esc(e.name)}<small>${esc(german(e.date).slice(0, 6) + (e.text && norm(e.text) !== norm(e.name) ? ', ' + e.text : !e.fp ? ', von Hand' : ''))}</small></span><span>${amt(num(Math.abs(e.cents)))}</span></button></li>`).join('')}</ul>` : ''; };
    return `<div class="paper"><div class="sheet">${head('Geschäftlich')}
      <div class="month"><button type="button" class="step" data-act="month" data-arg="-1" aria-label="Monat zurück">${BACK}</button><button type="button" class="month-name" data-act="month" data-arg="0">${esc(monthName(ym))}</button><button type="button" class="step flip" data-act="month" data-arg="1" aria-label="Monat vor">${BACK}</button></div>
      ${G ? drawBizForm() : ''}
      ${part('Einnahmen', 1, '+' + num(t.in))}${t.in && t.out ? '<div class="tear"></div>' : ''}${part('Ausgaben', -1, '−' + num(t.out))}
      ${t.n ? `<div class="total"><span>Unterm Strich</span><strong class="${signed(t.net).length > 8 ? 'long' : ''}${t.net < 0 ? ' minus' : ''}">${amt(signed(t.net))}</strong></div>${Biz.tax(t.net) ? `<p class="line soft"><span>Steuerrücklage, ${DB.biz.tax} %</span><span>${amt(num(Biz.tax(t.net)))}</span></p>` : ''}` : `<p class="empty">${DB.biz.entries.length ? 'In diesem Monat ist nichts erfasst.' : 'Noch nichts erfasst. Lies deine Bankdatei ein, dann schlägt die App passende Buchungen vor. Oder trag sie von Hand ein.'}</p>`}
      ${G ? '' : `<div class="stack"><button type="button" class="${DB.biz.entries.length ? 'primary' : 'outline'}" data-act="bizNew">Buchung eintragen</button><button type="button" class="${DB.biz.entries.length ? 'outline' : 'primary'}" data-act="go" data-arg="import">Bankdatei einlesen</button></div>
      <button type="button" class="text" data-act="go" data-arg="namen">Namen und Stichworte${DB.biz.words.length ? ' (' + DB.biz.words.length + ')' : ''}</button><button type="button" class="text" data-act="go" data-arg="hilfe|geschaeftlich">Hilfe dazu</button>`}</div></div>`;
  };
  const drawWords = () => `<div class="paper"><div class="sheet">${head('Namen und Stichworte')}<p class="hint">Kommt eines davon in einer Buchung vor, ordnet die App sie beim Einlesen als geschäftlich zu. Ein Name, eine Firma oder ein Wort aus dem Betreff genügt.</p>
      ${wordNote ? '<div class="notice" role="status"><p>Gemerkt. Lies deine Bankdatei noch einmal ein, um frühere Monate zu korrigieren.</p><button type="button" class="text" data-act="go" data-arg="import">Bankdatei einlesen</button></div>' : ''}
      ${W && !W.id ? wordEditor() : '<button type="button" class="primary" data-act="wordNew">Hinzufügen</button>'}
      ${DB.biz.words.length ? `<ul class="people">${DB.biz.words.map((w) => W && W.id === w.id ? `<li>${wordEditor()}</li>` : `<li><button type="button" class="row" data-act="wordEdit" data-arg="${w.id}"><span class="name"><strong>${esc(w.text)}</strong><small>${Biz.SIDES[w.side]}</small></span><span class="soft">ändern</span></button></li>`).join('')}</ul>` : ''}</div></div>`;

  /* ---------- Einstellungen ---------- */
  const BIZ = () => `<div class="tear"></div><h3>Geschäftlich</h3><label class="check"><input type="checkbox" id="biz-on" data-set="biz"${DB.biz.on ? ' checked' : ''}><span>Nebenprojekte getrennt führen</span></label>
      <p class="hint">${DB.biz.on ? 'Schaltest du den Bereich aus, zählt alles wieder zusammen. Deine Buchungen und Stichworte bleiben gespeichert.' : 'Hält Honorare und Ausgaben deiner Nebenprojekte getrennt von deinem privaten Geld.'}</p>
      ${DB.biz.on ? `${field('Steuerrücklage', `<select data-set="tax" id="tax">${opt([[0, 'nicht anzeigen'], ...[10, 15, 20, 25, 30, 35, 40, 45, 50].map((n) => [n, n + ' % vom Überschuss'])], DB.biz.tax)}</select>`, 'Eine Merkhilfe, keine Steuerberechnung.')}
      <div class="stack"><button type="button" class="outline" data-act="go" data-arg="namen">Namen und Stichworte</button>${DB.biz.entries.length ? '<button type="button" class="outline" data-act="excelBiz">Buchungen als Excel</button>' : ''}</div>
      ${DB.biz.entries.length ? '<button type="button" class="text danger" data-act="bizWipe">Alle geschäftlichen Buchungen löschen</button>' : ''}` : ''}`;
  const LOOK = () => `<div class="tear"></div><h3>Darstellung</h3>${field('Hell oder dunkel', `<select data-set="look" id="look">${opt([['', 'wie auf dem Gerät eingestellt'], ['hell', 'immer hell'], ['dunkel', 'immer dunkel']], Look.get())}</select>`)}`;
  const drawMore = () => {
    const rules = Object.entries(DB.rules).filter(([, r]) => r.type === 'save' || r.type === 'none' || r.type === 'share');
    const block = (title, body) => `<div class="tear"></div><h3>${title}</h3>${body}`;
    return `<div class="paper"><div class="sheet">${head('Einstellungen und Daten')}
      <button type="button" class="outline" data-act="go" data-arg="hilfe">Hilfe und Ideen</button>
      ${demo ? '<p>Du siehst gerade die Demo. Dropbox, Passwort und Passkey stehen bereit, sobald du deinen eigenen Kassensturz anlegst.</p><button type="button" class="primary" data-act="leaveDemo">Eigene Daten eingeben</button>' + LOOK() : `<button type="button" class="outline" data-act="logout">Abmelden</button><p class="hint">Prüft vorher, ob alles gespeichert ist${Cloud.on() ? ', auch in Dropbox' : ''}.</p>
      ${LOOK()}
      ${block('Dropbox', `<p id="cloud-text" class="hint">${esc(Cloud.status())}</p><p id="cloud-last" class="last">${esc(Cloud.last())}</p>${!Cloud.ready() ? '' : !Cloud.on() || Cloud.needLogin() ? `<button type="button" class="primary" data-act="cloudConnect">${Cloud.needLogin() ? 'Neu anmelden' : 'Mit Dropbox verbinden'}</button>` : '<button type="button" class="outline" data-act="cloudSync">Jetzt abgleichen</button>'}${Cloud.on() ? '<button type="button" class="text" data-act="cloudOff">Verbindung trennen</button>' : ''}`)}
      ${block('Sicherheit', `${field('Automatisch sperren', `<select data-set="lock">${opt([[1, 'nach 1 Minute'], [5, 'nach 5 Minuten'], [15, 'nach 15 Minuten'], [60, 'nach 1 Stunde'], [0, 'nie, nur beim Schließen']], DB.lock)}</select>`)}<div id="bio">${Vault.hasPasskey() ? '<p class="hint">Gesicht oder Finger ist auf diesem Gerät eingerichtet.</p><button type="button" class="text" data-act="bioOff">Auf diesem Gerät entfernen</button>' : '<button type="button" class="outline" data-act="bioAdd">Gesicht oder Finger einrichten</button>'}</div>
        <details class="card"><summary><span>Passwort ändern</span></summary><div class="card-body"><form data-form="password">${pw('pw0', 'Bisheriges Passwort', 'current-password')}${pw('pw1', 'Neues Passwort', 'new-password')}${pw('pw2', 'Noch einmal', 'new-password')}<p id="gate-note" class="error" role="alert" hidden></p><button class="primary">Passwort ändern</button></form></div></details>
        <button type="button" class="text" data-act="codeNew">Neuen Ersatzschlüssel erzeugen</button>`)}
      ${block('Sicherung', '<p class="hint">Eine verschlüsselte Datei. Zum Öffnen brauchst du dein Passwort.</p><div class="pair"><button type="button" class="outline" data-act="vaultSave">Speichern</button><button type="button" class="outline" data-act="pick" data-arg="vault">Öffnen</button></div>')}`}
      ${BIZ()}
      ${block('Gemeinsame Kosten', '<button type="button" class="outline" data-act="go" data-arg="personen">Personen verwalten</button>')}
      ${block('Kategorien', '<button type="button" class="outline" data-act="go" data-arg="kategorien">Kategorien verwalten</button>')}
      ${block('Erinnerung per Mail', `<p class="hint">${Remind.on() && !demo ? 'Aktiv für ' + esc(DB.mail.to) + '.' + (Remind.error() ? ' <span class="error">Zuletzt nicht übertragen: ' + esc(Remind.error()) + '</span>' : '') : 'Schickt dir vor Kündigungsfristen eine Mail, auch wenn die App zu ist.'}</p><button type="button" class="outline" data-act="mailOpen">${Remind.on() && !demo ? 'Ansehen und ändern' : 'Einrichten'}</button>`)}
      ${block('Abostapel', '<p class="hint">Liest das Backup oder die Excel-Datei von Abostapel. Zurück gehen nur Abos, nie Einkünfte oder Ansparungen. Diese Datei ist nicht verschlüsselt.</p><div class="pair"><button type="button" class="outline" data-act="pick" data-arg="data">Abos holen</button><button type="button" class="outline" data-act="toAbo">Abos geben</button></div>')}
      ${block('Excel', '<p class="hint">Unverschlüsselt, gut zum Weiterrechnen am Rechner.</p><div class="pair"><button type="button" class="outline" data-act="excelItems">Posten</button><button type="button" class="outline" data-act="excelMonths">Rückblick</button></div><button type="button" class="text" data-act="pick" data-arg="data">Posten aus Excel laden</button>')}
      ${Object.keys(DB.out.names).length ? block('Zählt nicht mit', `<p class="hint">Diese Namen lässt die App beim nächsten Einlesen aus.</p>${Object.entries(DB.out.names).map(([k, n]) => `<p class="line"><span>${esc(n)}<br><small>${k[0] === '+' ? 'was von dort kommt' : 'was dorthin geht'}</small></span><button type="button" class="text" data-act="outForget" data-arg="${esc(k)}">Vergessen</button></p>`).join('')}`) : ''}
      ${rules.length ? block('Gelernt', `<p class="hint">So behandelt die App Überweisungen beim nächsten Einlesen.</p>${rules.map(([k, r]) => `<p class="line"><span>${esc(r.name)}<br><small>${r.type === 'save' ? 'Ansparung' : r.type === 'share' ? 'Anteil von anderen' : 'zählt ganz normal'}</small></span><button type="button" class="text" data-act="forget" data-arg="${esc(k)}">Vergessen</button></p>`).join('')}`) : ''}
      ${DB.ignored.length ? `<button type="button" class="text" data-act="unignore">Abgelehnte Vorschläge wieder zeigen (${DB.ignored.length})</button>` : ''}
      ${demo ? '' : block('Alles löschen', '<button type="button" class="text danger" data-act="wipe">Kassensturz auf diesem Gerät löschen</button>')}
      <a class="text" href="about.html">Was Kassensturz kann</a><p class="hint">Version ${esc(CONFIG.version)}</p>
    </div></div>`;
  };

  const drawPeople = () => `<div class="paper"><div class="sheet">${head('Gemeinsame Kosten')}<p class="hint">Für alle, mit denen du dir Miete, Strom oder Abos teilst. Du hakst an, was wer mitträgt, und bekommst pro Person eine einzige Summe.</p>
      ${DB.people.length ? `<ul class="people">${DB.people.map((p) => { const n = People.net(p), k = People.lines(p).length, to = People.elsewhere(p); return `<li><button type="button" class="row" data-act="go" data-arg="person|${esc(p.id)}"><span class="name"><strong>${esc(p.name)}</strong><small>${k ? (k === 1 ? '1 Posten' : k + ' Posten') + (n < 0 ? ', du überweist' : n ? '' : ', gleicht sich aus') : to.length ? 'zahlt an ' + esc(to.join(', ')) + ', nicht an dich' : 'noch nichts zugeordnet'}</small></span><span>${n ? amt(num(Math.abs(n))) : ''}</span></button></li>`; }).join('')}</ul>` : ''}
      <form data-form="person" class="cat-new"><input id="new-person" maxlength="40" placeholder="Name, z. B. Alex" aria-label="Neue Person"><button class="outline">Hinzufügen</button></form></div></div>`;
  const drawPerson = () => {
    const p = People.get(arg);
    if (!p) return drawPeople();
    const lines = People.lines(p, p.exact ? ym : undefined), sum = lines.reduce((t, l) => t + l.cents, 0), changed = !p.exact && p.agreed && p.agreed.cents !== sum, list = People.shareable().sort((a, b) => b.cents * perMonth(b) - a.cents * perMonth(a)), seldom = list.some((x) => !isMonthly(x) && x.shares.some((s) => s.id === p.id));
    return `<div class="paper"><div class="sheet">${head(p.name)}
      ${p.exact ? `<div class="month"><button type="button" class="step" data-act="month" data-arg="-1" aria-label="Monat zurück">${BACK}</button><span class="month-name">${esc(monthName(ym))}</span><button type="button" class="step flip" data-act="month" data-arg="1" aria-label="Monat vor">${BACK}</button></div>` : ''}
      ${lines.length ? `${lines.map((l) => `<p class="line"><span>${esc(l.x.name)}${l.x.payer === p.id ? ` <small>zahlt ${esc(p.name)}</small>` : ''}</span><span>${amt(num(l.cents))}</span></p>`).join('')}
      <div class="total"><span>${sum < 0 ? 'Du an ' + esc(p.name) : sum ? esc(p.name) + ' an dich' : 'Gleicht sich aus'}</span><strong>${amt(num(Math.abs(sum)))}</strong></div>
      <p class="hint">${!sum ? 'Ihr bezahlt füreinander gleich viel, niemand muss etwas überweisen.' : p.exact ? 'In diesem Monat.' : 'Jeden Monat gleich, passend für einen Dauerauftrag.'}</p>
      ${changed ? `<p class="strong">Bisher abgemacht: ${amt(num(Math.abs(p.agreed.cents)))}, seit ${german(p.agreed.date)}</p>` : p.agreed && !p.exact ? `<p class="hint">So abgemacht am ${german(p.agreed.date)}. Ändert sich ein Posten, bekommst du einen Hinweis.</p>` : ''}
      <div class="stack">${!p.exact && (changed || !p.agreed) ? '<button type="button" class="primary" data-act="personAgree">Betrag ist abgemacht</button>' : ''}<button type="button" class="outline" data-act="personSend">Aufstellung schicken</button></div>` : People.elsewhere(p).length ? `<p>Zwischen euch ist nichts offen. ${esc(p.name)} zahlt an ${esc(People.elsewhere(p).join(', '))}.</p>` : '<p>Hak unten an, welche Kosten ihr euch teilt.</p>'}
      <div class="tear"></div><h3>${esc(p.name)} beteiligt sich an</h3>
      ${list.map((x) => { const on = x.shares.some((s) => s.id === p.id), s = splitOf(x); return `<div class="assign"><label class="check"><input type="checkbox" data-assign="${x.id}"${on ? ' checked' : ''}><span>${esc(x.name)}<small>${on && x.payer !== 'me' && x.payer !== p.id ? 'zahlt an ' + esc(People.nameOf(x.payer)) + ', betrifft dich nicht' : on && x.payer === p.id ? 'bezahlt die Rechnung, dein Teil ' + amt(num(s.me)) : on ? amt(num(s.by[p.id])) + ' von ' + amt(num(x.cents)) : amt(num(x.cents))}${isMonthly(x) || (on && x.payer !== 'me') ? '' : ' ' + esc(rhythmText(x))}</small></span></label>${on ? `<button type="button" class="text" data-act="edit" data-arg="${x.id}" aria-label="Aufteilung von ${esc(x.name)} ändern">ändern</button>` : ''}</div>`; }).join('') || '<p class="hint">Trag zuerst Fixkosten oder Abos ein.</p>'}
      ${seldom || p.exact ? `<div class="tear"></div><label class="check"><input type="checkbox" id="p-exact"${p.exact ? ' checked' : ''}><span>Seltene Kosten erst im Monat der Abbuchung</span></label><p class="hint">Sonst werden Jahreskosten auf alle Monate verteilt, damit die Summe gleich bleibt.</p>` : ''}
      <div class="tear"></div>${field('Name', `<input id="p-name" maxlength="40" value="${esc(p.name)}">`)}<button type="button" class="text danger" data-act="personDrop">Person entfernen</button></div></div>`;
  };
  const drawCats = () => `<div class="paper"><div class="sheet">${head('Kategorien')}<p class="hint">Zum Umbenennen einfach in den Namen tippen. Deine Posten ziehen mit.</p>${Object.entries(TYPES).map(([t, d]) => `<h3 class="band ${t} cat-head">${d.name}</h3>${DB.cats[t].map((c, i) => { const n = DB.items.filter((x) => x.type === t && x.cat === c).length; return `<div class="cat"><input data-cat="${t}|${i}" id="cat-${t}-${i}" value="${esc(c)}" maxlength="40" aria-label="Kategorie umbenennen"><small>${n ? n + ' ×' : ''}</small><button type="button" class="icon ink" data-act="catDrop" data-arg="${t}|${i}" aria-label="${esc(c)} löschen">✕</button></div>`; }).join('') || '<p class="hint">Keine Kategorien.</p>'}<form data-form="cat" data-type="${t}" class="cat-new"><input id="new-${t}" maxlength="40" placeholder="Neue Kategorie" aria-label="Neue Kategorie für ${d.name}"><button class="outline">Hinzufügen</button></form>`).join('')}</div></div>`;
  const drawMail = () => {
    if (demo || !DB.mail) return `<div class="paper"><div class="sheet">${head('Erinnerung per Mail')}<p>In der Demo werden keine Mails verschickt. Das steht bereit, sobald du deinen eigenen Kassensturz anlegst.</p></div></div>`;
    const n = Remind.list().length, m = DB.mail;
    return `<div class="paper"><div class="sheet">${head('Erinnerung per Mail')}
      <p>Ein kleines Skript in deinem eigenen Google-Konto schickt dir morgens eine Mail, wenn eine Kündigungsfrist näher rückt.</p>
      <p class="hint">Es bekommt nur Name, Preis und Frist der Posten, bei denen du „Auch per Mail erinnern“ anhakst. Diese Angaben liegen dann unverschlüsselt in deinem Google-Konto und in der Mail.</p>
      ${Remind.on() ? `<p class="strong">Aktiv, ${n === 1 ? '1 Mail' : n + ' Mails'} geplant.</p>` : ''}
      <details class="card"${Remind.on() ? '' : ' open'}><summary><span>Einmal einrichten</span><span class="info">am besten am Rechner</span></summary><div class="card-body"><ol class="steps">
        <li><button type="button" class="outline" data-act="mailScript">Skript kopieren</button><textarea id="script" readonly rows="5" aria-label="Skript" hidden>${esc(Remind.script(m.key))}</textarea></li>
        <li><a href="https://script.new" target="_blank" rel="noopener">Neues Google-Skript öffnen</a>, den vorhandenen Text ersetzen und speichern.</li>
        <li>Oben „einrichten“ auswählen, auf „Ausführen“ tippen und den Zugriff erlauben. Bei der Warnung auf „Erweitert“ und dann „öffnen“: Es ist dein eigenes Skript.</li>
        <li>„Bereitstellen“ → „Neue Bereitstellung“ → Typ „Web-App“. Ausführen als „Ich“, Zugriff „Jeder“.</li>
        <li>Die Web-App-URL kopieren und unten einfügen. Gib sie nicht weiter.</li></ol></div></details>
      <form data-form="mail" novalidate>${field('Deine Mailadresse', `<input id="mail-to" type="email" autocomplete="email" maxlength="120" value="${esc(m.to)}">`)}${field('Web-App-URL', `<input id="mail-url" type="url" autocomplete="off" maxlength="300" placeholder="https://script.google.com/…/exec" value="${esc(m.url)}">`)}<p id="gate-note" class="error" role="alert" hidden></p><div class="stack"><button class="primary">Speichern und Testmail senden</button></div></form>
      ${Remind.on() ? '<button type="button" class="text danger" data-act="mailOff">Mail-Erinnerung ausschalten</button>' : ''}</div></div>`;
  };

  /* ---------- Zeichnen und Wechseln ---------- */
  const showTopic = (id) => { const el = id && document.querySelector(`[data-help="${id}"]`); if (el) el.scrollIntoView({ block: 'start' }); };
  const drawPanel = () => {
    const el = $('right'), focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : '', show = view === 'bon' ? (wide() ? 'jahr' : '') : view;
    el.innerHTML = show === 'posten' && F ? drawForm() : show === 'import' ? drawImport() : show === 'monat' ? drawMonth() : show === 'mehr' ? drawMore() : show === 'hilfe' ? `<div class="paper"><div class="sheet">${head('Hilfe und Ideen')}${Help.view()}</div></div>` : show === 'geschaeft' ? drawBiz() : show === 'namen' ? drawWords() : show === 'personen' ? drawPeople() : show === 'person' ? drawPerson() : show === 'kategorien' ? drawCats() : show === 'mail' ? drawMail() : show === 'jahr' ? drawYear() : '';
    el.querySelectorAll('[data-half]').forEach((x) => { x.indeterminate = true; });
    if (focus && $(focus)) $(focus).focus({ preventScroll: true });
  };
  const draw = (top = false) => {
    $('gate').hidden = true;
    $('gate').innerHTML = '';
    $('app').hidden = false;
    $('app').dataset.view = view;
    $('demo-bar').hidden = !demo;
    $('logout').hidden = demo;
    [['nav-bon', view === 'bon'], ['nav-jahr', view === 'jahr' || view === 'monat']].forEach(([id, on]) => { if (on) $(id).setAttribute('aria-current', 'page'); else $(id).removeAttribute('aria-current'); });
    drawBon();
    drawPanel();
    if (top) { window.scrollTo(0, 0); $('right').scrollTop = 0; }
  };
  const go = (v, a = '') => {
    G = W = null; wordNote = false;
    // Zurück führt dorthin, wo man herkam
    if (v === 'geschaeft' && !['geschaeft', 'namen', 'import'].includes(view)) PARENT.geschaeft = view === 'jahr' || view === 'monat' ? 'jahr' : undefined;
    if (v === 'hilfe') { PARENT.hilfe = ['geschaeft', 'namen', 'import', 'mehr'].includes(view) ? view : undefined; Help.start(a, () => { if (view === 'hilfe') { drawPanel(); showTopic(a); } }); setTimeout(() => showTopic(a)); }
    if (v === 'namen' && view !== 'hilfe') PARENT.namen = view === 'mehr' ? 'mehr' : 'geschaeft';
    if (v !== 'import' && v !== 'posten') { F = null; I = null; } if (v !== 'posten') F = null; view = v; arg = a; history.pushState({ view: v }, ''); draw(true); };
  const leave = () => { F = I = G = W = null; view = 'bon'; arg = ''; draw(true); };
  const guard = (next) => {
    if (F && stateOf(F) !== before) return ask('Änderungen verwerfen?', 'Deine Eingaben sind noch nicht gespeichert.', [{ label: 'Verwerfen', run: () => { F = null; next(); } }], 'Weiter bearbeiten');
    if (G && JSON.stringify(G) !== gWas) return ask('Buchung verwerfen?', 'Deine Eingaben sind noch nicht gespeichert.', [{ label: 'Verwerfen', run: () => { G = null; next(); } }], 'Weiter bearbeiten');
    if (I && I.ok) return ask('Einlesen abbrechen?', 'Noch ist nichts übernommen.', [{ label: 'Abbrechen und verwerfen', run: () => { I = null; next(); } }], 'Weiter prüfen');
    next();
  };
  window.addEventListener('popstate', () => { if (!$('app').hidden && view !== 'bon') { if (busy()) { history.pushState({ view }, ''); guard(PARENT[view] ? () => go(PARENT[view]) : leave); } else if (PARENT[view]) { view = PARENT[view]; draw(true); history.pushState({ view }, ''); } else leave(); } });

  /* ---------- Knöpfe ---------- */
  const item = (id) => DB.items.find((x) => x.id === id);
  const showCode = (code) => { pendingCode = code; drawGate(); };
  const bioText = (e) => e.message === 'noprf' ? 'Dieses Gerät oder dieser Browser kann das noch nicht. Es geht ab iOS 18.4, ab macOS 15 und mit aktuellem Chrome auf Android.' : e.name === 'NotAllowedError' ? 'Abgebrochen oder abgelaufen. Versuche es noch einmal.' : e.name === 'InvalidStateError' ? 'Auf diesem Gerät gibt es schon einen Passkey für Kassensturz. Lösche ihn in den Passwort-Einstellungen und versuche es noch einmal.' : 'Das hat nicht geklappt. Öffne ihn mit deinem Passwort.';
  let picking = '';
  const actions = {
    home: () => guard(() => { ym = thisMonth(); leave(); }),
    go: (a) => guard(() => go(...a.split('|'))),
    back: () => guard(() => PARENT[view] ? go(PARENT[view]) : leave()),
    add: (a) => guard(() => { openForm(blank(a || (DB.items.some((x) => x.type === 'in') ? 'fix' : 'in'))); if (matchMedia('(pointer: fine)').matches) $('f-name').focus(); }),
    edit: (a) => guard(() => { const x = item(a); if (!x) return; const n = watch().find((w) => w.id === a); openForm({ ...toForm(x), open: n && ['end', 'use', 'trial'].includes(n.kind) ? 'contract' : '' }); before = stateOf(F); drawPanel(); }),
    discreet: () => setDiscreet(store.get('kassensturz-diskret') !== '1'),
    month: (a) => { ym = a === '0' ? thisMonth() : shiftMonth(ym, Number(a)); drawBon(); if (view === 'person' || view === 'geschaeft') drawPanel(); },
    notes: () => { allNotes = !allNotes; drawBon(); },
    whatif: () => { whatIf = !whatIf; off.clear(); drawBon(); },
    toggle: (a) => { if (off.has(a)) off.delete(a); else off.add(a); drawBon(); },
    used: async (a) => { item(a).checked = today(); if (await commit()) { drawBon(); toast('Alles klar, ich frage in einem halben Jahr wieder.'); } },
    seen: async (a) => { item(a).seen = today(); if (await commit()) drawBon(); },
    gcal: () => { const x = cleanItem(fromForm(F)), link = x && Remind.googleLink(x); if (link) window.open(link, '_blank', 'noopener'); },
    ics: () => { const x = cleanItem(fromForm(F)); if (x && Remind.event(x)) Exchange.offer(Remind.icsFile(x), 'kuendigen.ics'); },
    catDrop: (a) => {
      const [type, i] = a.split('|'), name = DB.cats[type][Number(i)], used = DB.items.filter((x) => x.type === type && x.cat === name).length;
      const run = async () => { DB.cats[type] = DB.cats[type].filter((c) => c !== name); DB.items.forEach((x) => { if (x.type === type && x.cat === name) x.cat = ''; }); if (await commit()) drawPanel(); };
      if (used) ask(name + ' löschen?', (used === 1 ? '1 Posten hat' : used + ' Posten haben') + ' dann keine Kategorie mehr. Die Posten selbst bleiben.', [{ label: 'Löschen', run }]); else run();
    },
    mailOpen: () => guard(async () => { if (!demo && !DB.mail) { DB.mail = { key: Remind.newKey(), to: '', url: '' }; if (!await commit()) return; } go('mail'); }),
    mailScript: async () => { try { await navigator.clipboard.writeText(Remind.script(DB.mail.key)); toast('Skript kopiert.'); } catch { $('script').hidden = false; $('script').focus(); $('script').select(); toast('Markiert. Kopiere es bitte von Hand.'); } },
    mailOff: () => ask('Mail-Erinnerung ausschalten?', 'Geplante Mails werden gelöscht. Das Skript in deinem Google-Konto kannst du danach dort entfernen.', [{ label: 'Ausschalten', run: async () => { try { await Remind.stop(DB.mail); } catch (e) { return toast('Noch nicht ausgeschaltet. ' + e.message); } DB.mail = { ...DB.mail, to: '', url: '' }; if (await commit()) { drawPanel(); toast('Mail-Erinnerung ist aus.'); } } }]),
    toBiz: () => { const f = F; F = null; go('geschaeft'); openBiz({ side: 'in', name: f.name, amount: f.amount }); },
    type: (a) => { F.type = a; if (!DB.cats[a].includes(F.cat)) F.cat = ''; drawPanel(); },
    members: (a) => { F.extra = Math.min(MAX_MEMBERS - 1 - F.shares.length, Math.max(0, F.extra + Number(a))); if (!F.open.includes('share')) F.open += ' share'; drawPanel(); },
    sharePerson: (a) => {
      if (F.shares.some((x) => x.id === a)) { F.shares = F.shares.filter((x) => x.id !== a); if (F.payer === a) F.payer = 'me'; }
      else if (F.shares.length + F.extra < MAX_MEMBERS - 1 || F.extra) { if (F.extra) F.extra--; F.shares = [...F.shares, { id: a, text: '' }]; }
      if (!F.open.includes('share')) F.open += ' share';
      drawPanel();
    },
    // Die Person wird gleich angelegt und gespeichert, der Posten erst mit „Speichern“
    shareNew: async () => { const p = People.add(F.newPerson || ''); if (!p) return $('f-newPerson').focus(); F.newPerson = ''; if (!F.shares.some((x) => x.id === p.id)) actions.sharePerson(p.id); await commit(); drawPanel(); },
    personToggle: async (a) => { const x = item(a); if (!People.toggle(x, arg)) return toast('Mehr als ' + MAX_MEMBERS + ' Personen gehen nicht.'); if (await commit()) { drawBon(); drawPanel(); } },
    personAgree: async (a) => { const p = People.get(a || arg); p.agreed = { cents: People.net(p), date: today() }; if (await commit()) { drawBon(); drawPanel(); toast('Gemerkt. Ändert sich die Summe, sage ich Bescheid.'); } },
    personSend: async () => { const text = People.letter(People.get(arg), People.get(arg).exact ? ym : undefined); if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(text); toast('Aufstellung kopiert.'); } catch { toast('Kopieren geht hier nicht.'); } },
    personDrop: () => { const p = People.get(arg), n = DB.items.filter((x) => x.shares.some((q) => q.id === p.id)).length; ask(p.name + ' entfernen?', n ? (n === 1 ? '1 Posten wird' : n + ' Posten werden') + ' dann ohne ' + p.name + ' aufgeteilt. Dein Anteil steigt entsprechend.' : 'Es ist kein Posten zugeordnet.', [{ label: 'Entfernen', run: async () => { People.remove(p.id); if (await commit()) go('personen'); } }]); },
    remove: () => { const id = F.id, name = F.name; ask(name + ' löschen?', 'Der Posten verschwindet vom Bon.', [{ label: 'Löschen', run: async () => { DB.items = DB.items.filter((x) => x.id !== id); if (await commit()) leave(); } }]); },
    year: (a) => { const all = years(); year = all[Math.min(all.length - 1, Math.max(0, all.indexOf(year) + Number(a)))]; drawPanel(); },
    monthOpen: (a) => guard(() => go('monat', a)),
    monthDrop: () => ask(monthName(arg) + ' löschen?', 'Die Summen dieses Monats verschwinden aus dem Rückblick.', [{ label: 'Löschen', run: async () => { delete DB.months[arg]; if (await commit()) go('jahr'); } }]),
    pick: (a) => { picking = a; $('file').accept = { bank: '.csv,.txt,.xlsx,text/csv', vault: '.json,application/json', data: '.json,.xlsx,application/json' }[a]; $('file').value = ''; $('file').click(); },
    sample: () => readBank(Demo.file()),
    saveSample: () => Exchange.offer(Demo.file(), 'muster-umsaetze.csv'),
    pickYes: (a) => { const s = I.found.find((x) => x.id === a); s.pick = s.pick === 'yes' ? '' : 'yes'; s.touched = true; drawPanel(); },
    pickNo: (a) => { const s = I.found.find((x) => x.id === a); s.pick = s.pick === 'no' ? '' : 'no'; s.touched = true; drawPanel(); },
    importDone, importStop: () => { I = null; drawPanel(); },
    logout: askLogout, demo: () => { DB = Demo.db(); demo = true; gate = ''; note = ''; view = 'bon'; ym = thisMonth(); year = ''; draw(true); },
    leaveDemo: () => { demo = false; DB = cleanDb(null); F = I = null; whatIf = false; off.clear(); view = 'bon'; gate = Vault.exists() ? '' : 'new'; drawGate(); },
    gate: (a) => { gate = a; note = ''; drawGate(); },
    copyCode: async () => { try { await navigator.clipboard.writeText(pendingCode); toast('Kopiert.'); } catch { toast('Kopieren geht hier nicht. Schreib den Code bitte ab.'); } },
    codeDone: () => { pendingCode = ''; if (asking) return drawGate(); draw(true); touch(); Cloud.sync(); },
    bizYes: async () => { const first = asking; asking = false; DB.biz.on = DB.biz.asked = true; if (await commit()) { touch(); Cloud.sync(); if (first) draw(true); else go('geschaeft'); } },
    bizNo: async () => { const first = asking; asking = false; DB.biz.asked = true; await commit(); touch(); Cloud.sync(); if (first) draw(true); else drawBon(); },
    codeNew: () => ask('Neuen Ersatzschlüssel?', 'Der bisherige gilt dann nicht mehr.', [{ label: 'Erzeugen', run: async () => { const c = await Vault.newCode(DB); Cloud.changed(); showCode(c); } }]),
    bioOpen: async () => { try { enter(await Vault.openWithPasskey()); } catch (e) { say(bioText(e)); } },
    bioAdd: async () => {
      if (!await Vault.canPasskey()) return toast('Dieses Gerät bietet hier keine Entsperrung per Gesicht oder Finger an.');
      try { if (await Vault.addPasskey()) { toast('Eingerichtet. Beim nächsten Mal reicht Gesicht oder Finger.'); drawPanel(); } else { document.querySelector('[data-act="bioAdd"]').textContent = 'Fast fertig: noch einmal bestätigen'; } } catch (e) { toast(bioText(e)); }
    },
    bioOff: () => { Vault.dropPasskey(); drawPanel(); },
    cloudConnect: () => Cloud.connect(), cloudSync: () => Cloud.sync(),
    cloudOff: () => ask('Dropbox trennen?', 'Deine Daten bleiben auf diesem Gerät und die Datei in Dropbox bleibt bestehen. Neue Änderungen werden nicht mehr gesichert.', [{ label: 'Trennen', run: () => { Cloud.disconnect(); drawPanel(); } }]),
    vaultSave: async () => { await Vault.save(DB); Exchange.offer(new Blob([Vault.text()], { type: 'application/json' }), 'kassensturz-' + today() + '.json'); },
    toAbo: () => Exchange.offer(new Blob([JSON.stringify(Exchange.toAbostapel(), null, 2)], { type: 'application/json' }), 'abostapel-aus-kassensturz.json'),
    excelItems: () => Exchange.offer(Exchange.itemsExcel(), 'kassensturz-' + today() + '.xlsx'),
    excelBiz: () => Exchange.offer(Exchange.bizExcel(), 'kassensturz-geschaeftlich.xlsx'),
    tab: (a) => { tab = a; drawPanel(); },
    mode: (a) => { I.mode = a; recount(); pickDefault(); drawPanel(); },
    bizMonth: (a) => guard(() => { ym = a; go('geschaeft'); }),
    bizNew: () => openBiz({}),
    bizEdit: (a) => guard(() => { const e = DB.biz.entries.find((x) => x.id === a); if (e) openBiz(e); }),
    bizSide: (a) => { G.side = a; drawPanel(); },
    bizClose: () => { G = null; drawPanel(); },
    bizDrop: () => { const id = G.id, bank = G.bank, run = async () => { Biz.drop(new Set([id])); G = null; if (await commit()) { drawBon(); drawPanel(); toast(bank ? 'Zählt jetzt zu deinem privaten Geld.' : 'Gelöscht.'); } }; if (bank) run(); else ask('Buchung löschen?', G.name, [{ label: 'Löschen', run }]); },
    bizWipe: () => { const hand = DB.biz.entries.filter((e) => !e.fp).length; ask('Alle geschäftlichen Buchungen löschen?', 'Was aus Bankdateien stammt, zählt danach wieder zu deinem privaten Geld.' + (hand ? ' ' + (hand === 1 ? 'Eine von Hand eingetragene Buchung ist' : hand + ' von Hand eingetragene Buchungen sind') + ' dann weg.' : '') + ' Deine Stichworte bleiben.', [{ label: 'Löschen', run: async () => { Biz.drop(new Set(DB.biz.entries.map((e) => e.id))); if (await commit()) { drawBon(); drawPanel(); } } }]); },
    wordFor: (a) => { const row = I.rows.find((x) => x.fp === a); W = { id: '', fp: a, text: Biz.general(row.name) || row.name, side: row.cents > 0 ? 'in' : 'out' }; drawPanel(); $('w-text').scrollIntoView({ block: 'center' }); },
    wordNew: () => { W = { id: '', fp: '', text: '', side: 'both' }; drawPanel(); $('w-text').focus(); },
    wordEdit: (a) => { const w = DB.biz.words.find((x) => x.id === a); W = { ...w, fp: '' }; drawPanel(); $('w-text').focus(); },
    wordFill: (a) => { W.text = a; drawPanel(); },
    wordSide: (a) => { W.side = a; drawPanel(); },
    wordDigits: () => { W.text = Biz.general(W.text); drawPanel(); $('w-text').focus(); },
    wordStop: () => { W = null; drawPanel(); },
    wordSave: async () => {
      const bad = Biz.problem(W.text, W.id);
      if (bad) { $('w-preview').textContent = bad; $('w-preview').className = 'error'; return $('w-text').focus(); }
      const w = Biz.cleanWord({ id: W.id || newId(), text: W.text, side: W.side });
      DB.biz.words = W.id ? DB.biz.words.map((x) => x.id === w.id ? w : x) : [...DB.biz.words, w];
      W = null;
      if (!await commit()) return;
      wordNote = !I;
      if (I) recount();
      drawPanel(); toast('Gemerkt: ' + w.text + '.');
    },
    wordDrop: async () => { DB.biz.words = DB.biz.words.filter((x) => x.id !== W.id); W = null; if (await commit()) drawPanel(); },
    excelMonths: () => Exchange.offer(Exchange.monthsExcel(), 'kassensturz-rueckblick.xlsx'),
    outForget: async (a) => { delete DB.out.names[a]; if (await commit()) drawPanel(); },
    forget: async (a) => { delete DB.rules[a]; if (await commit()) drawPanel(); },
    unignore: async () => { DB.ignored = []; if (await commit()) drawPanel(); },
    wipe: () => ask('Alles auf diesem Gerät löschen?', Cloud.on() ? 'Die Datei in Dropbox bleibt bestehen, die Verbindung wird getrennt.' : 'Ohne Sicherung sind deine Daten danach weg. Das lässt sich nicht rückgängig machen.', [{ label: 'Endgültig löschen', run: () => { Cloud.disconnect(); Vault.wipe(); lock(); } }])
  };
  const setDiscreet = (on) => {
    store.set('kassensturz-diskret', on ? '1' : '0');
    document.body.classList.toggle('discreet', on);
    $('eye').setAttribute('aria-pressed', String(on));
    $('eye').innerHTML = EYE + (on ? '<path d="M3 21L21 3" stroke-width="3"></path>' : '') + '</svg>';
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) actions[b.dataset.act](b.dataset.arg || ''); });

  /* ---------- Eingaben ---------- */
  document.addEventListener('input', (e) => {
    const el = e.target, k = el.dataset.f;
    if (F && el.dataset.part) { F.shares.find((x) => x.id === el.dataset.part).text = el.value; $('form-error').hidden = true; $('calc').innerHTML = amt(hintText()); return; }
    if (G && el.dataset.g) { G[el.dataset.g] = el.value; $('form-error').hidden = true; return; }
    if (W && el.id === 'w-text') { W.text = el.value; $('w-preview').className = 'hint'; $('w-preview').innerHTML = wordPreview(); $('w-digits').hidden = !/\d/.test(W.text); return; }
    if (I && el.id === 'out-q') { I.oq = el.value; $('out-list').innerHTML = outOthers(); return; }
    if (I && el.id === 'biz-q') { I.q = el.value; $('biz-list').innerHTML = bizOthers(); return; }
    if (I && el.dataset.sname) { I.found.find((s) => s.id === el.dataset.sname).name = el.value; return; }
    if (!F || !k) return;
    const v = el.type === 'checkbox' ? el.checked : el.value;
    if (k === 'rhythm') { F.custom = v === 'x'; if (v === 'x') { if (isMonthly(F)) { F.every = 6; F.unit = 'w'; } } else { F.every = parseInt(v, 10); F.unit = v.slice(-1); } }
    else if (k === 'renew' || k === 'lead') F[k] = Number(v);
    else F[k] = v;
    $('form-error').hidden = true;
    if (el.dataset.re !== undefined) { el.closest('[data-card]') && !F.open.includes(el.closest('[data-card]').dataset.card) && (F.open += ' ' + el.closest('[data-card]').dataset.card); drawPanel(); return; }
    $('calc').innerHTML = amt(hintText());
    if ($('contract-text')) { $('contract-text').textContent = contractText(); $('remind').hidden = !contractText().startsWith('Kündigen bis'); }
    if ($('goal-text')) $('goal-text').innerHTML = amt(goalText(cleanItem(fromForm(F)) || {}));
  });
  document.addEventListener('change', async (e) => {
    const el = e.target, d = el.dataset;
    if (I && d.map) { if (el.value === '') delete I.src.map[d.map]; else I.src.map[d.map] = Number(el.value); I.columns = true; I.found = null; analyse();
      // Gleich merken, nicht erst beim Übernehmen. Sonst wäre die Arbeit nach einem Abbruch weg.
      if (I.ok) { DB.mappings[I.src.sign] = { ...I.src.map }; I.recalled = true; await commit(); }
      drawPanel(); }
    else if (I && d.save !== undefined) { const t = I.transfers.find((x) => x.key === d.save); t.on = el.checked; if (!t.on && !t.why) t.why = ''; const other = I.shares.find((x) => x.key === d.save); if (other && t.on) other.on = false; recount(); drawPanel(); }
    else if (I && d.share !== undefined) { const t = I.shares.find((x) => x.key === d.share); t.on = el.checked; const other = I.transfers.find((x) => x.key === d.share); if (other && t.on) other.on = false; recount(); drawPanel(); }
    else if (I && d.out) { d.out.split(' ').forEach((k) => { I.outOver.set(k, el.checked); if (el.checked) I.over.delete(k); }); recount(); drawPanel(); }
    else if (I && d.always !== undefined) { I.always.set(d.always, el.checked ? d.name : ''); }
    else if (I && d.biz) { const ids = d.biz.split(' '); ids.forEach((k) => I.over.set(k, el.checked)); if (W && ids.includes(W.fp)) W = null; recount(); drawPanel(); }
    else if (I && d.keep) { if (el.checked) I.keep.delete(d.keep); else I.keep.add(d.keep); }
    else if (I && d.month) { if (el.checked) I.pickMonths.add(d.month); else I.pickMonths.delete(d.month); drawPanel(); }
    else if (I && d.stype && el.value === 'out') { const s = I.found.find((x) => x.id === d.stype), rows = I.rows.filter((r) => r.key === s.key && (r.cents > 0) === (s.type === 'in')); rows.forEach((r) => I.outOver.set(r.fp, true)); recount(); drawPanel(); toast(rows.length === 1 ? 'Die Buchung zählt nicht mehr mit.' : rows.length + ' Buchungen zählen nicht mehr mit.'); }
    else if (I && d.stype && el.value === 'biz') { const s = I.found.find((x) => x.id === d.stype), rows = I.rows.filter((r) => r.key === s.key && (r.cents > 0) === (s.type === 'in')); rows.forEach((r) => I.over.set(r.fp, true)); recount(); drawPanel(); toast(rows.length === 1 ? 'Die Buchung zählt jetzt als geschäftlich.' : rows.length + ' Buchungen zählen jetzt als geschäftlich.'); }
    else if (I && d.stype) { const s = I.found.find((x) => x.id === d.stype); s.type = el.value; s.cat = ''; s.touched = true; s.pick = 'yes'; const t = I.transfers.find((x) => x.key === s.key); if (t && t.on !== (el.value === 'save')) { t.on = el.value === 'save'; const type = s.type; recount(); I.found.filter((x) => x.key === t.key).forEach((x) => { x.type = type; }); } drawPanel(); }
    else if (d.assign) { actions.personToggle(d.assign); }
    else if (el.id === 'p-exact') { People.get(arg).exact = el.checked; if (await commit()) { drawBon(); drawPanel(); } }
    else if (el.id === 'p-name') {
      const p = People.get(arg), name = catName(el.value);
      if (!name || DB.people.some((q) => q !== p && norm(q.name) === norm(name))) { el.value = p.name; return toast(name ? 'Diesen Namen gibt es schon.' : 'Gib einen Namen ein.'); }
      p.name = name;
      if (await commit()) { drawBon(); drawPanel(); }
    }
    else if (d.cat) {
      const [type, i] = d.cat.split('|'), old = DB.cats[type][Number(i)], name = catName(el.value);
      if (!name || DB.cats[type].some((c) => c !== old && norm(c) === norm(name))) { el.value = old; return toast(name ? 'Diese Kategorie gibt es schon.' : 'Eine Kategorie braucht einen Namen. Zum Entfernen tippe auf ✕.'); }
      if (name === old) return;
      DB.cats[type][Number(i)] = name;
      DB.items.forEach((x) => { if (x.type === type && x.cat === old) x.cat = name; });
      // Merken, wie die Vorgabe jetzt heißt, damit Vorschläge aus der Bankdatei weiter passen
      Object.keys(DB.catAlias).forEach((k) => { if (k.startsWith(type + '|') && DB.catAlias[k] === old) DB.catAlias[k] = name; });
      if (CATS[type].includes(old)) DB.catAlias[type + '|' + old] = name;
      if (await commit()) toast('Umbenannt in ' + name + '.');
    }
    else if (d.set === 'biz') { DB.biz.on = el.checked; DB.biz.asked = true; if (await commit()) { drawBon(); drawPanel(); } }
    else if (d.set === 'tax') { DB.biz.tax = Number(el.value); if (await commit()) drawBon(); }
    else if (d.set === 'look') { Look.set(el.value); }
    else if (d.set === 'lock') { DB.lock = Number(el.value); await commit(); touch(); }
    else if (el.id === 'file' && el.files[0]) takeFile(el.files[0]);
  });
  document.addEventListener('toggle', (e) => {
    const c = e.target.dataset && e.target.dataset.card;
    if (!c) return;
    if (F) F.open = e.target.open ? F.open + ' ' + c : F.open.replaceAll(c, '');
    if (I && c === 'cols') I.columns = e.target.open;
    if (I && c === 'others') I.others = e.target.open;
    if (I && c === 'out') I.outOpen = e.target.open;
    if (I && c === 'outold') I.outOld = e.target.open;
    if (I && c === 'biz') I.bizOpen = e.target.open;
    if (I && /^(bg|ng)-/.test(c)) { if (e.target.open) I.singles.add(c); else I.singles.delete(c); }
    if (I && c === 'sure') I.sure = e.target.open;
    if (I && c === 'credits') I.credits = e.target.open;
  }, true);
  const takeFile = async (file) => {
    if (picking === 'bank') return readBank(file);
    if (picking === 'vault') {
      const text = await file.text();
      if (!Vault.parse(text)) return toast('Das ist keine Sicherung von Kassensturz.');
      const put = () => { Vault.dropPasskey(); Vault.put(text); if (Cloud.on()) Cloud.changed(); lock(); note = ''; drawGate(); toast('Sicherung geladen. Öffne sie mit dem Passwort von damals.'); };
      return Vault.exists() ? ask('Sicherung laden?', 'Sie ersetzt alles, was gerade auf diesem Gerät liegt.', [{ label: 'Ersetzen', run: put }]) : put();
    }
    let list = null, bad = 0;
    try {
      if (/\.xlsx$/i.test(file.name)) { const r = await Exchange.fromExcel(file); if (r) { list = r.items; bad = r.bad; } }
      else list = Exchange.fromAbostapel(JSON.parse(await file.text()));
    } catch { list = null; }
    if (!list || !list.length) return toast('In dieser Datei finde ich keine Posten von Abostapel oder Kassensturz.');
    const r = Exchange.merge(list);
    ask((list.length === 1 ? '1 Posten' : list.length + ' Posten') + ' laden?', [r.added && r.added + ' neu', r.updated && r.updated + ' schon da, werden aktualisiert', bad && bad + ' Zeilen nicht lesbar'].filter(Boolean).join('\n'), [{ label: 'Laden', run: async () => { DB.items = r.items; adoptNames(DB.items, DB.people); DB.items.forEach((x) => { if (x.cat) x.cat = addCat(x.type, x.cat); }); if (await commit()) { leave(); toast('Geladen.'); } } }]);
  };
  const forms = {
    create: (f) => { const p = newPassword(); if (p) return working(f, async () => { DB = cleanDb(null); const c = await Vault.create(p, DB); demo = false; gate = ''; view = 'bon'; asking = true; Cloud.changed(); showCode(c); }); },
    open: (f) => working(f, async () => { try { enter(await Vault.open($('pw').value)); } catch { say('Das Passwort stimmt nicht.'); $('pw').select(); } }),
    code: (f) => { const p = newPassword(); if (p) return working(f, async () => { let d; try { d = await Vault.openWithCode($('rec').value); } catch { return say('Der Ersatzschlüssel stimmt nicht.'); } DB = cleanDb(d); await Vault.changePassword(p, DB); Cloud.changed(); enter(DB); toast('Neues Passwort gespeichert.'); }); },
    password: (f) => { const p = newPassword(); if (p) return working(f, async () => { if (!await Vault.checkPassword($('pw0').value)) return say('Das bisherige Passwort stimmt nicht.'); await Vault.changePassword(p, DB); Cloud.changed(); drawPanel(); toast('Passwort geändert.'); }); },
    item: saveForm,
    biz: async () => {
      const fail = (text, id) => { $('form-error').textContent = text; $('form-error').hidden = false; $(id).focus(); }, cents = parseCents(G.amount), old = DB.biz.entries.find((e) => e.id === G.id);
      if (!G.name.trim()) return fail('Gib einen Namen ein.', 'g-name');
      if (!G.bank && !cents) return fail('Gib einen Betrag ein, z. B. 49,90.', 'g-amount');
      if (!G.bank && !isDate(G.date)) return fail('Wähle ein Datum.', 'g-date');
      const e = Biz.cleanEntry(G.bank ? { ...old, name: G.name } : { id: G.id || newId(), date: G.date, cents: G.side === 'in' ? cents : -cents, name: G.name, text: old ? old.text : '', fp: '' });
      DB.biz.entries = old ? DB.biz.entries.map((x) => x.id === e.id ? e : x) : [...DB.biz.entries, e];
      G = null; ym = e.date.slice(0, 7);
      if (await commit()) { drawBon(); drawPanel(); toast('Gespeichert.'); }
    },
    person: async () => { const name = catName($('new-person').value); if (!name) return; if (DB.people.some((p) => norm(p.name) === norm(name))) return toast('Diesen Namen gibt es schon.'); const p = People.add(name); if (await commit()) go('person', p.id); },
    cat: async (f) => {
      const type = f.dataset.type, name = catName(f.querySelector('input').value);
      if (!name) return;
      if (DB.cats[type].some((c) => norm(c) === norm(name))) return toast('Diese Kategorie gibt es schon.');
      addCat(type, name);
      if (await commit()) { drawPanel(); $('new-' + type).focus(); }
    },
    mail: (f) => {
      const to = $('mail-to').value.trim(), url = $('mail-url').value.trim();
      if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)) { say('Gib eine gültige Mailadresse ein.'); return $('mail-to').focus(); }
      if (!/^https:\/\/script\.google\.com\/(a\/)?macros\/([\w.-]+\/)?s\/[\w-]+\/exec$/.test(url)) { say('Das ist nicht die Web-App-URL. Sie beginnt mit https://script.google.com/macros/s/ und endet mit /exec.'); return $('mail-url').focus(); }
      return working(f, async () => {
        const setup = { ...DB.mail, to, url };
        try { await Remind.test(setup); } catch (e) { return say(e.message); }
        DB.mail = setup;
        if (await commit()) { drawPanel(); toast('Testmail ist unterwegs. Schau auch im Spam nach.'); }
      });
    },
    month: async () => {
      const [a, b, c] = ['m-in', 'm-out', 'm-saved'].map((id) => $(id).value.trim() ? parseCents($(id).value) : 0);
      if ([a, b, c].some(isNaN) || !(a + b)) { $('form-error').textContent = 'Trag Eingang und Ausgaben als Beträge ein, z. B. 2850,00.'; $('form-error').hidden = false; return; }
      const old = DB.months[arg], extra = old && !DB.biz.on ? Biz.sum(Biz.outside(arg)) : { in: 0, out: 0 };
      DB.months[arg] = cleanMonth({ in: a - extra.in, out: b - extra.out, saved: c, shared: old ? old.shared : 0, n: 0, partial: false, hand: true, ...(old && old.seen ? { seen: old.seen, gaps: old.gaps } : {}) });
      if (await commit()) { year = arg.slice(0, 4); go('jahr'); }
    }
  };
  document.addEventListener('submit', (e) => { e.preventDefault(); const f = forms[e.target.dataset.form]; if (f) f(e.target); });
  ['pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, touch, { passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (!demo && Vault.isOpen() && DB.lock && hiddenAt && Date.now() - hiddenAt > DB.lock * 60000) lock();
  });
  let wasWide = wide();
  window.addEventListener('resize', () => { if (wasWide !== wide()) { wasWide = wide(); if (!$('app').hidden) draw(); } });

  const cloudChanged = () => { $('cloud-dot').hidden = !Cloud.alarm(); if ($('cloud-text')) { if (view === 'mehr' && !Cloud.busy() && document.activeElement.tagName !== 'INPUT') drawPanel(); else { $('cloud-text').textContent = Cloud.status(); $('cloud-last').textContent = Cloud.last(); } } };
  const start = async () => {
    setDiscreet(store.get('kassensturz-diskret') === '1');
    history.replaceState(null, '');
    const wantDemo = location.hash === '#demo';
    if (wantDemo) history.replaceState(null, '', location.pathname);
    if (wantDemo) actions.demo(); else drawGate();
    const text = await Cloud.finishLogin();
    if (text) { drawGate(); toast(text); }
    cloudChanged();
  };
  return { toast, ask, busy, lock, cloudChanged, dataChanged: () => { if (!$('app').hidden) draw(); }, start };
})();
UI.start();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
