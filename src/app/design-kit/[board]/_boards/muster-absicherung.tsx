"use client";

import type { ReactNode } from "react";

import {
  ConfirmPanel,
  Fact,
  FactGrid,
  Field,
  Hint,
  InlineNotice,
  Lit,
  Mono,
  PageHeader,
  Pane,
  Prose,
  Row,
  SecretOnce,
  Select,
  Stack,
  UndoToast,
} from "@/components/ui";

function Level({
  code,
  title,
  meta,
  children,
}: {
  code: string;
  title: string;
  meta: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-14">
      <div className="flex items-baseline gap-10">
        <span className="font-mono text-12 text-meta">{code}</span>
        <span className="text-15 font-medium text-ink">{title}</span>
        <span className="text-13 text-meta">{meta}</span>
      </div>
      {children}
    </div>
  );
}

const noop = () => undefined;

export function MusterAbsicherung() {
  return (
    <div className="flex min-h-1420 w-1440 flex-col gap-40 bg-ground px-72 py-64">
      <PageHeader
        size={44}
        eyebrow="Funktionsmuster · Anhang A"
        title="Absicherung nach Folgen"
        description="Eine Form für alle Rückfragen. Die Stufe richtet sich danach, was verloren geht und wie viele es trifft. Destruktive Buttons haben roten Text, nie eine rote Fläche. Der Button sagt, was passiert."
      />
      <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] items-start gap-x-32 gap-y-40">
        <Level code="Stufe 0" title="Direkt, mit Rückgängig" meta="umkehrbar">
          <Pane title="Kanal-Routing">
            <Stack>
              <Row justify="between">
                <Mono>teams · 19:ab3f…@thread.v2</Mono>
                <Field>
                  <Select
                    className="w-200"
                    value="sales-bot"
                    aria-label="Ziel"
                    options={[{ value: "sales-bot", label: "sales-bot" }]}
                  />
                </Field>
              </Row>
              <Hint>
                Ziel wählen wirkt sofort. Während der Änderung sind die anderen
                Routing-Eingaben gesperrt.
              </Hint>
            </Stack>
          </Pane>
          <UndoToast
            duration={0}
            message="Bindung an sales-bot gesetzt."
            onUndo={noop}
          />
        </Level>

        <Level code="Stufe 1" title="Bestätigen" meta="eine Rückfrage">
          <ConfirmPanel
            standalone
            level={1}
            title="Orchestrator „support-bot“ löschen?"
            confirmLabel="Orchestrator löschen"
          >
            <Prose>
              Der Orchestrator verschwindet mit Identität, Bindungen und
              Plugin-Zuordnung. Das lässt sich nicht rückgängig machen.
            </Prose>
          </ConfirmPanel>
        </Level>

        <Level
          code="Stufe 2"
          title="Häkchen „ich verstehe“"
          meta="große Folgen"
        >
          <ConfirmPanel
            standalone
            level={2}
            tone="warn"
            title="Embedding-Provider wechseln?"
            confirmLabel="Provider wechseln"
            acknowledgeLabel="Ich verstehe, dass alle gespeicherten Vektoren verworfen werden."
            defaultAcknowledged
          >
            <Prose>
              Wechsel von <Lit>openai · text-embedding-3-small</Lit> (1536) zu{" "}
              <Lit>local · bge-m3</Lit> (1024).
            </Prose>
            <InlineNotice tone="warn" title="48.210 Vektoren werden verworfen">
              Alle Mandanten verlieren ihre Embeddings. Neu einbetten kostet
              einen Aufruf pro Zeile.
            </InlineNotice>
          </ConfirmPanel>
        </Level>

        <Level
          code="Stufe 3"
          title="Namen eintippen"
          meta="unumkehrbar und weitreichend"
        >
          <ConfirmPanel
            standalone
            level={3}
            tone="down"
            title="Teams-Identität löschen"
            confirmLabel="Identität löschen"
            acknowledgeLabel="Ich verstehe, dass die App aus allen Teams und Chats verschwindet."
            typeValue="sales-bot"
            typeLabel={
              <>
                Zum Bestätigen den Bot-Slug eintippen:{" "}
                <code className="font-mono text-ink">sales-bot</code>
              </>
            }
            defaultAcknowledged
            defaultTyped="sales-bot"
            focused
          >
            <Prose>
              Löscht dauerhaft Entra-App und Secret, Azure-Bot, Katalogeintrag
              und alle Installationen. Der Slug wird frei.
            </Prose>
          </ConfirmPanel>
        </Level>

        <Level code="Kosten" title="Warnung vor LLM-Jobs" meta="ab Schwelle">
          <ConfirmPanel
            standalone
            level={1}
            title="Widersprüche für 120 Memories suchen?"
            confirmLabel="Suche starten"
            confirmVariant="primary"
          >
            <Stack>
              <FactGrid>
                <Fact label="Ungeprüft">
                  <span className="tabular-nums">412</span>
                </Fact>
                <Fact label="Limit dieses Laufs">120</Fact>
                <Fact label="LLM-Aufrufe">bis zu 600</Fact>
                <Fact label="Geschätzte Kosten">ca. 2,40 $</Fact>
              </FactGrid>
              <Hint>
                Bis zu fünf Aufrufe pro Memory. Über 25 fragt omadia immer nach.
              </Hint>
            </Stack>
          </ConfirmPanel>
        </Level>

        <Level
          code="Geheimnis"
          title="Einmal anzeigen"
          meta="API-Keys, Webhook-Secrets"
        >
          <Pane tone="ok" title="API-Key „Odoo-Sync“ angelegt">
            <SecretOnce
              value="omk_live_7Qm2c9VtR4xWk1HbN8pZs3LdY6fJ0aE5"
              message="Der Key wird nur jetzt angezeigt. Danach ist er nicht mehr abrufbar, auch nicht für Admins."
              confirmLabel="Ich habe ihn kopiert"
              blockedHint="Neue Keys sind gesperrt, bis du bestätigst."
              onConfirm={noop}
              defaultCopied
            />
          </Pane>
        </Level>
      </div>
    </div>
  );
}
