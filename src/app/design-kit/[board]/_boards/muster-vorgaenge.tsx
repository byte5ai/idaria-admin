"use client";

import {
  AgentDot,
  Button,
  Code,
  DEVICE_CODE_STATES,
  DeviceCodeFlow,
  DeviceCodeStatus,
  Hint,
  Metric,
  PageHeader,
  Pane,
  ProcessChain,
  ProcessParked,
  ResultReceipt,
  Row,
  SectionHeader,
  Stack,
  TextLink,
  TraceRow,
} from "@/components/ui";

const ok = { tone: "ok" as const };

export function MusterVorgaenge() {
  return (
    <div className="flex min-h-1260 w-1440 flex-col gap-40 bg-ground px-72 py-64">
      <PageHeader
        size={44}
        eyebrow="Funktionsmuster · Anhang A"
        title="Vorgänge, die dauern"
      />
      <div className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-start gap-40">
        <Stack gap={16}>
          <SectionHeader
            title="Lange Vorgänge"
            description="Erledigte Schritte haben Haken. Der Strahl führt in den aktuellen Schritt. Geparkt ist kein Fehler."
          />
          <Pane
            title="Provisionierung · sales-bot"
            description="Technischer Job: Kette mit Strahl, kein Agent-Punkt"
            actions={
              <Button variant="ghost" size={32} icon="refresh">
                Aktualisieren
              </Button>
            }
          >
            <ProcessChain
              steps={[
                { label: "Entra-App", meta: "12:04:11", state: "done" },
                { label: "Azure-Bot", meta: "12:04:39", state: "done" },
                { label: "Paket", meta: "12:04:52", state: "done" },
                {
                  label: "Katalog-Upload",
                  meta: "seit 0:14",
                  state: "current",
                },
                { label: "Installation", state: "pending" },
              ]}
              retry={{
                attempt: 2,
                max: 5,
                nextIn: "0:42",
                reason: "warte auf Entra-Replikation",
              }}
              log={[
                {
                  time: "12:05:06",
                  step: "Katalog-Upload",
                  status: { tone: "warn", label: "wird wiederholt" },
                  note: "Entra-Replikation noch nicht sichtbar",
                },
                {
                  time: "12:04:52",
                  step: "Paket",
                  status: { tone: "neutral", label: "fertig" },
                  note: (
                    <Code color="text">teams-app-sales-bot.zip · 41 KB</Code>
                  ),
                },
                {
                  time: "12:04:39",
                  step: "Azure-Bot",
                  status: { tone: "neutral", label: "fertig" },
                },
              ]}
            />
          </Pane>
          <ProcessParked
            title="Geparkt: wartet auf die Teams-Anmeldung"
            action={<Button size={32}>Teams-Anmeldung öffnen</Button>}
          >
            Die Kette steht vor dem Katalog-Upload und setzt nach der Anmeldung
            dort fort. Nichts geht verloren.
          </ProcessParked>

          <SectionHeader
            title="Vorschau, Ausführen, Quittung"
            description="Erst kostenlose Zahlen, dann der Lauf, dann eine Quittung mit Gründen. Wo idaria selbst prüft, steht der Punkt."
          />
          <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-12">
            <Pane pad={16} gap={8}>
              <Stack>
                <Hint>1 · Vorschau, kostenlos</Hint>
                <Metric>38 Felder</Metric>
                <Hint>
                  31 bekanntes nicht-personenbezogenes Modell · 7 Schema-Prüfung
                </Hint>
                <Button variant="primary" size={32}>
                  38 Felder übernehmen
                </Button>
              </Stack>
            </Pane>
            <Pane pad={16} gap={8}>
              <Stack>
                <Hint>2 · Ausführen</Hint>
                <Row gap={8}>
                  <AgentDot />
                  <span className="text-15 text-ink">
                    prüft jedes Feld erneut …
                  </span>
                </Row>
                <Hint>
                  Server prüft vor dem Schreiben. Nichts anderes ist in dieser
                  Zeit sperrbar.
                </Hint>
              </Stack>
            </Pane>
            <Pane pad={16} gap={8}>
              <ResultReceipt
                label="3 · Quittung"
                applied="34 übernommen"
                skipped="4 übersprungen"
                reasons={[
                  { count: 2, code: "detector_hit" },
                  { count: 1, code: "stale" },
                  { count: 1, code: "conflict" },
                ]}
                action={
                  <TextLink href="#" icon="undo">
                    Letzte Sammelaktion rückgängig
                  </TextLink>
                }
              />
            </Pane>
          </div>
        </Stack>

        <Stack gap={16}>
          <SectionHeader
            title="Anmeldeflüsse"
            description="Code anzeigen, Countdown, selbstständig abfragen. Fünf Endzustände."
          />
          <Pane title="Externe Anmeldung per Code">
            <DeviceCodeFlow
              message="Öffne die Microsoft-Seite und gib diesen Code ein. Die Seite prüft selbst, ob du fertig bist."
              code="HQ7K-3MPD"
              verificationUrl="https://microsoft.com/devicelogin"
              verificationLabel="microsoft.com/devicelogin"
              expiresIn="13:42"
              statusRow={
                <Row gap={18}>
                  {DEVICE_CODE_STATES.map((state) => (
                    <DeviceCodeStatus key={state} state={state} />
                  ))}
                </Row>
              }
              footnote="Gleiche Form für GitHub (Problem melden), Teams-Tenant, ChatGPT-Abo und MCP-OAuth."
            />
          </Pane>

          <SectionHeader
            title="Trace"
            description="Iterationen, Tool-Aufrufe, Sub-Agents. Dauer über 30 s in Amber. Eingaben und Ausgaben auf Abruf."
          />
          <Pane
            flush
            title="Trace als Baum"
            description="Chat, Routinen-Läufe, Conductor, Builder"
          >
            <TraceRow
              defaultOpen
              name="Iteration 1"
              summary="2 Tool-Aufrufe"
              status={ok}
              durationMs={8400}
            >
              <TraceRow
                depth={1}
                name="query_odoo"
                summary='{"model":"crm.lead","domain":[["stage","=","won"]]}'
                status={ok}
                durationMs={1200}
              />
              <TraceRow
                defaultOpen
                depth={1}
                name="delegate · finance-agent"
                summary="Sub-Agent, 3 Aufrufe"
                status={ok}
                durationMs={6900}
              >
                <TraceRow
                  depth={2}
                  name="query_dataset"
                  summary="dataset: q3-budget"
                  status={ok}
                  durationMs={400}
                />
                <TraceRow
                  depth={2}
                  name="render_diagram"
                  summary="Bar-Chart · über 30 s"
                  status={ok}
                  durationMs={34200}
                />
                <TraceRow
                  depth={2}
                  name="book_meeting"
                  summary="calendar.forbidden"
                  status={{ tone: "down", label: "Fehler" }}
                  durationMs={800}
                />
              </TraceRow>
            </TraceRow>
            <TraceRow
              name="Iteration 2"
              summary="Antwort geschrieben"
              status={ok}
              durationMs={2100}
            />
          </Pane>
        </Stack>
      </div>
    </div>
  );
}
