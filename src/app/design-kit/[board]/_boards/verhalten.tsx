"use client";

import { useState } from "react";

import {
  AgentRail,
  AxisMeter,
  AxisSlider,
  BeamSlider,
  Breadcrumbs,
  Button,
  Callout,
  Card,
  Checkbox,
  ConfirmAction,
  CopyButton,
  CopyValue,
  Counter,
  DeviceCodeFlow,
  type DeviceCodeState,
  ErrorBlock,
  Fact,
  FactGrid,
  Field,
  Keycap,
  KeyValueRow,
  ListRow,
  LoadMore,
  Menu,
  Metric,
  Modal,
  Monogram,
  PageHeader,
  Pane,
  ProcessChain,
  ProgressBeam,
  Prose,
  Radio,
  RadioGroup,
  Row,
  ScanAcknowledge,
  SearchInput,
  SecretInput,
  SecretOnce,
  Segmented,
  Select,
  Skeleton,
  SkeletonLines,
  Stack,
  Switch,
  Table,
  TableScroll,
  TableSkeletonRows,
  Tabs,
  Td,
  TextInput,
  Th,
  Tr,
  VerticalSteps,
  WizardSteps,
} from "@/components/ui";
import { ApiError } from "@/lib/core/api";

const OPTIONS = [
  { value: "5", label: "Alle 5 Minuten" },
  { value: "15", label: "Alle 15 Minuten" },
  { value: "off", label: "Nie", disabled: true },
  { value: "60", label: "Stündlich", description: "Manifest-Standard" },
];

const delay = (ms: number) =>
  new Promise((resolve) => window.setTimeout(resolve, ms));

