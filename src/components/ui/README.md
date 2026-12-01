# UI-Baukasten

Alles aus `@/components/ui` importieren. Nie Klassen aus Boards nachbauen, wenn es hier einen Baustein gibt. Kurzform der Props; Details stehen in den Typen.

## Grundregeln

- **Provider:** Bausteine lesen Texte per `useTranslations("global")`. Über ihnen muss `NextIntlClientProvider` stehen (Layout von `(admin)` und `(entry)`).
- **Texte:** Fachtexte kommen als Props, Generisches (Abbrechen, Kopieren, Urteile, Fehlerhilfe) aus `global`. Die Default-Texte sind überschreibbar.
- **`className`** geht auf das äußere Element, nur für Breiten und Abstände (`w-180`). `cn` merged keine Konflikte: nichts überschreiben, was der Baustein schon setzt.
- **Beispieldaten** aus den Boards nie übernehmen.
- **Ablauf-Bausteine** (`ProcessChain`, `DeviceCodeFlow`, `SecretOnce`, `ResultReceipt`) liefern nur den Inhalt. Das `Pane` drumherum setzt der Screen.
- **Statische Props** (`defaultCopied`, `defaultAcknowledged`, `defaultTyped`, `focused`, `expiresIn`, `nextIn`) sind für die Nachstellung. In Screens die echten Werte nutzen.

```tsx
<Page>
  <PageHeader title="…" breadcrumbs={[{ label: "…", href: "…" }]} description="…" actions={<Button>…</Button>} />
  <Pane title="…" description="…" actions={…}>
    <Stack>
      <Field label="…" required hint="…" error={fehler}><TextInput mono value={v} onChange={…} /></Field>
      <Row><Button variant="primary">Speichern</Button><Hint>…</Hint></Row>
    </Stack>
  </Pane>
</Page>
```

Boards: **F** muster-felder, **A** muster-absicherung, **S** muster-status, **V** muster-vorgaenge.

## Aufbau

| Baustein | Props | Board |
|---|---|---|
| `Page` | Spalte `gap-32` im `main`, volle Breite | alle Screens |
| `PageHeader` | `title`, `breadcrumbs`, `eyebrow`, `situation` (Lage-Zeile), `description`, `actions`, `meta` (Faktenzeile unter dem Titel), `size` 34/44 | plugins; F, A, S, V (44) |
| `Breadcrumbs` | `items: {label, href?}[]`; der letzte Eintrag ist die aktuelle Seite und nie ein Link (`aria-current="page"`) | plugins |
| `SectionHeader` | `title`, `description` | S, V |
| `Pane` | `title`, `description`, `actions`, `tone` ok/warn/down, `pad` 10/14/16/18/20, `gap` 6/8/10/12/16, `flush` (Tabellen, Trace; Kopf dann 14) | überall |
| `Card` | Kachel auf `surface`, `article` | plugins |
| `Callout` | `title`, Kinder; Anleitung auf `surface` | plugin-installation |
| `Stack` | `gap` (Standard 12), Spalte. Im Pane immer drumherum | überall |
| `Row` | `gap`, `justify` start/between, `align` center/end; umbrechend | überall |
| `Spacer`, `Divider` | Rest der Zeile füllen; `h-1 bg-line` | plugins; V |
| `Hint`, `Prose`, `Lit` | 13 px meta; Fließtext 14 px; belichteter Wert im Satz | überall |
| `Tabs` | `items: {value, label, count?, href?, disabled?}[]`, `value`, `onChange`, `aria-label`. Pfeiltasten, Home, End | llm-zugang, mcp-server |
| `Segmented` | `options: {value, label, count?, disabled?}[]`, `value`, `onChange`, `aria-label`, `fill?` | F, plugins |

## Aktionen

