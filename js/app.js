'use strict';

/* ---------- Oberfläche ---------- */
const UI = (() => {
  let allNotes = false, demo = false, view = 'bon', arg = '', ym = thisMonth(), year = '', F = null, I = null, off = new Set(), whatIf = false, gate = '', note = '', idle = 0, hiddenAt = 0, pendingCode = '';
  const wide = () => matchMedia('(min-width: 900px)').matches;
  const opt = (list, value) => list.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const EYE = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M2 12s3.500-6.500 10-6.500S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle>';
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
    try { await Vault.save(DB); Cloud.changed(); return true; } catch (e) { toast(e.message === 'voll' ? 'Der Speicher auf diesem Gerät ist voll.' : 'Speichern hat nicht geklappt.'); return false; }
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
    else if (gate === 'new') body = `<h1>Passwort festlegen</h1><p>Damit wird alles verschlüsselt, was du einträgst.</p><form data-form="create">${pw('pw1', 'Neues Passwort', 'new-password')}${pw('pw2', 'Noch einmal', 'new-password')}${msg}<button class="primary">Kassensturz anlegen</button></form><button type="button" class="text" data-act="gate" data-arg="">Zurück</button><p class="hint">Mindestens 10 Zeichen. Ein Satz aus mehreren Wörtern ist am sichersten.</p>`;
    else if (Vault.exists() && gate === 'code') body = `<h1>Mit Ersatzschlüssel öffnen</h1><form data-form="code">${field('Ersatzschlüssel', '<input id="rec" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" placeholder="XXXX-XXXX-…">')}${pw('pw1', 'Neues Passwort', 'new-password')}${pw('pw2', 'Noch einmal', 'new-password')}${msg}<button class="primary">Öffnen und Passwort ändern</button></form><button type="button" class="text" data-act="gate" data-arg="">Zurück</button>`;
    else if (Vault.exists()) body = `<h1>Kassensturz</h1><p>Der Bon ist verschlossen.</p>${Vault.hasPasskey() ? '<button type="button" class="primary" data-act="bioOpen">Mit Gesicht oder Finger öffnen</button>' : ''}<form data-form="open">${pw('pw', 'Passwort', 'current-password')}${msg}<button class="${Vault.hasPasskey() ? 'outline' : 'primary'}">Öffnen</button></form><div class="links"><button type="button" class="text" data-act="gate" data-arg="code">Passwort vergessen</button><button type="button" class="text" data-act="demo">Demo ansehen</button><a class="text" href="about.html">Was Kassensturz kann</a></div>`;
    else body = `<h1>Kassensturz</h1><p>Was bleibt dir im Monat, wenn alles Feste durch ist?</p>${msg}<div class="stack"><button type="button" class="primary" data-act="gate" data-arg="new">Loslegen</button><button type="button" class="outline" data-act="demo">Erst die Demo ansehen</button></div><div class="tear"></div><p class="hint">Schon einen Kassensturz?</p><div class="links">${Cloud.ready() ? '<button type="button" class="text" data-act="cloudConnect">Aus Dropbox laden</button>' : ''}<button type="button" class="text" data-act="pick" data-arg="vault">Sicherung öffnen</button></div><p class="hint">Alles bleibt auf deinem Gerät und wird verschlüsselt. Bankdateien werden nur hier im Browser gelesen.</p><a class="text" href="about.html">Was Kassensturz kann</a>`;
    $('gate').innerHTML = `<div class="paper"><div class="sheet">${body}</div></div>`;
    const first = $('gate').querySelector('input');
    if (first && !Vault.hasPasskey() && matchMedia('(pointer: fine)').matches) first.focus();
  };
  const say = (text) => { note = text; const el = $('gate-note'); if (el) { el.textContent = text; el.hidden = !text; } };
  const enter = (data) => {
    toast('');
    DB = cleanDb(data); demo = false; gate = ''; note = ''; view = 'bon'; ym = thisMonth(); year = '';
    history.replaceState(null, '');
    draw(); touch(); Cloud.sync();
  };
  const lock = () => {
    if (demo) return;
    Vault.lock(); DB = cleanDb(null); F = I = null; off.clear(); whatIf = false; view = 'bon'; gate = ''; note = '';
    if ($('ask').open) $('ask').close();
    ['left', 'right'].forEach((id) => { $(id).innerHTML = ''; });
    drawGate();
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
    if (x.members > 1) extra.push('1/' + x.members);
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
    const rate = t.in > 0 ? Math.round(t.save / t.in * 100) : 0, text = num(t.rest);
    $('left').innerHTML = `
      ${(allNotes ? notes : notes.slice(0, 1)).map((n) => `<div class="slip"><p><strong>${esc(n.title)}</strong><br>${amt(n.text)}</p><div>${n.kind === 'use' ? `<button type="button" data-act="used" data-arg="${n.id}">Ja, behalten</button><button type="button" data-act="edit" data-arg="${n.id}">Nein, weg damit</button>` : n.kind === 'rise' ? `<button type="button" data-act="seen" data-arg="${n.id}">Verstanden</button><button type="button" data-act="edit" data-arg="${n.id}">Ansehen</button>` : `<button type="button" data-act="edit" data-arg="${n.id}">Ansehen</button>${n.kind === 'end' ? `<button type="button" data-act="ics" data-arg="${n.id}">In den Kalender</button>` : ''}`}</div></div>`).join('')}${notes.length > 1 ? `<button type="button" class="more-notes" data-act="notes">${allNotes ? 'Hinweise einklappen' : notes.length === 2 ? 'Noch 1 Hinweis zeigen' : 'Noch ' + (notes.length - 1) + ' Hinweise zeigen'}</button>` : ''}
      <div class="paper"><div class="sheet">
        <div class="month"><button type="button" class="step" data-act="month" data-arg="-1" aria-label="Monat zurück">${BACK}</button><button type="button" class="month-name" data-act="month" data-arg="0">${esc(monthName(ym))}</button><button type="button" class="step flip" data-act="month" data-arg="1" aria-label="Monat vor">${BACK}</button></div>
        ${whatIf ? '<p class="hint center">Tippe Posten an, um sie wegzudenken. Gespeichert wird nichts.</p>' : ''}
        ${DB.items.length ? '' : '<p class="empty">Dein Bon ist noch leer. Trag dein Gehalt und deine festen Kosten ein oder lies sie aus einer Bankdatei ein.</p>'}
        ${['in', 'fix', 'abo', 'save'].map((k) => section(k, t)).join('<div class="tear"></div>')}
        <div class="total" aria-live="polite"><span>${t.rest < 0 ? 'Fehlt' : 'Bleibt'}</span><strong class="${text.length > 9 ? 'long' : ''}${t.rest < 0 ? ' minus' : ''}">${amt(text)}</strong></div>
        ${whatIf && off.size ? `<p class="center strong">${amt(signed(t.rest - real.rest))} im Monat, ${amt(signed((t.rest - real.rest) * 12))} im Jahr</p>` : ''}
        ${t.save && t.in ? `<p class="line"><span>Sparquote</span><span>${rate} %</span></p>` : ''}
        ${done.length ? `<p class="line soft"><span>Ausgelaufen</span><span>${done.map((x) => `<button type="button" class="inline" data-act="edit" data-arg="${x.id}">${esc(x.name)}</button>`).join(' ')}</span></p>` : ''}
        ${DB.items.length ? `<button type="button" class="outline" data-act="whatif">${whatIf ? 'Wieder normal zeigen' : 'Was wäre, wenn …'}</button>` : ''}
        <button type="button" class="${DB.items.length ? 'text' : 'primary'}" data-act="go" data-arg="import">Bankdatei einlesen</button>
      </div></div>`;
  };

  /* ---------- Formular ---------- */
  const blank = (type) => ({ id: '', type, name: '', amount: '', cents: 1, every: 1, unit: 'm', spread: false, next: '', until: '', cat: '', counted: true, deduct: true, members: 1, own: '', names: [], cancelled: false, end: '', notice: '', noticeUnit: 'm', renew: 1, lead: 14, trial: '', goal: '', saved: '', history: [], checked: today(), key: '', look: null, open: '' });
  const toForm = (x) => ({ ...x, names: [...x.names], amount: plain(x.cents), own: x.own === null ? '' : plain(x.own), notice: x.notice ? String(x.notice) : '', goal: x.goal ? plain(x.goal) : '', saved: x.saved ? plain(x.saved) : '', next: nextDate(x), shown: nextDate(x), open: '' });
  const fromForm = (f) => ({ ...f, name: f.name.trim() || '…', cents: parseCents(f.amount) || 1, every: Number(f.every) || 1, own: f.own.trim() === '' ? null : parseCents(f.own), notice: Number(f.notice) || 0, goal: parseCents(f.goal) || 0, saved: parseCents(f.saved) || 0 });
  const stateOf = (f) => JSON.stringify({ ...f, open: '' });
  let before = '';
  const hintText = () => {
    const x = cleanItem(fromForm(F));
    if (!x || !parseCents(F.amount)) return '';
    const bits = [];
    if (x.members > 1) bits.push('Dein Anteil: ' + euro(share(x)));
    if (!isMonthly(x)) bits.push('im Schnitt ' + euro(average(x)) + ' pro Monat');
    bits.push(euro(average(x) * 12) + ' im Jahr');
    return bits.join(', ');
  };
  const contractText = () => { const x = cleanItem(fromForm(F)), c = x && contractOf(x); return !c ? '' : c.deadline ? 'Kündigen bis ' + longDate(c.deadline) + ' (' + inDays(c.deadline) + ')' : c.ends ? 'Endet am ' + longDate(c.ends) : 'Mindestlaufzeit vorbei, monatlich kündbar'; };
  const head = (title) => `<div class="panel-head"><button type="button" class="icon ink" data-act="back" aria-label="Zurück">${BACK}</button><h2>${esc(title)}</h2></div>`;
  const drawForm = () => {
    const f = F, custom = !RHYTHMS.some(([k]) => k === f.every + f.unit) || f.custom, money = f.type === 'fix' || f.type === 'abo';
    const input = (k, more = '') => `<input data-f="${k}" id="f-${k}" value="${esc(f[k])}" ${more}>`;
    const check = (k, label, on = f[k]) => `<label class="check"><input type="checkbox" data-f="${k}" id="f-${k}" data-re${on ? ' checked' : ''}><span>${esc(label)}</span></label>`;
    const card = (id, title, info, body) => `<details class="card" data-card="${id}"${f.open.includes(id) ? ' open' : ''}><summary><span>${esc(title)}</span><span class="info">${esc(info)}</span></summary><div class="card-body">${body}</div></details>`;
    return `<form data-form="item" class="paper" autocomplete="off" novalidate><div class="sheet">${head(f.id ? 'Posten bearbeiten' : 'Neuer Posten')}
      <div class="types" role="group" aria-label="Art">${Object.entries(TYPES).map(([k, t]) => `<button type="button" class="band ${k}" data-act="type" data-arg="${k}" aria-pressed="${f.type === k}">${t.one}</button>`).join('')}</div>
      ${field('Name', input('name', `maxlength="60" placeholder="${{ in: 'z. B. Gehalt', fix: 'z. B. Miete', abo: 'z. B. Netflix', save: 'z. B. ETF-Sparplan' }[f.type]}"`))}
      ${field(f.members > 1 && money ? 'Vollpreis in Euro' : 'Betrag in Euro', input('amount', 'class="big" inputmode="decimal" maxlength="12" placeholder="0,00"'))}
      ${field('Wie oft?', `<select id="f-rhythm" data-f="rhythm" data-re>${opt([...RHYTHMS, ['x', 'anderer Rhythmus …']], custom ? 'x' : f.every + f.unit)}</select>`)}
      ${custom ? `<div class="pair">${field('Alle', input('every', 'inputmode="numeric" maxlength="2"'))}${field('Einheit', `<select data-f="unit" id="f-unit">${opt([['w', 'Wochen'], ['m', 'Monate']], f.unit)}</select>`)}</div>` : ''}
      ${f.every + f.unit !== '1m' || custom ? `${field('Nächste Zahlung', input('next', 'type="date"'))}<label class="check"><input type="checkbox" data-f="spread" id="f-spread"${f.spread ? ' checked' : ''}><span>Gleichmäßig auf alle Monate verteilen</span></label><p class="hint">Sonst steht der volle Betrag in dem Monat, in dem er abgebucht wird.</p>` : ''}
      <p class="calc" id="calc">${amt(hintText())}</p>
      ${field('Kategorie', `<select data-f="cat" id="f-cat">${opt([['', 'keine Angabe'], ...CATS[f.type].map((c) => [c, c])], f.cat)}</select>`)}
      ${f.type === 'save' ? `${check('deduct', 'Vom freien Geld abziehen')}<p class="hint">An: Das Geld ist weg vom Konto und mindert, was bleibt. Aus: Es steht nur zur Info auf dem Bon.</p>${card('goal', 'Sparziel', f.goal ? 'Ziel ' + f.goal : '', `<div class="pair">${field('Zielbetrag', input('goal', 'inputmode="decimal" maxlength="14"'))}${field('Schon gespart', input('saved', 'inputmode="decimal" maxlength="14"'))}</div><p class="hint" id="goal-text">${amt(goalText(cleanItem(fromForm(f)) || {}))}</p>`)}` : ''}
      ${money ? card('share', 'Geteilt mit', f.members < 2 ? 'niemandem' : f.members - 1 === 1 ? '1 Person' : f.members - 1 + ' Personen', `<div class="stepper"><span>Personen mit dir</span><button type="button" data-act="members" data-arg="-1" aria-label="Eine Person weniger"${f.members < 2 ? ' disabled' : ''}>−</button><output>${f.members}</output><button type="button" data-act="members" data-arg="1" aria-label="Eine Person mehr"${f.members >= MAX_MEMBERS ? ' disabled' : ''}>+</button></div>${f.members > 1 ? field('Mein Anteil in Euro', input('own', 'inputmode="decimal" maxlength="12"'), 'Leer lassen, wenn alle gleich viel zahlen.') + Array.from({ length: f.members - 1 }, (_, i) => field('Name ' + (i + 1) + ' (freiwillig)', `<input data-name="${i}" maxlength="40" value="${esc(f.names[i] || '')}">`)).join('') : ''}`) : ''}
      ${money ? card('contract', 'Vertrag und Kündigung', f.cancelled ? 'gekündigt' : f.end ? german(f.end) : '', `${check('cancelled', 'Schon gekündigt')}${field(f.cancelled ? 'Läuft aus am' : 'Vertragsende', input('end', 'type="date"'))}${f.cancelled ? '' : `<div class="pair">${field('Kündigungsfrist', input('notice', 'inputmode="numeric" maxlength="3" placeholder="0"'))}${field('Einheit', `<select data-f="noticeUnit" id="f-noticeUnit">${opt([['m', 'Monate'], ['w', 'Wochen'], ['d', 'Tage']], f.noticeUnit)}</select>`)}</div>${field('Danach', `<select data-f="renew" id="f-renew">${opt([[1, 'läuft weiter, monatlich kündbar'], [3, 'verlängert sich um 3 Monate'], [6, 'verlängert sich um 6 Monate'], [12, 'verlängert sich um 12 Monate'], [24, 'verlängert sich um 24 Monate'], [0, 'endet von selbst'], ...([0, 1, 3, 6, 12, 24].includes(f.renew) ? [] : [[f.renew, 'verlängert sich um ' + f.renew + ' Monate']])], f.renew)}</select>`)}${field('Erinnern', `<select data-f="lead" id="f-lead">${opt([[7, '1 Woche vorher'], [14, '2 Wochen vorher'], [30, '1 Monat vorher'], [90, '3 Monate vorher'], ...([7, 14, 30, 90].includes(f.lead) ? [] : [[f.lead, f.lead + ' Tage vorher']])], f.lead)}</select>`)}<p class="strong" id="contract-text">${esc(contractText())}</p>${f.type === 'abo' ? field('Probezeit endet am', input('trial', 'type="date"')) : ''}`}`) : ''}
      ${card('more', 'Weitere Angaben', !f.counted ? 'zählt nicht mit' : f.until ? 'bis ' + german(f.until) : '', `${check('counted', 'Auf dem Bon mitrechnen')}${field('Letztes Mal am', input('until', 'type="date"'), 'Für Raten oder Befristetes. Danach verschwindet der Posten von selbst aus der Rechnung.')}`)}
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
    if (f.members > 1 && f.own.trim() && !(parseCents(f.own) <= c)) return fail('Dein Anteil muss ein Betrag bis zum Vollpreis sein.', 'f-own', 'share');
    if (f.notice.trim() && !/^\d+$/.test(f.notice.trim())) return fail('Gib die Kündigungsfrist als ganze Zahl ein.', 'f-notice', 'contract');
    if ((f.goal.trim() && isNaN(parseCents(f.goal))) || (f.saved.trim() && isNaN(parseCents(f.saved)))) return fail('Gib beim Sparziel gültige Beträge ein.', 'f-goal', 'goal');
    const old = DB.items.find((x) => x.id === f.id), x = cleanItem({ ...fromForm(f), id: f.id || newId(), next: old && f.next === f.shown ? old.next : f.next, members: f.type === 'in' || f.type === 'save' ? 1 : f.members });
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
    I.transfers = Bank.transfers(rows, DB.rules);
    recount();
    I.pickMonths = new Set(Object.keys(I.months).filter((k) => !DB.months[k] ? !I.months[k].partial : I.months[k].n >= DB.months[k].n && !I.months[k].partial));
  };
  const recount = () => {
    const rules = { ...DB.rules };
    // Nur eigene Entscheidungen gehen als Regel ein, nicht was die App selbst vermutet
    I.transfers.forEach((t) => { if (t.on !== t.first) rules[t.key] = { type: t.on ? 'save' : 'none' }; });
    const kept = new Map((I.found || []).map((s) => [s.key + '|' + s.n + '|' + s.cents, s]));
    I.found = Bank.find(I.rows, { ...DB, rules }).map((s) => {
      const o = kept.get(s.key + '|' + s.n + '|' + s.cents);
      return { ...s, pick: o && o.touched ? o.pick : s.known ? (s.changed ? 'yes' : 'known') : s.conf === 'sicher' ? 'yes' : '', touched: !!(o && o.touched), name: o ? o.name : s.name };
    });
    I.months = Bank.monthly(I.rows, new Set(I.transfers.filter((t) => t.on).map((t) => t.key)));
  };
  const readBank = async (file) => {
    try {
      const src = await Bank.read(file), saved = DB.mappings[src.sign];
      if (saved) src.map = { ...saved };
      I = { src, name: file.name, columns: false };
      analyse();
      I.columns = !I.ok;
    } catch (e) { I = null; toast(e.message === 'xls' ? 'Das alte Excel-Format .xls geht nicht. Speichere die Datei als .xlsx oder CSV.' : 'Diese Datei lässt sich nicht lesen. Nimm den CSV- oder Excel-Export deiner Bank.'); }
    if (view === 'import') drawPanel(); else go('import');
  };
  const drawImport = () => {
    if (!I) return `<div class="paper"><div class="sheet">${head('Bankdatei einlesen')}<p>Lade den Umsatz-Export aus deinem Online-Banking, als CSV oder Excel. Am besten über mehrere Monate, dann erkennt die App auch, was sich wiederholt.</p><div class="stack"><button type="button" class="primary" data-act="pick" data-arg="bank">Datei wählen</button>${demo ? '<button type="button" class="outline" data-act="sample">Musterdatei einlesen</button>' : ''}<button type="button" class="text" data-act="saveSample">Musterdatei herunterladen</button></div><p class="hint">Die Datei wird nur auf diesem Gerät gelesen und nicht gespeichert. Behalten werden nur die Posten, die du annimmst, und die Monatssummen.</p></div></div>`;
    const cols = [['', 'nicht vorhanden'], ...I.src.head.map((h, i) => [i, h || 'Spalte ' + (i + 1)])];
    const mapping = `<details class="card" data-card="cols"${I.columns ? ' open' : ''}><summary><span>Spalten</span><span class="info">${I.ok ? 'erkannt' : 'bitte zuordnen'}</span></summary><div class="card-body">${Object.entries(Bank.FIELDS).map(([k, [label]]) => field(label, `<select data-map="${k}">${opt(cols, I.src.map[k] ?? '')}</select>`)).join('')}<p class="hint">Nötig sind Datum und Betrag (oder Soll und Haben). Empfänger und Verwendungszweck machen die Vorschläge besser. Die Zuordnung merkt sich die App für diese Bank.</p></div></details>`;
    if (!I.ok) return `<div class="paper"><div class="sheet">${head('Bankdatei einlesen')}<p>Ich finde in <strong>${esc(I.name)}</strong> keine Buchungen. Welche Spalte ist welche?</p>${mapping}<button type="button" class="text" data-act="pick" data-arg="bank">Andere Datei wählen</button></div></div>`;
    const fresh = I.found.filter((s) => s.pick !== 'known'), known = I.found.length - fresh.length, saves = I.transfers.filter((t) => t.on || t.why), others = I.transfers.filter((t) => !t.on && !t.why);
    const transfer = (t) => `<label class="check wide"><input type="checkbox" data-save="${esc(t.key)}"${t.on ? ' checked' : ''}><span class="grow">${esc(t.name)}<small>${esc([t.why, t.n + ' ×'].filter(Boolean).join(', '))}</small></span><span>${amt(num(t.cents))}</span></label>`;
    const span = I.rows[0].date.slice(0, 7) === I.rows[I.rows.length - 1].date.slice(0, 7);
    return `<div class="paper"><div class="sheet">${head('Bankdatei einlesen')}
      <p class="line"><span>${I.rows.length} Buchungen${I.bad ? `, ${I.bad} Zeilen übersprungen` : ''}</span><span>${german(I.rows[0].date)}<br>bis ${german(I.rows[I.rows.length - 1].date)}</span></p>
      ${mapping}
      <h3 class="band save">Zurückgelegt?</h3><p class="hint">Haken heißt: Das ist gespart, nicht ausgegeben. Die App merkt sich das fürs nächste Mal.</p>
      ${saves.map(transfer).join('') || '<p>Keine Ansparung erkannt.</p>'}
      ${others.length ? `<details class="card" data-card="others"${I.others ? ' open' : ''}><summary><span>Weitere Überweisungen</span><span class="info">${others.length}</span></summary><div class="card-body">${others.slice(0, 60).map(transfer).join('')}</div></details>` : ''}
      <div class="tear"></div>
      <h3 class="band abo">Regelmäßige Zahlungen</h3>
      ${span ? '<p class="hint">Die Datei umfasst nur einen Monat. Wiederholungen erkennt die App erst ab zwei Monaten, deshalb siehst du hier nur Vermutungen.</p>' : ''}
      ${fresh.length ? '' : '<p>Nichts Neues gefunden.</p>'}
      ${fresh.map((s) => `<article class="found ${s.type}${s.pick === 'no' ? ' no' : ''}"><div class="found-top"><input data-sname="${s.id}" value="${esc(s.name)}" maxlength="60" aria-label="Name"><strong>${amt(num(s.cents))}</strong></div><p class="hint">${s.changed ? `Bisher ${amt(num(s.old))}. Übernehmen ändert den Betrag.` : esc([rhythmText(s), s.n > 1 ? s.n + ' × gefunden' : 'erst 1 × gefunden', s.vary ? 'Betrag schwankt, mittlerer Wert' : '', s.why].filter(Boolean).join(', '))}${s.rise && !s.changed ? `, vorher ${amt(num(s.rise.cents))}` : ''}</p><div class="found-actions">${s.known ? '' : `<select data-stype="${s.id}" aria-label="Art">${opt(s.type === 'in' ? [['in', 'Einkunft']] : [['fix', 'Fixkosten'], ['abo', 'Abo'], ['save', 'Ansparung']], s.type)}</select>`}<button type="button" data-act="pickYes" data-arg="${s.id}" aria-pressed="${s.pick === 'yes'}">Annehmen</button><button type="button" data-act="pickNo" data-arg="${s.id}" aria-pressed="${s.pick === 'no'}">Ablehnen</button></div></article>`).join('')}
      ${known ? `<p class="hint">${known === 1 ? '1 Posten steht' : known + ' Posten stehen'} schon unverändert auf deinem Bon.</p>` : ''}
      <div class="tear"></div>
      <h3 class="band in">Monate für den Rückblick</h3>
      ${Object.keys(I.months).sort().map((k) => { const m = I.months[k]; return `<label class="check wide"><input type="checkbox" data-month="${k}"${I.pickMonths.has(k) ? ' checked' : ''}><span class="grow">${esc(monthName(k))}<small>${esc([m.partial ? 'wohl unvollständig' : '', DB.months[k] ? 'ersetzt den gespeicherten Stand' : ''].filter(Boolean).join(', '))}</small></span><span class="${m.in - m.out < 0 ? 'minus' : ''}">${amt(signed(m.in - m.out))}</span></label>`; }).join('')}
      <div class="stack stick"><button type="button" class="primary" data-act="importDone">${esc(importLabel())}</button></div><button type="button" class="text" data-act="importStop">Verwerfen</button>
    </div></div>`;
  };
  const importLabel = () => { const a = I.found.filter((s) => s.pick === 'yes').length, b = I.pickMonths.size; return a + b ? 'Übernehmen: ' + [a && (a === 1 ? '1 Posten' : a + ' Posten'), b && (b === 1 ? '1 Monat' : b + ' Monate')].filter(Boolean).join(', ') : 'Nur Markierungen merken'; };
  const importDone = async () => {
    DB.mappings[I.src.sign] = I.src.map;
    I.transfers.forEach((t) => { if (t.on) DB.rules[t.key] = { type: 'save', name: t.name }; else if (t.why || DB.rules[t.key]) DB.rules[t.key] = { type: 'none', name: t.name }; });
    I.found.forEach((s) => {
      if (s.pick === 'no') { if (!s.known) DB.ignored.push(s.key + '|' + s.type); return; }
      const old = DB.items.find((x) => x.id === s.known);
      if (old && !old.key) old.key = s.key;
      if (s.pick !== 'yes') return;
      if (old) { old.history = [...old.history, { date: s.rise ? s.rise.date : s.last, cents: old.cents }]; old.cents = s.cents; return; }
      const x = cleanItem({ type: s.type, name: s.name, cents: s.cents, every: s.every, unit: s.unit, next: s.next, cat: s.cat, key: s.key, history: s.rise ? [s.rise] : [] });
      if (x) { DB.items.push(x); DB.rules[s.key] = { type: s.type, name: x.name }; }
    });
    I.pickMonths.forEach((k) => { DB.months[k] = I.months[k]; });
    const text = importLabel().replace('Übernehmen: ', ''), jump = I.pickMonths.size && !I.found.some((s) => s.pick === 'yes');
    if (!await commit()) return;
    if (I.pickMonths.size) year = [...I.pickMonths].sort().pop().slice(0, 4);
    I = null;
    toast(/^Nur/.test(text) ? 'Markierungen gemerkt.' : text + ' übernommen.');
    leave();
    if (jump) go('jahr');
  };

  /* ---------- Rückblick ---------- */
  const years = () => [...new Set([...Object.keys(DB.months).map((k) => k.slice(0, 4)), today().slice(0, 4)])].sort();
  const sumYear = (y) => Object.entries(DB.months).filter(([k]) => k.startsWith(y)).reduce((t, [, m]) => ({ n: t.n + 1, rest: t.rest + m.in - m.out, in: t.in + m.in, out: t.out + m.out, saved: t.saved + m.saved }), { n: 0, rest: 0, in: 0, out: 0, saved: 0 });
  const drawYear = () => {
    const all = years();
    if (!all.includes(year)) year = Object.keys(DB.months).sort().pop()?.slice(0, 4) || today().slice(0, 4);
    const list = Array.from({ length: 12 }, (_, i) => year + '-' + String(i + 1).padStart(2, '0')), t = sumYear(year), prev = sumYear(String(year - 1)), have = list.filter((k) => DB.months[k]);
    const rest = (k) => DB.months[k].in - DB.months[k].out, max = Math.max(1, ...have.map((k) => Math.abs(rest(k)))), sorted = [...have].sort((a, b) => rest(a) - rest(b)), over = have.filter((k) => rest(k) < 0).length;
    const full = have.filter((k) => !DB.months[k].partial), text = signed(t.rest);
    const neg = have.some((k) => rest(k) < 0), zero = neg ? 50 : 0, scale = neg ? 50 : 100;
    return `<div class="paper"><div class="sheet">
      <div class="month"><button type="button" class="step" data-act="year" data-arg="-1" aria-label="Jahr zurück"${all.indexOf(year) < 1 ? ' disabled' : ''}>${BACK}</button><h2 class="month-name">Jahresbon ${esc(year)}</h2><button type="button" class="step flip" data-act="year" data-arg="1" aria-label="Jahr vor"${all.indexOf(year) >= all.length - 1 ? ' disabled' : ''}>${BACK}</button></div>
      <p class="line soft"><span>Tatsächlich übrig</span><span>laut Konto</span></p><div class="tear"></div>
      ${have.length ? '' : '<p class="empty">Für dieses Jahr ist noch kein Monat gespeichert. Lies eine Bankdatei ein oder trag einen Monat von Hand nach.</p>'}
      <div class="bars">${list.map((k, i) => { const m = DB.months[k]; if (!m) return `<button type="button" class="bar none" data-act="monthOpen" data-arg="${k}" aria-label="${esc(monthName(k))} eintragen"><span>${MONTHS[i]}</span><span></span><span>–</span></button>`; const r = rest(k), w = Math.abs(r) / max * scale; return `<button type="button" class="bar${r < 0 ? ' neg' : ''}${m.partial ? ' part' : ''}" data-act="monthOpen" data-arg="${k}"><span>${MONTHS[i]}</span><svg aria-hidden="true" width="100%" height="20"><rect x="${r < 0 ? zero - w : zero}%" y="1" width="${w}%" height="18"></rect><rect class="axis" x="${zero}%" y="0" width="1" height="20"></rect></svg><span>${amt((r > 0 ? '+' : '') + Math.round(r / 100).toLocaleString('de-DE').replace('-', '−'))}</span></button>`; }).join('')}</div>
      ${have.length ? `<div class="tear"></div>
      ${full.length > 1 ? `<p class="line"><span>Teuerster Monat</span><span>${esc(monthName([...full].sort((a, b) => DB.months[b].out - DB.months[a].out)[0], false))}</span></p><p class="line"><span>Günstigster Monat</span><span>${esc(monthName([...full].sort((a, b) => DB.months[a].out - DB.months[b].out)[0], false))}</span></p>` : ''}
      <p class="line"><span>Überzogen</span><span>${over} von ${have.length}</span></p>
      <p class="line"><span>Eingang</span><span>${amt(num(t.in))}</span></p><p class="line"><span>Ausgegeben</span><span>${amt(num(t.out))}</span></p>
      <div class="total"><span>${t.rest < 0 ? 'Drüber' : 'Übrig'}</span><strong class="${text.length > 9 ? 'long' : ''}${t.rest < 0 ? ' minus' : ''}">${amt(text)}</strong></div>
      <p class="line"><span>davon zurückgelegt</span><span>${amt(num(t.saved))}</span></p>
      ${prev.n ? `<p class="line"><span>${year - 1} (${prev.n === 1 ? '1 Monat' : prev.n + ' Monate'})</span><span>${amt(signed(prev.rest))}</span></p>` : ''}
      ${have.some((k) => DB.months[k].partial) ? '<p class="hint">Blasse Balken sind unvollständige Monate.</p>' : ''}` : ''}
      <button type="button" class="${have.length ? 'outline' : 'primary'}" data-act="go" data-arg="import">Bankdatei einlesen</button>
    </div></div>`;
  };
  const drawMonth = () => {
    const k = arg, m = DB.months[k], plan = totals(k), fixed = plan.fix + plan.abo;
    const line = (a, b, c = '') => `<p class="line ${c}"><span>${esc(a)}</span><span>${amt(b)}</span></p>`;
    return `<form data-form="month" class="paper" autocomplete="off"><div class="sheet">${head(monthName(k))}
      ${m ? `${line('Eingang', num(m.in))}${line('Ausgegeben', '−' + num(m.out))}<div class="total"><span>${m.in < m.out ? 'Drüber' : 'Übrig'}</span><strong class="${m.in < m.out ? 'minus' : ''}">${amt(num(m.in - m.out))}</strong></div>${line('davon zurückgelegt', num(m.saved))}${m.out > fixed && fixed ? `<div class="tear"></div>${line('Fixes laut deinem Bon', num(fixed))}${line('Alles andere', num(m.out - fixed))}<p class="hint">Einkäufe, Tanken, Bargeld und was sonst noch über das Konto ging. Gerechnet mit deinen heutigen Posten.</p>` : ''}${m.partial ? '<p class="hint">Die Bankdatei deckt diesen Monat wohl nicht ganz ab.</p>' : ''}` : '<p>Für diesen Monat ist noch nichts gespeichert.</p>'}
      <details class="card"${m ? '' : ' open'}><summary><span>${m ? 'Von Hand ändern' : 'Von Hand eintragen'}</span></summary><div class="card-body">${field('Eingang in Euro', `<input id="m-in" inputmode="decimal" value="${m ? plain(m.in) : ''}">`)}${field('Ausgegeben in Euro', `<input id="m-out" inputmode="decimal" value="${m ? plain(m.out) : ''}">`)}${field('Zurückgelegt in Euro', `<input id="m-saved" inputmode="decimal" value="${m ? plain(Math.max(0, m.saved)) : ''}">`)}<p id="form-error" class="error" role="alert" hidden></p><button class="primary">Monat speichern</button></div></details>
      ${m ? '<button type="button" class="text danger" data-act="monthDrop">Monat löschen</button>' : ''}</div></form>`;
  };

  /* ---------- Einstellungen ---------- */
  const drawMore = () => {
    const rules = Object.entries(DB.rules).filter(([, r]) => r.type === 'save' || r.type === 'none');
    const block = (title, body) => `<div class="tear"></div><h3>${title}</h3>${body}`;
    return `<div class="paper"><div class="sheet">${head('Einstellungen und Daten')}
      ${demo ? '<p>Du siehst gerade die Demo. Dropbox, Passwort und Passkey stehen bereit, sobald du deinen eigenen Kassensturz anlegst.</p><button type="button" class="primary" data-act="leaveDemo">Eigene Daten eingeben</button>' : `<button type="button" class="outline" data-act="lock">Jetzt sperren</button>
      ${block('Dropbox', `<p id="cloud-text" class="hint">${esc(Cloud.status())}</p><p id="cloud-last" class="last">${esc(Cloud.last())}</p>${!Cloud.ready() ? '' : !Cloud.on() || Cloud.needLogin() ? `<button type="button" class="primary" data-act="cloudConnect">${Cloud.needLogin() ? 'Neu anmelden' : 'Mit Dropbox verbinden'}</button>` : '<button type="button" class="outline" data-act="cloudSync">Jetzt abgleichen</button>'}${Cloud.on() ? '<button type="button" class="text" data-act="cloudOff">Verbindung trennen</button>' : ''}`)}
      ${block('Sicherheit', `${field('Automatisch sperren', `<select data-set="lock">${opt([[1, 'nach 1 Minute'], [5, 'nach 5 Minuten'], [15, 'nach 15 Minuten'], [60, 'nach 1 Stunde'], [0, 'nie, nur beim Schließen']], DB.lock)}</select>`)}<div id="bio">${Vault.hasPasskey() ? '<p class="hint">Gesicht oder Finger ist auf diesem Gerät eingerichtet.</p><button type="button" class="text" data-act="bioOff">Auf diesem Gerät entfernen</button>' : '<button type="button" class="outline" data-act="bioAdd">Gesicht oder Finger einrichten</button>'}</div>
        <details class="card"><summary><span>Passwort ändern</span></summary><div class="card-body"><form data-form="password">${pw('pw0', 'Bisheriges Passwort', 'current-password')}${pw('pw1', 'Neues Passwort', 'new-password')}${pw('pw2', 'Noch einmal', 'new-password')}<p id="gate-note" class="error" role="alert" hidden></p><button class="primary">Passwort ändern</button></form></div></details>
        <button type="button" class="text" data-act="codeNew">Neuen Ersatzschlüssel erzeugen</button>`)}
      ${block('Sicherung', '<p class="hint">Eine verschlüsselte Datei. Zum Öffnen brauchst du dein Passwort.</p><div class="pair"><button type="button" class="outline" data-act="vaultSave">Speichern</button><button type="button" class="outline" data-act="pick" data-arg="vault">Öffnen</button></div>')}`}
      ${block('Abostapel', '<p class="hint">Liest das Backup oder die Excel-Datei von Abostapel. Zurück gehen nur Abos, nie Einkünfte oder Ansparungen. Diese Datei ist nicht verschlüsselt.</p><div class="pair"><button type="button" class="outline" data-act="pick" data-arg="data">Abos holen</button><button type="button" class="outline" data-act="toAbo">Abos geben</button></div>')}
      ${block('Excel', '<p class="hint">Unverschlüsselt, gut zum Weiterrechnen am Rechner.</p><div class="pair"><button type="button" class="outline" data-act="excelItems">Posten</button><button type="button" class="outline" data-act="excelMonths">Rückblick</button></div><button type="button" class="text" data-act="pick" data-arg="data">Posten aus Excel laden</button>')}
      ${rules.length ? block('Gelernt', `<p class="hint">So behandelt die App Überweisungen beim nächsten Einlesen.</p>${rules.map(([k, r]) => `<p class="line"><span>${esc(r.name)}<br><small>${r.type === 'save' ? 'Ansparung' : 'keine Ansparung'}</small></span><button type="button" class="text" data-act="forget" data-arg="${esc(k)}">Vergessen</button></p>`).join('')}`) : ''}
      ${DB.ignored.length ? `<button type="button" class="text" data-act="unignore">Abgelehnte Vorschläge wieder zeigen (${DB.ignored.length})</button>` : ''}
      ${demo ? '' : block('Alles löschen', '<button type="button" class="text danger" data-act="wipe">Kassensturz auf diesem Gerät löschen</button>')}
      <a class="text" href="about.html">Was Kassensturz kann</a><p class="hint">Version ${esc(CONFIG.version)}</p>
    </div></div>`;
  };

  /* ---------- Zeichnen und Wechseln ---------- */
  const drawPanel = () => {
    const el = $('right'), focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : '', show = view === 'bon' ? (wide() ? 'jahr' : '') : view;
    el.innerHTML = show === 'posten' && F ? drawForm() : show === 'import' ? drawImport() : show === 'monat' ? drawMonth() : show === 'mehr' ? drawMore() : show === 'jahr' ? drawYear() : '';
    if (focus && $(focus)) $(focus).focus({ preventScroll: true });
  };
  const draw = (top = false) => {
    $('gate').hidden = true;
    $('gate').innerHTML = '';
    $('app').hidden = false;
    $('app').dataset.view = view;
    $('demo-bar').hidden = !demo;
    [['nav-bon', view === 'bon'], ['nav-jahr', view === 'jahr' || view === 'monat']].forEach(([id, on]) => { if (on) $(id).setAttribute('aria-current', 'page'); else $(id).removeAttribute('aria-current'); });
    drawBon();
    drawPanel();
    if (top) { window.scrollTo(0, 0); $('right').scrollTop = 0; }
  };
  const go = (v, a = '') => { if (v !== 'import' && v !== 'posten') { F = null; I = null; } if (v !== 'posten') F = null; view = v; arg = a; history.pushState({ view: v }, ''); draw(true); };
  const leave = () => { F = null; I = null; view = 'bon'; arg = ''; draw(true); };
  const guard = (next) => {
    if (F && stateOf(F) !== before) return ask('Änderungen verwerfen?', 'Deine Eingaben sind noch nicht gespeichert.', [{ label: 'Verwerfen', run: () => { F = null; next(); } }], 'Weiter bearbeiten');
    if (I && I.ok) return ask('Einlesen abbrechen?', 'Noch ist nichts übernommen.', [{ label: 'Abbrechen und verwerfen', run: () => { I = null; next(); } }], 'Weiter prüfen');
    next();
  };
  window.addEventListener('popstate', () => { if (!$('app').hidden && view !== 'bon') { if (busy()) { history.pushState({ view }, ''); guard(view === 'monat' ? () => go('jahr') : leave); } else if (view === 'monat') { view = 'jahr'; draw(true); history.pushState({ view }, ''); } else leave(); } });

  /* ---------- Knöpfe ---------- */
  const item = (id) => DB.items.find((x) => x.id === id);
  const showCode = (code) => { pendingCode = code; drawGate(); };
  const bioText = (e) => e.message === 'noprf' ? 'Dieses Gerät oder dieser Browser kann das noch nicht. Es geht ab iOS 18.4, ab macOS 15 und mit aktuellem Chrome auf Android.' : e.name === 'NotAllowedError' ? 'Abgebrochen oder abgelaufen. Versuche es noch einmal.' : e.name === 'InvalidStateError' ? 'Auf diesem Gerät gibt es schon einen Passkey für Kassensturz. Lösche ihn in den Passwort-Einstellungen und versuche es noch einmal.' : 'Das hat nicht geklappt. Öffne ihn mit deinem Passwort.';
  let picking = '';
  const actions = {
    home: () => guard(() => { ym = thisMonth(); leave(); }),
    go: (a) => guard(() => go(a)),
    back: () => guard(() => view === 'monat' ? go('jahr') : leave()),
    add: (a) => guard(() => { openForm(blank(a || (DB.items.some((x) => x.type === 'in') ? 'fix' : 'in'))); if (matchMedia('(pointer: fine)').matches) $('f-name').focus(); }),
    edit: (a) => guard(() => { const x = item(a); if (!x) return; const n = watch().find((w) => w.id === a); openForm({ ...toForm(x), open: n && ['end', 'use', 'trial'].includes(n.kind) ? 'contract' : '' }); before = stateOf(F); drawPanel(); }),
    discreet: () => setDiscreet(store.get('kassensturz-diskret') !== '1'),
    month: (a) => { ym = a === '0' ? thisMonth() : shiftMonth(ym, Number(a)); drawBon(); },
    notes: () => { allNotes = !allNotes; drawBon(); },
    whatif: () => { whatIf = !whatIf; off.clear(); drawBon(); },
    toggle: (a) => { if (off.has(a)) off.delete(a); else off.add(a); drawBon(); },
    used: async (a) => { item(a).checked = today(); if (await commit()) { drawBon(); toast('Alles klar, ich frage in einem halben Jahr wieder.'); } },
    seen: async (a) => { item(a).seen = today(); if (await commit()) drawBon(); },
    ics: (a) => {
      const x = item(a), c = contractOf(x), compact = (iso) => iso.replace(/-/g, ''), t = (s) => s.replace(/([\\;,])/g, '\\$1'), title = x.name + ' kündigen, möglich bis ' + german(c.deadline);
      const at = daysTo(c.deadline) > 3 ? fromDay(toDay(c.deadline) - 3) : today();
      Exchange.offer(new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kassensturz//DE', 'BEGIN:VEVENT', 'UID:' + newId() + '@kassensturz', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART;VALUE=DATE:' + compact(at), 'DTEND;VALUE=DATE:' + compact(fromDay(toDay(at) + 1)), 'SUMMARY:' + t(title), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + t(title), 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')], { type: 'text/calendar' }), 'kuendigen.ics');
    },
    type: (a) => { F.type = a; if (!CATS[a].includes(F.cat)) F.cat = ''; drawPanel(); },
    members: (a) => { F.members = Math.min(MAX_MEMBERS, Math.max(1, F.members + Number(a))); if (!F.open.includes('share')) F.open += ' share'; drawPanel(); },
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
    lock, demo: () => { DB = Demo.db(); demo = true; gate = ''; note = ''; view = 'bon'; ym = thisMonth(); year = ''; draw(true); },
    leaveDemo: () => { demo = false; DB = cleanDb(null); F = I = null; whatIf = false; off.clear(); view = 'bon'; gate = Vault.exists() ? '' : 'new'; drawGate(); },
    gate: (a) => { gate = a; note = ''; drawGate(); },
    copyCode: async () => { try { await navigator.clipboard.writeText(pendingCode); toast('Kopiert.'); } catch { toast('Kopieren geht hier nicht. Schreib den Code bitte ab.'); } },
    codeDone: () => { pendingCode = ''; draw(true); touch(); Cloud.sync(); },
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
    excelMonths: () => Exchange.offer(Exchange.monthsExcel(), 'kassensturz-rueckblick.xlsx'),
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
    if (F && el.dataset.name !== undefined) { F.names[Number(el.dataset.name)] = el.value; return; }
    if (I && el.dataset.sname) { I.found.find((s) => s.id === el.dataset.sname).name = el.value; return; }
    if (!F || !k) return;
    const v = el.type === 'checkbox' ? el.checked : el.value;
    if (k === 'rhythm') { F.custom = v === 'x'; if (v === 'x') { if (isMonthly(F)) { F.every = 6; F.unit = 'w'; } } else { F.every = parseInt(v, 10); F.unit = v.slice(-1); } }
    else if (k === 'renew' || k === 'lead') F[k] = Number(v);
    else F[k] = v;
    $('form-error').hidden = true;
    if (el.dataset.re !== undefined) { el.closest('[data-card]') && !F.open.includes(el.closest('[data-card]').dataset.card) && (F.open += ' ' + el.closest('[data-card]').dataset.card); drawPanel(); return; }
    $('calc').innerHTML = amt(hintText());
    if ($('contract-text')) $('contract-text').textContent = contractText();
    if ($('goal-text')) $('goal-text').innerHTML = amt(goalText(cleanItem(fromForm(F)) || {}));
  });
  document.addEventListener('change', async (e) => {
    const el = e.target, d = el.dataset;
    if (I && d.map) { if (el.value === '') delete I.src.map[d.map]; else I.src.map[d.map] = Number(el.value); I.columns = true; I.found = null; analyse(); drawPanel(); }
    else if (I && d.save !== undefined) { const t = I.transfers.find((x) => x.key === d.save); t.on = el.checked; if (!t.on && !t.why) t.why = ''; recount(); drawPanel(); }
    else if (I && d.month) { if (el.checked) I.pickMonths.add(d.month); else I.pickMonths.delete(d.month); drawPanel(); }
    else if (I && d.stype) { const s = I.found.find((x) => x.id === d.stype); s.type = el.value; s.cat = ''; s.touched = true; s.pick = 'yes'; const t = I.transfers.find((x) => x.key === s.key); if (t && t.on !== (el.value === 'save')) { t.on = el.value === 'save'; const type = s.type; recount(); I.found.filter((x) => x.key === t.key).forEach((x) => { x.type = type; }); } drawPanel(); }
    else if (d.set === 'lock') { DB.lock = Number(el.value); await commit(); touch(); }
    else if (el.id === 'file' && el.files[0]) takeFile(el.files[0]);
  });
  document.addEventListener('toggle', (e) => {
    const c = e.target.dataset && e.target.dataset.card;
    if (!c) return;
    if (F) F.open = e.target.open ? F.open + ' ' + c : F.open.replaceAll(c, '');
    if (I && c === 'cols') I.columns = e.target.open;
    if (I && c === 'others') I.others = e.target.open;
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
    ask((list.length === 1 ? '1 Posten' : list.length + ' Posten') + ' laden?', [r.added && r.added + ' neu', r.updated && r.updated + ' schon da, werden aktualisiert', bad && bad + ' Zeilen nicht lesbar'].filter(Boolean).join('\n'), [{ label: 'Laden', run: async () => { DB.items = r.items; if (await commit()) { leave(); toast('Geladen.'); } } }]);
  };
  const forms = {
    create: (f) => { const p = newPassword(); if (p) return working(f, async () => { DB = cleanDb(null); const c = await Vault.create(p, DB); demo = false; gate = ''; view = 'bon'; Cloud.changed(); showCode(c); }); },
    open: (f) => working(f, async () => { try { enter(await Vault.open($('pw').value)); } catch { say('Das Passwort stimmt nicht.'); $('pw').select(); } }),
    code: (f) => { const p = newPassword(); if (p) return working(f, async () => { let d; try { d = await Vault.openWithCode($('rec').value); } catch { return say('Der Ersatzschlüssel stimmt nicht.'); } DB = cleanDb(d); await Vault.changePassword(p, DB); Cloud.changed(); enter(DB); toast('Neues Passwort gespeichert.'); }); },
    password: (f) => { const p = newPassword(); if (p) return working(f, async () => { if (!await Vault.checkPassword($('pw0').value)) return say('Das bisherige Passwort stimmt nicht.'); await Vault.changePassword(p, DB); Cloud.changed(); drawPanel(); toast('Passwort geändert.'); }); },
    item: saveForm,
    month: async () => {
      const [a, b, c] = ['m-in', 'm-out', 'm-saved'].map((id) => $(id).value.trim() ? parseCents($(id).value) : 0);
      if ([a, b, c].some(isNaN) || !(a + b)) { $('form-error').textContent = 'Trag Eingang und Ausgaben als Beträge ein, z. B. 2850,00.'; $('form-error').hidden = false; return; }
      DB.months[arg] = { in: a, out: b, saved: c, n: 0, partial: false, hand: true };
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