/** Interactive parts the static boards cannot prove. Not compared to a board. */
export function Verhalten() {
  const [select, setSelect] = useState<string>("15");
  const [search, setSearch] = useState<string>();
  const [modal, setModal] = useState(false);
  const [modalSelect, setModalSelect] = useState<string>("5");
  const [switched, setSwitched] = useState(false);
  const [radio, setRadio] = useState("a");
  const [check, setCheck] = useState(false);
  const [axis, setAxis] = useState(50);
  const [beam, setBeam] = useState(40);
  const [segment, setSegment] = useState("a");
  const [tab, setTab] = useState("one");
  const [rail, setRail] = useState(0);
  const [log, setLog] = useState("");
  const [fail, setFail] = useState(false);
  const [ack, setAck] = useState(false);
  const [row, setRow] = useState(false);
  const [state, setState] = useState<DeviceCodeState | "">("");
  const [start] = useState(() => Date.now() - 74_000);

  const action = (name: string) => async () => {
    await delay(50);
    if (fail) throw new ApiError(502, "x failed: 502", '{"code":"nope"}');
    setLog(name);
  };

  return (
    <div className="flex w-1000 flex-col gap-16 bg-ground p-24">
      <PageHeader
        title="Verhalten"
        breadcrumbs={[{ label: "Kit", href: "#" }, { label: "Verhalten" }]}
        actions={<Button>Aktion</Button>}
      />
      <output data-testid="log">{log}</output>

      <Pane title="Auswahl">
        <Stack>
          <Field label="Rhythmus">
            <Select
              className="w-260"
              value={select}
              onChange={setSelect}
              options={OPTIONS}
            />
          </Field>
          <output data-testid="select">{select}</output>
          <Field label="Mit Suche">
            <Select
              searchable
              className="w-260"
              value={search}
              onChange={setSearch}
              options={OPTIONS}
            />
          </Field>
          <output data-testid="search">{search}</output>
          <Menu
            label="Aktionen"
            items={[
              {
                label: "Bearbeiten",
                icon: "eye",
                onSelect: () => setLog("edit"),
              },
              { label: "Gesperrt", disabled: true },
              {
                label: "Löschen",
                danger: true,
                onSelect: () => setLog("delete"),
              },
            ]}
          />
        </Stack>
      </Pane>

      <Pane title="Dialoge">
        <Row>
          <Button onClick={() => setModal(true)}>Modal öffnen</Button>
          <Checkbox
            label="Aktionen schlagen fehl"
            checked={fail}
            onChange={(event) => setFail(event.target.checked)}
          />
          <ConfirmAction
            level={0}
            title=""
            confirmLabel=""
            doneMessage="Gesetzt."
            trigger={({ start: run }) => <Button onClick={run}>Stufe 0</Button>}
            onConfirm={action("level0")}
            onUndo={() => setLog("undone")}
          />
          {([1, 2, 3] as const).map((level) => (
            <ConfirmAction
              key={level}
              level={level}
              tone={level === 3 ? "down" : undefined}
              title={`Stufe ${level} bestätigen?`}
              confirmLabel={`Stufe ${level} ausführen`}
              acknowledgeLabel="Ich verstehe."
              typeValue="sales-bot"
              typeLabel="Slug eintippen"
              trigger={({ start: run }) => (
                <Button onClick={run}>{`Stufe ${level}`}</Button>
              )}
              onConfirm={action(`level${level}`)}
            >
              <Prose>Das lässt sich nicht rückgängig machen.</Prose>
            </ConfirmAction>
          ))}
        </Row>
        <Modal
          open={modal}
          onClose={() => setModal(false)}
          title="Einstellung"
          description="Mit Select im Dialog."
          footer={
            <>
              <Button variant="ghost" onClick={() => setModal(false)}>
                Schließen
              </Button>
              <Button variant="primary">Speichern</Button>
            </>
          }
        >
          <Field label="Im Dialog">
            <Select
              value={modalSelect}
              onChange={setModalSelect}
              options={OPTIONS}
            />
          </Field>
          <Field label="Name">
            <TextInput />
          </Field>
        </Modal>
      </Pane>

      <Pane title="Eingaben">
        <Stack>
          <Switch
            checked={switched}
            onChange={setSwitched}
            label="Schalter"
            description="Beschreibung"
          />
          <Switch checked={false} disabled label="Gesperrt" />
          <RadioGroup label="Wahl" value={radio} onChange={setRadio}>
            <Radio value="a" label="A" description="Erste" />
            <Radio value="b" label="B" />
            <Radio value="c" label="C" disabled />
          </RadioGroup>
          <output data-testid="radio">{radio}</output>
          <Checkbox
            label="Einzeln"
            description="Mit Beschreibung"
            checked={check}
            onChange={(event) => setCheck(event.target.checked)}
          />
          <Checkbox label="Teilweise" checked={false} indeterminate readOnly />
          <div className="w-300">
            <AxisSlider
              label="Achse"
              low="links"
              high="rechts"
              value={axis}
              onChange={setAxis}
            />
          </div>
          <div className="w-300">
            <BeamSlider label="Grenze" value={beam} onChange={setBeam} />
          </div>
          <output data-testid="axis">{axis}</output>
          <AxisMeter label="Förmlichkeit" value={64} />
          <AxisMeter label="Direktheit" value={22} warn />
          <Segmented
            aria-label="Filter"
            value={segment}
            onChange={setSegment}
            options={[
              { value: "a", label: "Alle", count: 14 },
              { value: "b", label: "Aktiv", count: 3 },
            ]}
          />
          <Tabs
            aria-label="Bereiche"
            value={tab}
            onChange={setTab}
            items={[
              { value: "one", label: "Eins" },
              { value: "two", label: "Zwei" },
              { value: "three", label: "Drei" },
            ]}
          />
          <output data-testid="tab">{tab}</output>
          <SearchInput className="w-300" label="Name, ID oder Beschreibung" />
          <Field label="Geheimnis" qualifier="Geheimnis · Tresor">
            <SecretInput stored />
          </Field>
          <TextInput disabled defaultValue="gesperrt" />
          <Row>
            <Button disabled>Gesperrt</Button>
            <Button loading variant="primary">
              Läuft
            </Button>
            <Button href="#" iconRight="arrow-right">
              Als Link
            </Button>
            <Button variant="danger" size={32}>
              Danger
            </Button>
          </Row>
        </Stack>
      </Pane>

      <Pane title="Abläufe">
        <Stack>
          <ProcessChain
            steps={[
              { label: "Erster", meta: "12:00:01", state: "done" },
              { label: "Zweiter", state: "current", startedAt: start },
              { label: "Dritter", state: "pending" },
            ]}
            retry={{ attempt: 1, max: 3, nextAt: start + 200_000 }}
          />
          <WizardSteps
            steps={[
              { label: "A", state: "done" },
              { label: "B", state: "failed" },
              { label: "C", state: "pending" },
            ]}
          />
          <VerticalSteps
            steps={[
              { label: "Auflösen", state: "done" },
              { label: "Preflight", meta: "geprüft", state: "done" },
              { label: "Health-Gate", state: "current" },
              { label: "Fertig", state: "pending" },
            ]}
          />
          <ProgressBeam label="Fortschritt" value={40} />
          <ProgressBeam label="Läuft" />
          <AgentRail
            active={rail}
            rows={["Erste Zeile", "Zweite Zeile", "Dritte Zeile"].map(
              (line) => (
                <div key={line} className="py-8 text-14 text-text">
                  {line}
                </div>
              ),
            )}
          />
          <Button onClick={() => setRail(rail + 1)}>Nächste Zeile</Button>
          <ScanAcknowledge
            verdict="high_risk"
            acknowledged={ack}
            onAcknowledge={() => setAck(true)}
          />
          <DeviceCodeFlow
            message="Code eingeben."
            code="HQ7K-3MPD"
            verificationUrl="https://microsoft.com/devicelogin"
            expiresAt={start + 300_000}
            pollIntervalMs={200}
            onPoll={async () => "success"}
            onSettled={(settled) => setState(settled)}
          />
          <output data-testid="device">{state}</output>
        </Stack>
      </Pane>

      <Pane title="Sonstiges">
        <Stack>
          <SecretOnce
            value="omk_live_x"
            message="Nur jetzt."
            confirmLabel="Ich habe ihn kopiert"
            onConfirm={() => setLog("secret")}
          />
          <CopyValue value="key_9a4f" label="Key-ID kopieren" />
          <CopyButton value="abc" size={40} />
          <ErrorBlock
            error={
              new ApiError(
                401,
                "x failed: 401",
                '{"code":"providers.key_rejected","message":"invalid x-api-key","support_id":"7f3c"}',
              )
            }
            onRetry={() => setLog("retry")}
          />
          <ErrorBlock error={new Error("Netzwerk weg")} />
          <Row>
            <Counter>14</Counter>
            <Keycap>⌘K</Keycap>
            <Monogram size={28}>MI</Monogram>
            <Monogram size={30}>MK</Monogram>
            <Monogram size={36}>AB</Monogram>
            <Monogram>OD</Monogram>
            <Metric size={32}>128</Metric>
          </Row>
          <Breadcrumbs items={[{ label: "Eins" }, { label: "Zwei" }]} />
          <Callout title="Anleitung">Leg in Entra eine App an.</Callout>
          <FactGrid columns={3}>
            <Fact label="Eins">1</Fact>
            <Fact label="Zwei">2</Fact>
            <Fact label="Drei">3</Fact>
          </FactGrid>
          <KeyValueRow label="Schlüssel">Wert</KeyValueRow>
          <ListRow
            leading={<Monogram size={28}>MI</Monogram>}
            title="Microsoft Teams"
            subtitle="Kanal"
          />
          <Card>
            <SkeletonLines />
          </Card>
          <Skeleton height={14} width={120} />
          <TableScroll>
            <Table rowHeight={52}>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th align="right">Wert</Th>
                </tr>
              </thead>
              <tbody>
                <Tr selected={row} onClick={() => setRow(!row)}>
                  <Td strong>Klickbar</Td>
                  <Td align="right">1</Td>
                </Tr>
                <Tr muted>
                  <Td strong>Ruht</Td>
                  <Td align="right">2</Td>
                </Tr>
                <TableSkeletonRows rows={2} columns={2} />
              </tbody>
            </Table>
          </TableScroll>
          <LoadMore onClick={() => setLog("more")} />
        </Stack>
      </Pane>
    </div>
  );
}
