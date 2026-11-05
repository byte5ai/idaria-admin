"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Checkbox,
  Code,
  Field,
  Hint,
  Select,
  Stack,
  Table,
  TableScroll,
  Td,
  TextInput,
  TextLink,
  Th,
  Tr,
} from "@/components/ui";
import {
  fetchEntityVocabulary,
  matchVocabulary,
} from "@/lib/core/entity-vocabulary";
import {
  blankNodeForType,
  detectType,
  isValidPropertyKey,
  type JsonSchemaNode,
  type SupportedType,
} from "@/lib/core/json-schema-shape";
import { useResource } from "@/lib/use-resource";

import { ListField } from "./shared";

const TYPES: readonly SupportedType[] = [
  "string",
  "number",
  "integer",
  "boolean",
  "enum",
  "array",
  "object",
];

const ITEM_TYPES: readonly SupportedType[] = [
  "string",
  "number",
  "integer",
  "boolean",
  "object",
];

function range(min: number | undefined, max: number | undefined) {
  if (min !== undefined && max !== undefined) return `${min}–${max}`;
  if (min !== undefined) return `≥ ${min}`;
  if (max !== undefined) return `≤ ${max}`;
  return null;
}

function useTypeLabel() {
  const t = useTranslations("builder.editor");
  return (node: JsonSchemaNode) => {
    const type = detectType(node);
    if (type !== "array") return t(`schema.type_${type}`);
    const items = detectType((node.items ?? {}) as JsonSchemaNode);
    return t("schema.type_list_of", { item: t(`schema.type_${items}`) });
  };
}

/** The short rule shown in the table: `≥ 1`, `1–90`, `3 Felder`. */
function RuleCell({ node }: { node: JsonSchemaNode }) {
  const t = useTranslations("builder.editor");
  const type = detectType(node);
  if (type === "number" || type === "integer") {
    const text = range(node.minimum, node.maximum);
    return text ? <Code color="text">{text}</Code> : "–";
  }
  if (type === "string") {
    if (node.pattern) return <Code color="text">{node.pattern}</Code>;
    if (node.format) return <Code color="text">{node.format}</Code>;
    const text = range(node.minLength, node.maxLength);
    return text ? t("schema.rule_length", { range: text }) : "–";
  }
  if (type === "enum") {
    return t("schema.rule_values", { count: node.enum?.length ?? 0 });
  }
  const object =
    type === "array" ? ((node.items ?? {}) as JsonSchemaNode) : node;
  if (detectType(object) === "object") {
    return t("schema.rule_fields", {
      count: Object.keys(object.properties ?? {}).length,
    });
  }
  return "–";
}

function DescriptionInput({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("builder.editor");
  const vocabulary = useResource(() => fetchEntityVocabulary(), []);
  const [focused, setFocused] = useState(false);
  const lastWord = value.split(/\s+/).pop() ?? "";
  const matches = focused
    ? matchVocabulary(lastWord, vocabulary.data ?? [], 4)
    : [];
  return (
    <Field label={t("schema.description")}>
      <Stack gap={6}>
        <TextInput
          value={value}
          disabled={disabled}
          placeholder={t("schema.description_placeholder")}
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 120)}
        />
        {matches.length > 0 && (
          <span className="flex flex-wrap gap-10">
            {matches.map((match) => (
              <TextLink
                key={match.$id}
                onClick={() => {
                  const head = value.slice(0, value.length - lastWord.length);
                  onChange(`${head}\`${match.$id}\``);
                }}
              >
                {match.$id}
              </TextLink>
            ))}
          </span>
        )}
      </Stack>
    </Field>
  );
}

function NumberInput({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number | undefined;
  disabled: boolean;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <Field label={label}>
      <TextInput
        mono
        type="number"
        value={value ?? ""}
        disabled={disabled}
        onChange={(event) => {
          const raw = event.target.value;
          if (raw === "") {
            onChange(undefined);
            return;
          }
          const next = Number(raw);
          if (Number.isFinite(next)) onChange(next);
        }}
      />
    </Field>
  );
}

const CONSTRAINT_GRID =
  "grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] items-start gap-12";

