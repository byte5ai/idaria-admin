# idaria

Licht als Brand. idaria ist eine Blende zwischen deinen Daten und der KI: Alles ist dunkel, die KI sieht nur, worauf wir Licht fallen lassen. Dieses System gilt für die App idaria UI (Nacht und Tag) und für die Website idaria.ai (nur Nacht).

## Die Idee in einem Satz

**Licht zeigt, was zählt.** Was im Licht steht, ist gerade wichtig. Alles andere steht im Halbdunkel, sichtbar, aber zurückgenommen. Licht ist dabei kein Material: keine Glows, kein Glas, keine leuchtenden Ränder. Es wirkt nur über Helligkeit und Kontrast und kommt immer von rechts oben.

## Visuelle Grundlagen

### Der Raum
- Nachts ist der Raum `ground` fast schwarz. Was im Licht steht, wird `lit` und bekommt `ink`.
- Tagsüber ist der Raum `ground` hellgrau, nicht weiß. Was im Licht steht, wird reinweiß `lit` mit `ink`.
- In beiden Modi gilt: **im Licht heißt heller als die Umgebung.** Jede App-Komponente funktioniert in beiden Themes ohne Sonderfall.
- Die Website kennt nur den Nachtmodus und nutzt zusätzlich die `web-…`-Farben.

### Vier Lichtformen, jede mit genau einer Aufgabe
| Form | Aufgabe | Wo |
|---|---|---|
| **Kegel** | trägt eine Aussage. Fällt von rechts oben nach links unten, weiche Kanten, Quelle außerhalb des Bildes, oben nur ein weiches Glühen. Wo er eine Headline trifft, wird sie `ink`, außerhalb `dim`. | Website-Hero, CTA, leerer Canvas, Kaltstart, Onboarding. Nie hinter Listen, Tabellen oder Text. |
| **Strahl** | verbindet oder unterschreibt. Feine Linie von transparent zu `ink`, am Ende ein kleiner Punkt. | Footer-Signatur, Nav-Logo, Beam-Feld, Fortschritt, Regler, Verweis auf eine Zelle, Inspektor-Bindung |
| **Punkt** | ist idaria. Zeigt die eine Stelle, an der idaria gerade arbeitet. | Agent-Punkt in der App, Punkt im Logo |
| **Belichtung** | hebt Ergebnisse hervor, ohne Form: relevant in `ink`, der Rest in `dim`. | Tabellen, Listen, zweiteilige Headlines |

Kegel und Strahl erscheinen nie in derselben Szene.

### Farbe ist Status
Es gibt keine Akzentfarbe. Hervorhebung ist Licht. Farbe tragen nur drei Status:
- `status-success` (Cyan): geprüft, verifiziert, verbunden
- `status-warning` (Amber): Achtung, maskiert
- `status-danger` (Rot): Fehler, blockiert

Status ist **Text**, nicht Badge: ein kurzes Wort, davor ein 6-px-Zeichen in der Statusfarbe. Neutral und Info haben kein Zeichen.

Einzige Ausnahme sind Zeichnungen (Canvas der Agents): Dort trägt jede Kategorie eine eigene Farbe, `category-channel` (Grün), `category-agent` (Violett) und `category-system` (Pink). Sie färbt nur Kante, Zeichen, Ring und Linie einer Karte, nie eine Fläche und nie einen Status.

### Lichttemperatur
Statt Paletten gibt es drei Lichttemperaturen: `light-warm` (2700 K, Solutions, Entscheider), `light-neutral` (4500 K, Standard), `light-cool` (6500 K, Platform, Developers). In der App wählt der Nutzer sie wie einen Systemakzent. Sie färbt nur das Licht (Kegel, Lichtkanten), nie Text, Flächen oder Status.

### Schrift
Eine Familie: **Archivo** (variabel, `fonts/archivo-latin-variable.woff2`). **Gewicht folgt dem Licht:** große Überschriften leicht (300, Website-Hero bis 200), kleine kräftiger, UI-Text 400, Hervorhebung 500. Die Stimme von idaria, also Prosa des Agenten, ist `app-voice` (Light 17) und damit leiser als die UI. **Geist Mono** nur für Code, IDs und Zeitcodes, nie als Dekoration oder für Eyebrows. Zahlen immer `tabular-nums`.

