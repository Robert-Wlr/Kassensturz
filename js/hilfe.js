'use strict';

/* Hilfe: Der Text steht nur in hilfe.html. Diese Datei zeigt ihn in der App und auf der eigenen Seite, mit Suche und Ideenzettel.
   Es wird nichts verschickt. Der Zettel geht an die Teilen-Funktion des Geräts oder in die Zwischenablage. */
const Help = (() => {
  const E = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }, safe = (s) => String(s).replace(/[&<>"']/g, (c) => E[c]);
  const plainText = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
  const PLACES = ['Bon', 'Posten eintragen', 'Bankdatei einlesen', 'Geschäftlich', 'Rückblick', 'Gemeinsame Kosten', 'Einstellungen', 'Woanders'];
  let topics = null, failed = false, q = '', note = '', redraw = () => {};
  const open = new Set(), draft = { kind: 'Idee', place: '', what: '', want: '' };
  const read = (doc) => [...doc.querySelectorAll('#help-list > details')].map((d) => ({ id: d.id, title: d.querySelector('summary').textContent, html: d.querySelector('div').innerHTML, text: plainText(d.textContent) }));
  const load = async () => {
    if (topics) return;
    try { const r = await fetch('hilfe.html'); if (!r.ok) throw 0; topics = read(new DOMParser().parseFromString(await r.text(), 'text/html')); failed = !topics.length; } catch { failed = true; }
    redraw();
  };
  const list = () => {
    if (!topics) return `<p>${failed ? 'Die Hilfe lässt sich gerade nicht laden. Versuch es mit Internetverbindung noch einmal.' : 'Einen Moment …'}</p>`;
    const want = plainText(q).split(/\s+/).filter((w) => w.length > 1), found = topics.filter((t) => want.every((w) => t.text.includes(w)));
    // Treffer im Titel zuerst
    if (want.length) found.sort((a, b) => want.some((w) => plainText(b.title).includes(w)) - want.some((w) => plainText(a.title).includes(w)));
    return found.map((t) => `<details class="card" data-help="${t.id}"${(want.length ? found.length < 3 : open.has(t.id)) ? ' open' : ''}><summary><span>${safe(t.title)}</span></summary><div class="card-body help">${t.html}${t.id === 'claude' ? '<button type="button" class="outline" data-h="claude">Text kopieren</button>' : ''}</div></details>`).join('') || '<p>Dazu steht hier nichts. Schreib unten auf, was dir fehlt.</p>';
  };
  const form = () => {
    const bug = draft.kind === 'Fehler';
    return `<div class="sides two" role="group" aria-label="Art">${['Idee', 'Fehler'].map((k) => `<button type="button" class="chip" data-h="kind" data-v="${k}" aria-pressed="${draft.kind === k}">${k}</button>`).join('')}</div>
      <label class="field"><span>Wo in der App?</span><select id="h-place" data-hd="place"><option value="">bitte wählen</option>${PLACES.map((p) => `<option${p === draft.place ? ' selected' : ''}>${p}</option>`).join('')}</select></label>
      <label class="field"><span>${bug ? 'Was hast du gemacht, und was ist passiert?' : 'Was fehlt dir, und wann?'}</span><textarea id="h-what" data-hd="what" rows="4" maxlength="1500">${safe(draft.what)}</textarea></label>
      <label class="field"><span>${bug ? 'Was hättest du erwartet?' : 'Wie sollte es sein?'}</span><textarea id="h-want" data-hd="want" rows="3" maxlength="1500">${safe(draft.want)}</textarea></label>
      <p class="hint">Auf dem Zettel steht nur, was du hier schreibst, dazu die Version der App${bug ? ' und dein Browser' : ''}. Nimm erfundene Beträge und Namen.</p>
      <p id="h-note" class="error" role="alert"${note ? '' : ' hidden'}>${safe(note)}</p>
      <button type="button" class="primary" data-h="send">Zettel weitergeben</button>`;
  };
  const view = () => { if (!topics && !failed) load(); return `<input class="search" id="h-q" type="search" value="${safe(q)}" placeholder="Hilfe durchsuchen" aria-label="Hilfe durchsuchen"><button type="button" class="text" data-h="jump">Idee oder Fehler aufschreiben</button><div id="h-list">${list()}</div>
      <div class="tear"></div><h3 id="idee">Idee oder Fehler?</h3><p class="hint">Schreib es auf und gib den Zettel an den weiter, der dir Kassensturz gezeigt hat.</p><div id="h-form">${form()}</div>`; };
  const letter = () => {
    const bug = draft.kind === 'Fehler';
    return [`Kassensturz: ${draft.kind}`, draft.place && `Wo: ${draft.place}`, `${bug ? 'Was passiert' : 'Was fehlt'}: ${draft.what.trim()}`, draft.want.trim() && `${bug ? 'Erwartet' : 'So sollte es sein'}: ${draft.want.trim()}`, `Version: ${CONFIG.version}${bug ? `\nBrowser: ${navigator.userAgent}` : ''}`].filter(Boolean).join('\n\n');
  };
  const say = (text, bad = true) => { note = bad ? text : ''; const el = document.getElementById('h-note'); if (el) { el.textContent = text; el.className = bad ? 'error' : 'strong'; el.hidden = !text; } };
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };
  const send = async () => {
    if (!draft.what.trim()) { say('Beschreib kurz, worum es geht.'); return document.getElementById('h-what').focus(); }
    const text = letter();
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ text }); return say('Weitergegeben. Danke!', false); } catch (e) { if (e.name === 'AbortError') return; } }
    if (await copy(text)) say('Kopiert. Füg den Zettel jetzt in eine Nachricht ein.', false); else say('Kopieren geht hier nicht.');
  };
  document.addEventListener('input', (e) => {
    if (e.target.id === 'h-q') { q = e.target.value; document.getElementById('h-list').innerHTML = list(); }
    else if (e.target.dataset.hd) { draft[e.target.dataset.hd] = e.target.value; say(''); }
  });
  document.addEventListener('toggle', (e) => { const id = e.target.dataset && e.target.dataset.help; if (id && !q.trim()) { if (e.target.open) open.add(id); else open.delete(id); } }, true);
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-h]');
    if (!b) return;
    if (b.dataset.h === 'kind') { draft.kind = b.dataset.v; note = ''; document.getElementById('h-form').innerHTML = form(); document.querySelector(`[data-h="kind"][data-v="${draft.kind}"]`).focus(); }
    if (b.dataset.h === 'jump') document.getElementById('idee').scrollIntoView();
    if (b.dataset.h === 'send') send();
    if (b.dataset.h === 'claude') b.textContent = await copy(document.getElementById('claude-text').textContent.trim()) ? 'Kopiert' : 'Bitte von Hand markieren';
  });
  // Eigene Seite hilfe.html: läuft auch ohne Anmeldung
  const root = document.getElementById('help-root');
  if (root) { topics = read(document); if (topics.some((t) => '#' + t.id === location.hash)) open.add(location.hash.slice(1)); root.innerHTML = '<h1>Hilfe und Ideen</h1>' + view(); const at = document.querySelector(`[data-help="${[...open][0]}"]`); if (at) at.scrollIntoView(); }
  return { view, start: (topic, fn) => { redraw = fn; q = ''; note = ''; open.clear(); if (topic) open.add(topic); failed = false; } };
})();
