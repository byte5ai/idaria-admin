"use client";

import {
  AxisSlider,
  Button,
  Code,
  DropZone,
  Field,
  Hint,
  IconButton,
  InlineNotice,
  PageHeader,
  Pane,
  Row,
  SecretInput,
  Segmented,
  Select,
  Stack,
  Status,
  Switch,
  TextArea,
  TextInput,
  TextLink,
} from "@/components/ui";

const noop = () => undefined;

const AXES = [
  { label: "Förmlichkeit", value: 64, low: "locker", high: "förmlich" },
  {
    label: "Direktheit",
    value: 22,
    low: "diplomatisch",
    high: "direkt",
    conflict: true,
  },
  { label: "Wärme", value: 58, low: "kühl", high: "warm" },
  { label: "Humor", value: 35, low: "ernst", high: "verspielt" },
  { label: "Knappheit", value: 70, low: "ausführlich", high: "knapp" },
  { label: "Proaktivität", value: 66, low: "reaktiv", high: "proaktiv" },
];

function Condition({
  path,
  operator,
  value,
}: {
  path: string;
  operator: string;
  value: string;
}) {
  return (
    <Row gap={8}>
      <Field>
        <Select
          className="w-220"
          value={path}
          aria-label="Feld"
          options={[{ value: path, label: path, mono: true }]}
        />
      </Field>
      <Field>
        <Select
          className="w-120"
          value={operator}
          aria-label="Vergleich"
          options={[{ value: operator, label: operator }]}
        />
      </Field>
      <Field label="">
        <TextInput
          mono
          className="w-120"
          aria-label="Wert"
          defaultValue={value}
        />
      </Field>
      <IconButton icon="x" label="Zeile entfernen" />
    </Row>
  );
}

export function MusterFelder() {
  return (
    <div className="flex min-h-1400 w-1440 flex-col gap-40 bg-ground px-72 py-64">
      <PageHeader
        size={44}
        eyebrow="Funktionsmuster"
        title="Felder und Baukästen"
        description="Felder sind flach und ruhig. Fokus ist ein Rahmen in ink mit Ring. Geheimnisse werden nie zurückgelesen, nur „gespeichert“. Fehler stehen am Feld, in Operator-Sprache."
      />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-32">
        <Stack gap={16}>
          <Pane
            title="Setup-Felder · Odoo"
            description="Secrets in den Tresor, alles andere in die Instanz-Konfiguration"
          >
            <Stack>
              <Field label="Basis-URL" required>
                <TextInput
                  mono
                  defaultValue="https://odoo.byte5.de"
                  placeholder="https://…"
                />
              </Field>
              <Field
                label="Datenbank"
                required
                hint="Nur Kleinbuchstaben, Ziffern und Bindestriche."
              >
                <TextInput mono defaultValue="byte5-prod" />
              </Field>
              <Field
                label="API-Key"
                qualifier="Geheimnis · Tresor"
                hint="idaria fragt nie nach einem Account-Passwort. Gemeint ist ein technischer Key aus der Provider-Konsole."
              >
                <SecretInput stored />
              </Field>
              <Field
                label="Synchronisation"
                hint="Manifest-Standard: Alle 15 Minuten"
              >
                <Select
                  value="15"
                  options={[
                    { value: "5", label: "Alle 5 Minuten" },
                    { value: "15", label: "Alle 15 Minuten" },
                    { value: "60", label: "Stündlich" },
                  ]}
                />
              </Field>
              <Switch
                checked
                label="Archivierte Kontakte einbeziehen"
                description="Manifest-Standard: aus"
              />
              <Field label="Erlaubte Hosts" hint="Ein Host pro Zeile.">
                <TextArea mono defaultValue={"odoo.byte5.de\napi.byte5.de"} />
              </Field>
              <Field
                label="Tenant-ID"
                error="Muss eine GUID sein, zum Beispiel 3f2a…-…-…"
              >
                <TextInput mono defaultValue="byte5" />
              </Field>
              <Row>
                <Button variant="primary">Speichern (3)</Button>
                <Button variant="ghost">Verwerfen</Button>
                <Hint>Nur geänderte Felder werden geprüft und gesendet.</Hint>
              </Row>
            </Stack>
          </Pane>
          <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-16">
            <Pane title="Microsoft 365 · OAuth" pad={16} gap={10}>
              <Stack>
                <Row>
                  <Status tone="ok">Verbunden</Status>
                  <Hint>als mara.koehler@byte5.de · seit 02.11.</Hint>
                </Row>
                <Row>
                  <Button size={32}>Neu verbinden</Button>
                  <Button size={32} variant="ghost">
                    Trennen
                  </Button>
                </Row>
              </Stack>
            </Pane>
            <Pane title="JSON-Datei" pad={16}>
              <Stack>
                <DropZone
                  label="service-account.json ablegen"
                  hint="oder Datei wählen · wird in 3 Felder zerlegt"
                  accept=".json"
                  onFile={noop}
                />
              </Stack>
            </Pane>
          </div>
        </Stack>

        <Stack gap={16}>
          <Pane
            title="Charakter"
            description="12 Achsen, 50 ist neutral. 4 weitere unter „Feintuning“."
          >
            <Stack>
              <InlineNotice
                tone="warn"
                title="Anti-Schmeichelei „stark“ und Direktheit 22 widersprechen sich"
                onDismiss={noop}
              >
                Betrifft Anti-Schmeichelei und Direktheit. Der Agent soll
                widersprechen, aber diplomatisch bleiben.
              </InlineNotice>
              <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-22">
                {AXES.map((axis) => (
                  <AxisSlider
                    key={axis.label}
                    label={axis.label}
                    value={axis.value}
                    low={axis.low}
                    high={axis.high}
                    warn={axis.conflict}
                    flag={
                      axis.conflict && (
                        <Status tone="warn" size={12}>
                          Konflikt
                        </Status>
                      )
                    }
                  />
                ))}
              </div>
            </Stack>
          </Pane>

          <Pane title="Zeitplan" pad={16} gap={12}>
            <Stack>
              <Segmented
                aria-label="Rhythmus"
                value="weekly"
                options={[
                  { value: "hourly", label: "Stündlich" },
                  { value: "daily", label: "Täglich" },
                  { value: "weekly", label: "Wöchentlich" },
                  { value: "monthly", label: "Monatlich" },
                  { value: "cron", label: "Cron" },
                ]}
              />
              <Row align="end">
                <Field label="Wochentag">
                  <Select
                    className="w-180"
                    value="mon"
                    options={[{ value: "mon", label: "Montag" }]}
                  />
                </Field>
                <Field label="Uhrzeit">
                  <TextInput mono className="w-120" defaultValue="09:00" />
                </Field>
              </Row>
              <Row>
                <span className="text-15 text-ink">Jeden Montag um 09:00</span>
                <Code color="text">0 9 * * 1</Code>
              </Row>
            </Stack>
          </Pane>

          <Pane title="Bedingung" pad={16} gap={10}>
            <Stack>
              <Row justify="between">
                <Segmented
                  aria-label="Verknüpfung"
                  value="and"
                  options={[
                    { value: "and", label: "alle (UND)" },
                    { value: "or", label: "irgendeine (ODER)" },
                  ]}
                />
                <TextLink href="#">Roh-JSON</TextLink>
              </Row>
              <Condition
                path="stepResult.approved"
                operator="gleich"
                value="true"
              />
              <Condition path="ctx.amount" operator="≤" value="5000" />
              <TextLink href="#" icon="plus">
                Bedingung hinzufügen
              </TextLink>
            </Stack>
          </Pane>
        </Stack>
      </div>
    </div>
  );
}