| Baustein | Props | Board |
|---|---|---|
| `Button` | `variant` primary/secondary/ghost/danger, `size` 40/32, `icon`, `iconRight`, `href`, `external`, `loading`, `disabled`. Standard secondary, 40. `loading` sperrt nur: keine Spinner | überall |
| `IconButton` | `icon`, `label` (Pflicht), `size` 32/26, `active` | S, F |
| `TextLink` | `href` oder `onClick`, `icon` (rechts, 13 px), `external` | S, V, F |
| `Menu` | `items: {label, icon?, onSelect?, href?, danger?, disabled?}[]`, `label`, `icon`. Der `dots`-Knopf in Zeilen; Tastatur | orchestratoren (Knopf, Liste abgeleitet) |
| `LoadMore` | `onClick`, `loading`, `label`. Es gibt keine Seitenzahlen | nachweise |

## Felder

| Baustein | Props | Board |
|---|---|---|
| `Field` | `label`, `required`, `qualifier`, `aside`, `hint`, `error`, `id`. Verdrahtet id, `aria-describedby`, `aria-invalid` mit dem Kind. `label=""` hält die leere Zeile mancher Reihen | F |
| `TextInput` | Input-Props, `mono`, `icon`, `trailing`, `invalid`, `className` (Breite am Rahmen) | F |
| `SearchInput` | `label` (Pflicht), Input-Props, `className` (`w-300`) | plugins |
| `TextArea` | Textarea-Props, `mono`, `rows`, `editor` (Fläche wie `Pre`, 240 hoch) | F |
| `Select` | `value`, `onChange`, `options: {value, label, text?, mono?, description?, disabled?}[]`, `placeholder`, `searchable`, `disabled`, `invalid`, `aria-label`, `className`. Tastatur, Type-ahead, läuft auch in Panes und Modals | F |
| `SecretInput` | wie `TextInput`, `stored`, `storedLabel`. Nie einen Wert zurücklesen; leer lassen heißt behalten | F |
| `Checkbox` | Input-Props, `label`, `description`, `indeterminate` | A |
| `RadioGroup`, `Radio` | Gruppe: `label`, `value`, `onChange`, `gap` 10/8. Radio: `value`, `label`, `description`, `disabled` | pflege |
| `Switch` | `checked`, `onChange`, `label`, `description`, `disabled` | F |
| `AxisSlider` | `label`, `low`, `high`, `value`, `onChange`, `origin` (50), `warn`, `flag`. Maus, Tastatur | F |
| `BeamSlider` | `label`, `value`, `onChange`, `min`, `max`, `step`, `valueText`. Ohne Neutralpunkt | abgeleitet |
| `AxisMeter` | `label`, `value`, `origin`, `warn`. Nur Anzeige | orchestrator-charakter |
| `DropZone` | `label`, `hint`, `accept`, `onFile`, `disabled` | F |
| `InheritedValue` | in `Field.aside`: `source` default/store/override, `label`, `onReset`, `resetLabel`. Zurücksetzen heißt erben, nicht leeren | S |

## Status und Werte

| Baustein | Props | Board |
|---|---|---|
| `Status` | `tone` ok/warn/down/neutral/rest, `size` 12/13/15. Nie ein Badge | S |
| `StatusSign` | `tone` ok/warn/down. Das 6-px-Zeichen allein | S |
| `ScanVerdict` | `verdict` (Core-Werte: `no_signals`, `flagged`, `high_risk`, `scan_failed`, `too_large_to_scan`, `pending`, `not_yet_scanned`), `acknowledged`, `stale` | S |
| `ScanAcknowledge` | `verdict`, `acknowledged`, `onAcknowledge`, `busy`. Zwei Schritte | S |
| `canAcknowledge`, `isReleaseBlocked` | Regeln fail-closed für die Freigabe. `SCAN_VERDICTS` listet alle | Katalog |
| `Code`, `Mono` | `size` 11/12/13, `color` ink/text/meta. IDs, Slugs, Hashes, Cron | S, V, F |
| `Pre` | Editor-Fläche, in beiden Themes dunkel | S |
| `CopyValue` | `value`, `label`, `display`. Wert mit 26-px-Kopierknopf für Zellen | api-keys |
| `CopyButton` | `value`, `size`, `label`, `onCopied`. Bestätigt im Knopf | V |
| `useCopy`, `CopyResult` | `useCopy(value, resetMs)` gibt `{state, copy}`; Anzeige „kopiert“ oder Hinweis zum Kopieren von Hand | A |
| `Keycap` | Taste, `⌘K` | befehl |
| `Counter` | Zähler als Pille, nur für Zahlen, die Aufmerksamkeit brauchen | Navigation |
| `Monogram` | `size` 28/30/36/40/52. Initialen, immer eckig | plugins, konto |
| `Metric` | `size` 22/24/28/32. Große leichte Zahl | V, dashboard |
| `Fact`, `FactGrid` | `label`, Wert; `columns` 2/3/4 | A, plattform |
| `KeyValueRow` | `label`, Wert | nachweise |
| `ListRow` | `leading`, `title`, `subtitle`, `trailing` | konto |

