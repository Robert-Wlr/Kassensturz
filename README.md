# Kassensturz

Was bleibt im Monat, wenn alles Feste durch ist? Kassensturz ist eine Web-App für regelmäßige Zahlungen: Einkünfte, Fixkosten, Abos und Ansparungen. Kein Kassenbuch für jeden Einkauf.

https://robert-wlr.github.io/Kassensturz/ · [Alles auf einen Blick](https://robert-wlr.github.io/Kassensturz/about.html) · [Hilfe](https://robert-wlr.github.io/Kassensturz/hilfe.html)

- **Monatsbon:** Jahreszahlungen stehen im Monat der Abbuchung oder werden auf Wunsch verteilt. Eigene Rhythmen wie „alle 6 Wochen“ gehen auch.
- **Abowächter:** Kündigungsfristen, Probezeiten, Preiserhöhungen und „Nutzt du das noch?“
- **Erinnerungen:** Kündigungsfristen in Google Kalender oder eine andere Kalender-App eintragen, auf Wunsch zusätzlich per Mail
- **Eigene Kategorien:** hinzufügen, umbenennen, löschen
- **Gemeinsame Kosten:** Personen anlegen, anhaken, was sie mittragen, und pro Person eine einzige Summe bekommen. Gleichmäßig, mit festen Beträgen oder in Prozent. Rechnungen, die jemand anderes bezahlt, werden verrechnet.
- **Geschäftlich (freiwillig):** Einnahmen und Ausgaben von Nebenprojekten getrennt vom privaten Geld. Eigener Abschnitt auf dem Bon, Monatsansicht mit einzelnen Buchungen, eigene Ansicht im Rückblick, Export als Excel. Beim Einlesen erkennt die App sie an deinen Namen und Stichworten, schlägt Passendes vor und lernt mit. Keine Buchhaltung und keine Steuerberechnung.
- **Zählt nicht mit:** Umbuchungen zwischen eigenen Konten und geparktes Geld lassen sich beim Einlesen aus allen Summen herausnehmen, auf Wunsch künftig von selbst
- **Was wäre, wenn:** Posten wegdenken und sehen, was mehr übrig bliebe
- **Bankdatei einlesen:** CSV oder Excel. Die App erkennt regelmäßige Zahlungen, schlägt sie vor und merkt sich, was Ansparungen sind. Der Betreff wird gekürzt angezeigt und hilft, mehrere Zahlungen an denselben Empfänger zu trennen. Kennt die App die Spalten deiner Bank nicht, ordnest du sie einmal zu. Das merkt sie sich pro Bank, auch auf deinen anderen Geräten.
- **Rückblick:** Was pro Monat und Jahr wirklich übrig blieb. Was andere dir für geteilte Kosten überweisen, senkt deine Ausgaben und zählt nicht als Einkunft.
- **Hell und dunkel:** folgt dem Gerät oder wird in den Einstellungen fest gewählt
- **Austausch mit [Abostapel](https://github.com/Robert-Wlr/Abostapel)** in beide Richtungen

## Datenschutz

- Alles wird im Browser gerechnet. Es gibt keinen Server, keine Statistik und keine fremden Schriften.
- Gespeichert wird nur verschlüsselt (AES-256-GCM). Der Schlüssel hängt am Passwort (PBKDF2, 600.000 Runden), am Ersatzschlüssel und auf Wunsch am Passkey des Geräts.
- Aus Bankdateien bleiben nur angenommene Posten, Monatssummen und gemerkte Empfängernamen. Die Buchungen selbst werden nicht gespeichert, außer du markierst sie als geschäftlich. Damit beim Ergänzen nichts doppelt zählt, merkt sich die App pro Buchung eine kurze Prüfziffer, ebenso für Buchungen, die nicht mitzählen. Alles davon liegt verschlüsselt im Tresor.
- In Dropbox liegt nur die verschlüsselte Datei `Kassensturz.json`. Verbindungen nach außen gibt es nur zu Dropbox und, wenn du die Mail-Erinnerung einrichtest, zu deinem eigenen Google-Skript. Das bekommt nur Name, Preis und Frist der angehakten Posten, unverschlüsselt.
- Unverschlüsselt sind nur Dateien, die du selbst als Excel oder für Abostapel speicherst.
- Ohne Passwort, Ersatzschlüssel und Passkey sind die Daten verloren.

## Dropbox einrichten

1. https://www.dropbox.com/developers/apps → **Create app** → **Scoped access** → **App folder**
2. **Permissions:** `files.content.write` und `files.content.read` anhaken, **Submit**
3. **Settings → Redirect URIs:** `https://robert-wlr.github.io/Kassensturz/` eintragen, **Add**
4. Den **App key** in `config.js` eintragen. Das App secret wird nicht gebraucht.

## Abmelden

Der Knopf oben rechts speichert offene Eingaben auf Wunsch, liest den Speicherstand zur Kontrolle nach, gleicht mit Dropbox ab und verschließt dann alles. Klappt etwas davon nicht, bleibst du angemeldet und entscheidest selbst.

## Mehrere Geräte

Auf dem neuen Gerät **Aus Dropbox laden** wählen, anmelden, Passwort eingeben. Abgeglichen wird beim Entsperren, beim Zurückkehren, nach jeder Änderung und alle 20 Sekunden, solange die App offen ist. Änderungen an verschiedenen Einträgen werden zusammengeführt. Nur wenn derselbe Eintrag auf zwei Geräten verschieden geändert wurde, fragt die App nach. Der Passkey gilt pro Gerät.

## Neue Version hochladen

Ändert sich die Bedienung, auch `hilfe.html` anpassen. Die App zeigt genau diesen Text an.

In `sw.js` die Nummer bei `CACHE` erhöhen, sonst zeigen installierte Apps zunächst die alte Version.

Schrift: JetBrains Mono (SIL Open Font License, siehe `fonts/OFL.txt`)