function Constraints({
  node,
  disabled,
  onChange,
}: {
  node: JsonSchemaNode;
  disabled: boolean;
  onChange: (node: JsonSchemaNode) => void;
}) {
  const t = useTranslations("builder.editor");
  const type = detectType(node);

  if (type === "string") {
    return (
      <div className={CONSTRAINT_GRID}>
        <NumberInput
          label={t("schema.min_length")}
          value={node.minLength}
          disabled={disabled}
          onChange={(minLength) => onChange({ ...node, minLength })}
        />
        <NumberInput
          label={t("schema.max_length")}
          value={node.maxLength}
          disabled={disabled}
          onChange={(maxLength) => onChange({ ...node, maxLength })}
        />
        <Field label={t("schema.pattern")}>
          <TextInput
            mono
            value={node.pattern ?? ""}
            disabled={disabled}
            onChange={(event) =>
              onChange({ ...node, pattern: event.target.value || undefined })
            }
          />
        </Field>
        <Field label={t("schema.format")}>
          <TextInput
            mono
            value={node.format ?? ""}
            disabled={disabled}
            placeholder={t("schema.format_placeholder")}
            onChange={(event) =>
              onChange({ ...node, format: event.target.value || undefined })
            }
          />
        </Field>
      </div>
    );
  }
  if (type === "number" || type === "integer") {
    return (
      <div className={CONSTRAINT_GRID}>
        <NumberInput
          label={t("schema.minimum")}
          value={node.minimum}
          disabled={disabled}
          onChange={(minimum) => onChange({ ...node, minimum })}
        />
        <NumberInput
          label={t("schema.maximum")}
          value={node.maximum}
          disabled={disabled}
          onChange={(maximum) => onChange({ ...node, maximum })}
        />
      </div>
    );
  }
  if (type === "boolean") return <Hint>{t("schema.boolean_hint")}</Hint>;
  if (type === "enum") {
    const values = (node.enum ?? []).map(String);
    return (
      <ListField
        mono
        label={t("schema.allowed_values")}
        items={values}
        disabled={disabled}
        placeholder={t("schema.allowed_values_placeholder")}
        onAdd={(value) => onChange({ ...node, enum: [...values, value] })}
        onRemove={(index) =>
          onChange({
            ...node,
            enum: values.filter((_, other) => other !== index),
          })
        }
      />
    );
  }
  if (type === "object") {
    return (
      <SchemaTable node={node} disabled={disabled} onChange={onChange} nested />
    );
  }
  const items = (node.items ?? { type: "string" }) as JsonSchemaNode;
  return (
    <Stack>
      <Field label={t("schema.item_type")}>
        <Select<SupportedType>
          value={detectType(items)}
          disabled={disabled}
          options={ITEM_TYPES.map((value) => ({
            value,
            label: t(`schema.type_${value}`),
          }))}
          onChange={(next) =>
            onChange({ ...node, items: blankNodeForType(next) })
          }
        />
      </Field>
      {detectType(items) === "object" && (
        <SchemaTable
          nested
          node={items}
          disabled={disabled}
          onChange={(next) => onChange({ ...node, items: next })}
        />
      )}
    </Stack>
  );
}

function PropertyEditor({
  fieldKey,
  node,
  required,
  siblings,
  disabled,
  onRename,
  onChange,
  onRequired,
  onRemove,
}: {
  fieldKey: string;
  node: JsonSchemaNode;
  required: boolean;
  siblings: readonly string[];
  disabled: boolean;
  onRename: (key: string) => void;
  onChange: (node: JsonSchemaNode) => void;
  onRequired: (required: boolean) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("builder.editor");
  const [key, setKey] = useState(fieldKey);
  const error = !isValidPropertyKey(key)
    ? t("schema.key_format")
    : key !== fieldKey && siblings.includes(key)
      ? t("schema.key_taken")
      : undefined;

  return (
    <Stack>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] items-start gap-12">
        <Field label={t("schema.key")} error={error}>
          <TextInput
            mono
            value={key}
            disabled={disabled}
            onChange={(event) => setKey(event.target.value)}
            onBlur={() => {
              if (!error && key !== fieldKey) onRename(key);
            }}
          />
        </Field>
        <Field label={t("schema.type")}>
          <Select<SupportedType>
            value={detectType(node)}
            disabled={disabled}
            options={TYPES.map((value) => ({
              value,
              label: t(`schema.type_${value}`),
            }))}
            onChange={(next) => {
              const blank = blankNodeForType(next);
              if (node.description) blank.description = node.description;
              onChange(blank);
            }}
          />
        </Field>
      </div>
      <DescriptionInput
        value={node.description ?? ""}
        disabled={disabled}
        onChange={(description) =>
          onChange({ ...node, description: description || undefined })
        }
      />
      <Constraints node={node} disabled={disabled} onChange={onChange} />
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-12">
        <Checkbox
          label={t("schema.required")}
          checked={required}
          disabled={disabled}
          onChange={(event) => onRequired(event.target.checked)}
        />
        <Button
          size={32}
          variant="ghost"
          disabled={disabled}
          onClick={onRemove}
        >
          {t("schema.remove")}
        </Button>
      </div>
    </Stack>
  );
}