## Tabellen

Aufbau: `<Pane flush title="…"><TableScroll><Table><thead><tr><Th/></tr></thead><tbody><Tr><Td/></Tr></tbody></Table></TableScroll></Pane>`

| Baustein | Props | Board |
|---|---|---|
| `TableScroll` | `vertical` + `className="max-h-230"` für feste Höhe. Bringt die Scroll-Schatten | S |
| `Table` | `rowHeight` 44/52, `stickyHead`; `className` für `min-w-860` | S, plugin-Tabellen |
| `Th` | `align`, `className` für Breiten (`w-200`) | S |
| `Td` | `strong` (erste Spalte), `align` | S |
| `Tr` | `selected` (Licht), `muted` (`opacity-[.55]`), `onClick`, `detail` (klappt immer direkt unter der Zeile auf, animiert, über alle Spalten). Einfache Zeilen dürfen `<tr>` sein | orchestratoren |
| `TableSkeletonRows` | `rows`, `columns`. In `tbody` | abgeleitet |

## Warten

Skeleton, wo die Form bekannt ist. Agent-Punkt nur, wo idaria denkt. Technische Jobs: Kette mit Strahl. Kein Spinner.

| Baustein | Props | Board |
|---|---|---|
| `Skeleton` | `height`, `width` | plugin-installation |
| `SkeletonLines` | Titel und zwei Zeilen für Kacheln | plugin-installation |
| `ProgressBeam` | `label`, `value` 0..100; ohne `value` unbestimmt | abgeleitet |
| `BusyNotice` | `label`; Text über dem unbestimmten Strahl, für Jobs ohne messbaren Fortschritt | abgeleitet |
| `WizardSteps` | `steps: {label, meta?, state}[]`, `state` done/current/failed/pending | plugin-installation, V |
| `VerticalSteps` | wie `WizardSteps` | update, dashboard |
| `ProcessChain` | `steps` (zusätzlich `startedAt` für „seit 0:14“), `retry: {attempt, max, nextAt?, nextIn?, reason?}`, `log: {time, step, status: {tone, label}, note?}[]` | V |
| `ProcessParked` | `title`, Kinder, `action` (Fortsetzen). Steht unter dem Pane mit der Kette | V |
| `AgentDot` | `size` 22/18, `thinking`, `label` | V, debug-chat |
| `AgentRail` | `rows`, `active` (-1 bis `rows.length`), `thinking`. 24-px-Rinne, die Spur zeigt Erledigtes | Design-System |
| `TraceRow` | `depth` 0/1/2, `size` 13/12, `name`, `summary`, `status: {tone, label?}`, `durationMs` (über 30 s amber), `defaultOpen`, Kinder. Im `Pane flush` | V |
| `useNow`, `formatClock` | Sekundentakt ohne Hydration-Fehler; `m:ss` | V |

## Rückfragen und Rückmeldungen

Nie eigene Dialoge. Die Stufe richtet sich danach, was verloren geht.