### Form
- Radien nach Rolle: `radius-control` für Steuerelemente, `radius-panel` für Panes, `radius-card` und `radius-pill` auf der Website, `radius-editor` (2 px) für Editor-Flächen.
- Schatten nur am Tag, `shadow-lit`, nach links unten. Nachts entsteht Tiefe nur über `surface` und `lit`.
- Modals: Inhalt dahinter auf `opacity-backdrop`, kein Farbscrim, keine Unschärfe.
- Editor-Flächen sind hart und opak: Das Licht hört an der Kante des Werks auf.

### Bewegung
Eine Kurve für alles: `cubic-bezier(.22,1,.36,1)`. Neues taucht aus dem Halbdunkel auf („Verdichtung“: von `dim` zur Zielfarbe, 450 ms), statt einzublenden. Keine Spinner: Wo idaria arbeitet, steht der Agent-Punkt, wo die Form bekannt ist, ein Skeleton. `prefers-reduced-motion` macht aus jeder Bewegung einen Zustandswechsel.

## Der Agent-Punkt
Der Punkt im Logo ist idaria. In der App zeigt er genau die eine Stelle, an der idaria gerade arbeitet: in einer 24-px-Rinne links neben einer Liste läuft er von Zeile zu Zeile, seine Spur zeigt, was erledigt ist. Solange idaria rechnet, hat er einen weichen Halo. **Kein anderes Element darf ein gefüllter Punkt sein.** Die Auswahl des Nutzers ist Licht (`lit`), Desktop-Farben sind Quadrate, Wizard-Schritte haben Haken.

## Inhalt und Ton
- Klar und konkret, aktive Verben, Satzanfang groß, keine Füllwörter. Die App spricht Deutsch („Ansicht bauen“, „Erneut versuchen“), die Website Englisch.
- Buttons sagen, was passiert: „Umverteilung vorschlagen“, nicht „OK“.
- Fehler entschuldigen sich nicht, sie sagen, was passiert ist, was noch funktioniert und was du tun kannst: „ERP nicht erreichbar. Die übrigen Daten sind aktuell.“
- idaria spricht in der App als Stimme (`app-voice`): kurze Sätze, am Ende eine konkrete Frage, wenn eine Entscheidung nötig ist.
- Website-Headlines sind zweiteilig: Kontext in `dim`, Aussage in `ink` („Most agent platforms live in someone else's cloud. **idaria runs on yours.**“).

## Ikonografie
Strichsymbole auf einem 16-px-Raster, Strichstärke 1.5, runde Enden und Ecken, Farbe `text`, aktiv `ink`. Keine gefüllten Symbole, keine Emoji. Icon-Buttons 32 px mit `aria-label`; aktiv heißt: Fläche `lit` mit Rahmen `line`.

## Logo
Offenes „o“ mit runden Enden, Öffnung 64° nach links, darin der Punkt, daneben „madia“ (siehe `assets/Logos`). Die Öffnung ist die Blende, der Punkt das, was die KI sehen darf. Nie mit Verlauf auf dem Ring, nie farbig, nie mit Glow ohne Strahl.

## Was es nicht gibt
Akzentfarben, Paletten, Glows (außer dem Halo am rechnenden Agent-Punkt), Glas und Unschärfe, Verläufe als Stimmung, Partikel, Spinner, Status-Badges, Monospace als Dekoration, Schatten im Nachtmodus, reines Weiß als Text, Versalien-Eyebrows.

## Wenn etwas nicht beschrieben ist
Frag: Was ist hier im Licht, also wichtig? Das bekommt `lit` und `ink`. Was ist Hintergrund? `surface` und `text`. Was ist gerade nicht relevant? `dim`. Arbeitet idaria hier? Dann, und nur dann, der Punkt. Hat etwas einen Status? Text in der Statusfarbe.

## Weiterführend
Ausführliche Specs für die Umsetzung liegen in den Übergabepaketen: `idaria-ui-brand` (App: alle 24 Primitives, Traits, Host-Chrome, Agent-Präsenz) und `omadia-website-brand` (Website: Sektionen mit Texten, Hero-Shader, responsives Raster).
