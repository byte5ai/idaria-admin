"use client";

import {
  Button,
  Code,
  DegradedSection,
  EmptyState,
  ErrorBlock,
  Field,
  Icon,
  InheritedValue,
  PageHeader,
  PageNotice,
  PageNotices,
  Pane,
  Row,
  ScanVerdict,
  type ScanVerdictValue,
  SectionHeader,
  Stack,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  Td,
  TextInput,
  TextLink,
  Th,
} from "@/components/ui";

const noop = () => undefined;

const TONES: [string, StatusTone, string, string][] = [
  ["ok", "ok", "verbunden", "geprüft, verifiziert, verbunden, aktiv, intakt"],
  [
    "warn",
    "warn",
    "maskiert",
    "Achtung, maskiert, Konfiguration erforderlich, wartet, veraltet",
  ],
  [
    "down",
    "down",
    "blockiert",
    "Fehler, nicht erreichbar, abgelehnt, Kettenbruch, fehlgeschlagen",
  ],
  [
    "neutral",
    "neutral",
    "installiert",
    "Zustand ohne Wertung, auch „keine Signale“",
  ],
  [
    "ruht",
    "rest",
    "deaktiviert",
    "aus, pausiert, nie gelaufen, nicht installiert",
  ],
];

const VERDICTS: [string, ScanVerdictValue, string][] = [
  ["no_signals", "no_signals", "Der Scan fand nichts. Wir sagen nie „sicher“."],
  ["flagged", "flagged", "Signale, kein Beweis. Freigabe nach Quittung."],
  [
    "high_risk",
    "high_risk",
    "Nur mit Quittung freigebbar. Entziehen geht immer.",
  ],
  ["scan_failed", "scan_failed", "Wie hohes Risiko behandelt (fail-closed)."],
  ["too_large", "too_large_to_scan", "Ohne Quittung nicht freigebbar."],
  ["pending", "pending", "Kein Spinner. Die Zeile wartet."],
  ["not_scanned", "not_yet_scanned", "Freigabe gesperrt."],
];

const TURNS: [string, string, string, string, string, string, boolean][] = [
  ["turn_9c1e…a04", "10:41:07", "teams", "claude-opus-5", "7", "3", false],
  ["turn_77d2…e19", "10:12:55", "web", "claude-sonnet-5", "2", "1", true],
  ["turn_41f0…c3b", "09:58:12", "telegram", "gpt-5", "0", "0", false],
];

const AUDIT = [
  ["03.11. 10:40:12", "mara.koehler", "plugin.privacy_change"],
  ["03.11. 10:39:12", "mara.koehler", "plugin.grants_change"],
  ["03.11. 10:38:12", "jonas.weber", "plugin.install"],
  ["03.11. 10:37:12", "System", "plugin.install"],
  ["03.11. 10:36:12", "ops", "plugin.uninstall"],
  ["03.11. 10:35:12", "mara.koehler", "api_key.create"],
  ["03.11. 10:34:12", "jonas.weber", "channel.binding_change"],
  ["03.11. 10:33:12", "ops", "user.update"],
];

