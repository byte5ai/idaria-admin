"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Field,
  Hint,
  Modal,
  Mono,
  Pre,
  Row,
  Select,
  Stack,
  Status,
  TextArea,
  TextInput,
} from "@/components/ui";
import {
  type McpDiscoveredTool,
  testCallMcpTool,
} from "@/lib/core/agent-builder";

import { McpError } from "./mcp-error";

type SchemaField = {
  name: string;
  type: string;
  description: string | null;
  required: boolean;
};

function schemaFields(schema: Record<string, unknown> | undefined) {
  const properties = schema?.["properties"];
  if (!properties || typeof properties !== "object") return [];
  const required = new Set(
    Array.isArray(schema?.["required"]) ? (schema["required"] as string[]) : [],
  );
  return Object.entries(properties as Record<string, unknown>).map(
    ([name, definition]): SchemaField => {
      const d = (definition ?? {}) as Record<string, unknown>;
      return {
        name,
        type: typeof d["type"] === "string" ? d["type"] : "string",
        description:
          typeof d["description"] === "string" ? d["description"] : null,
        required: required.has(name),
      };
    },
  );
}

/** Numbers as numbers, booleans as booleans, the rest of the schema as JSON. */
function parseValue(
  field: SchemaField,
  raw: string,
): { value: unknown } | null {
  if (field.type === "number" || field.type === "integer") {
    const value = Number(raw);
    return Number.isFinite(value) ? { value } : null;
  }
  if (field.type === "boolean") return { value: raw === "true" };
  if (field.type === "object" || field.type === "array") {
    try {
      return { value: JSON.parse(raw) as unknown };
    } catch {
      return null;
    }
  }
  return { value: raw };
}

type Outcome = Awaited<ReturnType<typeof testCallMcpTool>>;

export function ToolTestModal({
  serverId,
  tool,
  onClose,
}: {
  serverId: string;
  tool: McpDiscoveredTool;
  onClose: () => void;
}) {
  const t = useTranslations("mcp");
  const fields = schemaFields(tool.inputSchema);
  const [values, setValues] = useState<Record<string, string>>({});
  const [invalid, setInvalid] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>();
  const [error, setError] = useState<unknown>();

  const set = (name: string, value: string) =>
    setValues({ ...values, [name]: value });

  const run = async () => {
    const filled = fields.filter((field) => values[field.name]);
    const parsed = filled.map((field) => ({
      field,
      result: parseValue(field, values[field.name] ?? ""),
    }));
    const broken = parsed.filter((entry) => entry.result === null);
    setInvalid(broken.map((entry) => entry.field.name));
    if (broken.length > 0) return;

    setBusy(true);
    setOutcome(undefined);
    setError(undefined);
    const args = Object.fromEntries(
      parsed.map((entry) => [entry.field.name, entry.result?.value]),
    );
    await testCallMcpTool(serverId, tool.name, args)
      .then((result) => {
        setOutcome(result);
        return result;
      })
      .catch((cause: unknown) => setError(cause));
    setBusy(false);
  };

  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      width={640}
      title={t("test.title", { tool: tool.name })}
      description={t("test.description")}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("button.close")}
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void run()}>
            {t("button.run_test")}
          </Button>
        </>
      }
    >
      <Stack>
        {fields.length === 0 && <Hint>{t("test.no_params")}</Hint>}
        {fields.map((field) => (
          <Field
            key={field.name}
            label={<Mono>{field.name}</Mono>}
            required={field.required}
            hint={field.description ?? undefined}
            error={
              invalid.includes(field.name)
                ? t(
                    field.type === "object" || field.type === "array"
                      ? "test.invalid_json"
                      : "test.invalid_number",
                  )
                : undefined
            }
          >
            {field.type === "boolean" ? (
              <Select
                value={values[field.name] ?? ""}
                onChange={(value) => set(field.name, value)}
                options={[
                  { value: "true", label: "true", mono: true },
                  { value: "", label: "–" },
                  { value: "false", label: "false", mono: true },
                ]}
              />
            ) : field.type === "object" || field.type === "array" ? (
              <TextArea
                mono
                rows={3}
                spellCheck={false}
                value={values[field.name] ?? ""}
                onChange={(event) => set(field.name, event.target.value)}
              />
            ) : (
              <TextInput
                value={values[field.name] ?? ""}
                onChange={(event) => set(field.name, event.target.value)}
              />
            )}
          </Field>
        ))}
        {outcome && (
          <Stack gap={8}>
            <Row gap={12}>
              <Status tone={outcome.ok ? "ok" : "down"}>
                {outcome.ok ? t("test.ok") : t("test.failed")}
              </Status>
              <Hint>{t("test.duration", { ms: outcome.durationMs })}</Hint>
            </Row>
            <Pre className="max-h-220">{outcome.result}</Pre>
          </Stack>
        )}
        {Boolean(error) && <McpError error={error} />}
      </Stack>
    </Modal>
  );
}