| Baustein | Props | Board |
|---|---|---|
| `ConfirmAction` | `level` 0–3, `trigger: ({start, busy}) => …`, `onConfirm` (Promise; Fehler bleibt im Dialog), `title`, `tone`, Kinder, `confirmLabel`, `cancelLabel`, `confirmVariant` danger/primary, `acknowledgeLabel` (ab 2), `typeValue` und `typeLabel` (3), `doneMessage` und `onUndo` (0), `width` | A |
| `ConfirmPanel` | gleiche Inhalte, `level` 1–3, ohne Modal, im Seitenfluss | A |
| `ConfirmDialog` | gleiche Inhalte, `level` 1–3, gesteuert über `open`, `onConfirm`, `onCancel`, `busy`, `error`. Für Rückfragen, die der Code stellt (z. B. nach einer Ablehnung des Servers), nicht ein Knopf. Fachliche Anwendung: `useBroadReachConfirm` in `src/features/agents/shared/broad-reach.tsx` | A |
| Kostenwarnung | `ConfirmAction level={1} confirmVariant="primary"` mit `FactGrid` und `Hint` | A |
| `Modal` | `open`, `onClose` (Escape; weglassen sperrt), `title`, `tone`, `description`, `footer`, `width` 320/420/440/520/620/640, `top` 56/72, Kinder. Fokusfalle, Fokus zurück | plugin-installation |
| `ModalPanel` | Fläche ohne Verhalten | A |
| `UndoToast` | `message`, `onUndo`, `undoLabel`, `onExpire`, `duration` (0 = bleibt), `floating` | A |
| `PageNotice` | `tone` down/warn/info, `title`, Kinder, `actions`, `onDismiss`, `dismissLabel`. `down` ist nie ausblendbar | S |
| `PageNotices` | Stapel mehrerer Hinweise | S |
| `InlineNotice` | wie `PageNotice`, `icon` ersetzt das Ton-Symbol, im Inhalt | F, A, V |
| `ErrorBlock` | `error` (`ApiError` oder beliebig; `code` wählt den Text aus `error_help`), `title` (legt ein Pane mit `down`-Zeichen an), `what`, `todo`, `action: {label, href?, onClick?}`, `onRetry`, `helpHref`, `details`, `supportId` | S |
| `DegradedSection` | `title`, `reason`, `onRetry`, `retryLabel`, `label`. Quelle ausgefallen: nicht „leer“ | S |
| `NotAvailable` | „Status nicht verfügbar“ für einen einzelnen Wert | S |
| `EmptyState` | `title`, `message`, `hint`, `action`. Kein Fehler | S |
| `ResultReceipt` | `label`, `applied`, `skipped`, `failed`, `reasons: {count, code}[]`, `note`, `action` | V |
| `SecretOnce` | `value`, `message`, `confirmLabel`, `onConfirm`, `blockedHint`, `compact` (Wert 14 px, kleiner Knopf). Im `Pane tone="ok"`. Den Wert nach `onConfirm` verwerfen | A |
| `DeviceCodeFlow` | `message`, `code`, `verificationUrl`, `verificationLabel`, `expiresAt`, `onPoll`, `pollIntervalMs`, `onSettled`, `state`, `footnote`. Fragt selbst ab, bis ein Endzustand kommt | V |
| `DeviceCodeStatus` | `state`, `label`. `DEVICE_CODE_STATES` listet die fünf Zustände | V |

## Licht

| Baustein | Props | Board |
|---|---|---|
| `Cone` | `variant` page/tall/panel. Eltern `relative`, Inhalt darüber auch `relative`. Nur Anmeldung, Ersteinrichtung, leere Bereiche; nie hinter Listen oder Formularen | login, setup, fehlerseiten, main |
| `Icon`, `Mark` | `name`, `size`; Logo-Zeichen | überall |

Prüfseiten im Dev-Server: `/design-kit/muster-felder`, `muster-absicherung`, `muster-status`, `muster-vorgaenge` (Nachstellung), `/design-kit/verhalten` (alle interaktiven Bausteine).