export function MusterStatus() {
  return (
    <div className="flex min-h-2430 w-1440 flex-col gap-40 bg-ground px-72 py-64">
      <PageHeader
        size={44}
        eyebrow="Funktionsmuster · Anhang A"
        title="Status, Urteile, Fehler"
      />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-40">
        <Stack gap={16}>
          <SectionHeader
            title="Status ist ein Wort"
            description="Ein 6-px-Zeichen in der Statusfarbe, dahinter ein kurzes Wort. Keine Badges, keine farbigen Flächen."
          />
          <Pane flush>
            <TableScroll>
              <Table>
                <thead>
                  <tr>
                    <Th className="w-90">Ton</Th>
                    <Th className="w-200">Zeichen und Wort</Th>
                    <Th>Gilt für</Th>
                  </tr>
                </thead>
                <tbody>
                  {TONES.map(([name, tone, word, rule]) => (
                    <tr key={name}>
                      <Td strong>{name}</Td>
                      <Td>
                        <Status tone={tone}>{word}</Status>
                      </Td>
                      <Td>{rule}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableScroll>
          </Pane>

          <SectionHeader
            title="Sicherheitsurteile"
            description="Gilt für Skills, MCP-Tools und Plugins. Die Quittung ist an den Inhalt gebunden und verfällt, sobald er sich ändert."
          />
          <Pane flush>
            <Stack gap={8}>
              <TableScroll>
                <Table>
                  <thead>
                    <tr>
                      <Th className="w-130">Urteil</Th>
                      <Th className="w-200">Darstellung</Th>
                      <Th>Regel</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {VERDICTS.map(([code, verdict, rule]) => (
                      <tr key={code}>
                        <Td strong>
                          <Code>{code}</Code>
                        </Td>
                        <Td>
                          <ScanVerdict verdict={verdict} />
                        </Td>
                        <Td>{rule}</Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </TableScroll>
              <div className="px-14 pt-4 pb-14">
                <Row>
                  <Button size={32}>Risiko quittieren</Button>
                  <Icon name="arrow-right" size={14} className="text-dim" />
                  <Button size={32} variant="danger">
                    Wirklich quittieren
                  </Button>
                  <Icon name="arrow-right" size={14} className="text-dim" />
                  <ScanVerdict verdict="high_risk" acknowledged />
                </Row>
              </div>
            </Stack>
          </Pane>
        </Stack>

        <Stack gap={16}>
          <SectionHeader
            title="Hinweise oben auf der Seite"
            description="Nur der schwerste Plattformzustand. Ausblendbar ist nur, was nicht dringend ist."
          />
          <PageNotices>
            <PageNotice
              tone="down"
              title="Die Datenbank ist nicht erreichbar."
              actions={<Button size={32}>Plattform ansehen</Button>}
            >
              Postgres antwortet nicht. Gedächtnis und Audit sind bis dahin aus.
            </PageNotice>
            <PageNotice
              tone="warn"
              title="Der Privacy Shield ist aus."
              actions={<Button size={32}>Privacy Guard öffnen</Button>}
            >
              Der Privacy Guard ist installiert, läuft aber nicht.
              Tool-Ergebnisse gehen unmaskiert ans Modell.
            </PageNotice>
            <PageNotice
              tone="warn"
              title="Entwicklungs-Master-Key in Verwendung"
              onDismiss={noop}
              actions={
                <TextLink href="#" icon="arrow-right">
                  Anleitung
                </TextLink>
              }
            >
              VAULT_KEY fehlt, der Tresor nutzt eine Dev-Datei. Für Produktion
              aus der Umgebung setzen.
            </PageNotice>
            <PageNotice
              tone="info"
              title="12 Felder warten auf deine Entscheidung"
              actions={
                <TextLink href="#" icon="arrow-right">
                  Zur Feldklassifizierung
                </TextLink>
              }
            >
              3 Auto-Freigaben wurden widerrufen.
            </PageNotice>
          </PageNotices>

          <SectionHeader
            title="Fehler mit Code"
            description="Was passiert ist, was du tun kannst, wohin. Die Rohmeldung nur eingeklappt."
          />
          <ErrorBlock
            title="LLM-Zugang"
            what="Der Anthropic-Key wurde abgelehnt."
            todo="Orchestratoren auf diesem Provider antworten nicht. Trag einen neuen Key ein oder ordne einen anderen Provider zu."
            action={{ label: "Zum LLM-Zugang", onClick: noop }}
            helpHref="#"
            details="providers.key_rejected · HTTP 401 authentication_error: invalid x-api-key"
            supportId="7f3c-91ab-e204"
          />

          <SectionHeader title="Degradiert ist nicht leer" />
          <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-16">
            <DegradedSection
              title="MCP-Server"
              reason="Abfrage nach 10 s abgebrochen. Die übrigen Werte sind aktuell."
              onRetry={noop}
            />
            <EmptyState
              title="Orchestratoren"
              message="Noch keine"
              hint="Das ist kein Fehler. Leg den ersten an, sobald ein LLM-Zugang steht."
              action={
                <TextLink href="#" icon="plus">
                  Orchestrator anlegen
                </TextLink>
              }
            />
          </div>

          <SectionHeader
            title="Tabellen, die scrollen"
            description="Reicht Inhalt über den Container hinaus, nach rechts oder nach unten, erscheint an jeder Kante, in die noch gescrollt werden kann, ein Schatten. Am Ende verschwindet er. Ein klebender Tabellenkopf wirft den oberen Schatten."
          />
          <div className="max-w-520">
            <Pane
              flush
              title="Breiter als der Container"
              description="860 px Inhalt in 520 px"
            >
              <TableScroll>
                <Table className="min-w-860">
                  <thead>
                    <tr>
                      <Th>Turn</Th>
                      <Th>Zeit</Th>
                      <Th>Kanal</Th>
                      <Th>Modell</Th>
                      <Th>Maskiert</Th>
                      <Th>Interniert</Th>
                      <Th>Schwere</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {TURNS.map(
                      ([turn, time, channel, model, masked, held, bypass]) => (
                        <tr key={turn}>
                          <Td strong>
                            <Code>{turn}</Code>
                          </Td>
                          <Td>
                            <Code color="text">{time}</Code>
                          </Td>
                          <Td>{channel}</Td>
                          <Td>{model}</Td>
                          <Td>{masked}</Td>
                          <Td>{held}</Td>
                          <Td>
                            {bypass ? (
                              <Status tone="warn">Bypass</Status>
                            ) : (
                              <Status tone="neutral">normal</Status>
                            )}
                          </Td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </Table>
              </TableScroll>
            </Pane>
          </div>
          <Pane
            flush
            title="Feste Höhe"
            description="Scrollt nach unten, Kopf bleibt stehen, Schatten unter dem Kopf und am unteren Rand"
          >
            <TableScroll vertical className="max-h-230">
              <Table stickyHead>
                <thead>
                  <tr>
                    <Th>Zeit</Th>
                    <Th>Akteur</Th>
                    <Th>Aktion</Th>
                  </tr>
                </thead>
                <tbody>
                  {AUDIT.map(([time, actor, action]) => (
                    <tr key={time}>
                      <Td strong>
                        <Code>{time}</Code>
                      </Td>
                      <Td>{actor}</Td>
                      <Td>
                        <Code color="text">{action}</Code>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableScroll>
          </Pane>

          <SectionHeader
            title="Woher ein Wert kommt"
            description="Zurücksetzen heißt „auf den geerbten Wert“, nicht „leeren“."
          />
          <Pane>
            <Stack gap={16}>
              <Field
                label="Anzeigename"
                aside={<InheritedValue source="override" onReset={noop} />}
              >
                <TextInput defaultValue="Vertriebsassistent" />
              </Field>
              <Field
                label="Antwortumfang"
                aside={<InheritedValue source="default" />}
                hint="Leer heißt: erbt den Installationsstandard."
              >
                <TextInput placeholder="Standard" />
              </Field>
              <Field
                label="Basis-URL"
                aside={<InheritedValue source="store" />}
              >
                <TextInput mono defaultValue="https://odoo.byte5.de" />
              </Field>
            </Stack>
          </Pane>
        </Stack>
      </div>
    </div>
  );
}