/** Guided input schema: one row per property, the row opens its editor. */
export function SchemaTable({
  node,
  disabled,
  onChange,
  nested,
}: {
  node: JsonSchemaNode;
  disabled: boolean;
  onChange: (node: JsonSchemaNode) => void;
  nested?: boolean;
}) {
  const t = useTranslations("builder.editor");
  const typeLabel = useTypeLabel();
  const [open, setOpen] = useState<string | null>(null);
  const properties = node.properties ?? {};
  const required = node.required ?? [];
  const keys = Object.keys(properties);

  const setProperty = (key: string, next: JsonSchemaNode) =>
    onChange({ ...node, properties: { ...properties, [key]: next } });

  const rename = (from: string, to: string) => {
    const next: Record<string, JsonSchemaNode> = {};
    for (const key of keys) {
      next[key === from ? to : key] = properties[key] as JsonSchemaNode;
    }
    onChange({
      ...node,
      properties: next,
      required: required.map((entry) => (entry === from ? to : entry)),
    });
    setOpen(to);
  };

  const remove = (key: string) => {
    const next = { ...properties };
    delete next[key];
    onChange({
      ...node,
      properties: next,
      required: required.filter((entry) => entry !== key),
    });
    setOpen(null);
  };

  const add = () => {
    let n = keys.length + 1;
    while (`field_${n}` in properties) n += 1;
    setProperty(`field_${n}`, { type: "string" });
    setOpen(`field_${n}`);
  };

  const toggleRequired = (key: string, on: boolean) => {
    const others = required.filter((entry) => entry !== key);
    onChange({ ...node, required: on ? [...others, key] : others });
  };

  return (
    <Stack gap={8}>
      {nested && (
        <span className="text-13 font-medium text-meta">
          {t("schema.nested_title")}
        </span>
      )}
      {keys.length === 0 ? (
        <Hint>{t("schema.empty")}</Hint>
      ) : (
        <TableScroll>
          <Table>
            <thead>
              <tr>
                <Th>{t("schema.key")}</Th>
                <Th>{t("schema.type")}</Th>
                <Th>{t("schema.required")}</Th>
                <Th>{t("schema.rule")}</Th>
              </tr>
            </thead>
            <tbody>
              {keys.map((key) => {
                const child = properties[key] as JsonSchemaNode;
                return (
                  <Tr
                    key={key}
                    detail={
                      open === key ? (
                        <PropertyEditor
                          fieldKey={key}
                          node={child}
                          required={required.includes(key)}
                          siblings={keys}
                          disabled={disabled}
                          onRename={(next) => rename(key, next)}
                          onChange={(next) => setProperty(key, next)}
                          onRequired={(on) => toggleRequired(key, on)}
                          onRemove={() => remove(key)}
                        />
                      ) : undefined
                    }
                    aria-expanded={open === key}
                    onClick={() => setOpen(open === key ? null : key)}
                  >
                    <Td strong>
                      <Code color="ink">{key}</Code>
                    </Td>
                    <Td className="whitespace-nowrap">{typeLabel(child)}</Td>
                    <Td>
                      {required.includes(key)
                        ? t("schema.yes")
                        : t("schema.no")}
                    </Td>
                    <Td className="whitespace-nowrap">
                      <RuleCell node={child} />
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </TableScroll>
      )}
      <TextLink icon="plus" disabled={disabled} onClick={add}>
        {t("schema.add")}
      </TextLink>
    </Stack>
  );
}
