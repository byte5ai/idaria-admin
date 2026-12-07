"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import {
  Button,
  Checkbox,
  Field,
  Hint,
  IconButton,
  Row,
  SecretInput,
  Stack,
  TextInput,
} from "@/components/ui";

import type { EnvKeyProblem, EnvRow } from "./server-config-lib";

/**
 * #2414: environment variables of a stdio server typed while it is created.
 * They become config fields (key = variable name); a secret goes to the
 * vault, never into the command line.
 */
export function EnvRowsEditor({
  rows,
  problems,
  disabled,
  onChange,
}: {
  rows: readonly EnvRow[];
  problems: Readonly<Record<number, EnvKeyProblem>>;
  disabled: boolean;
  onChange: (rows: EnvRow[]) => void;
}) {
  const t = useTranslations("mcp");
  const update = (id: number, patch: Partial<EnvRow>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  const nextId = rows.reduce((max, row) => Math.max(max, row.id + 1), 0);
  const titleId = useId();

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-6"
    >
      <span id={titleId} className="text-13 font-medium text-meta">
        {t("add.env_title")}
        <span className="font-normal"> · {t("field.optional")}</span>
      </span>
      <Stack gap={10}>
        {rows.map((row) => {
          const problem = problems[row.id];
          return (
            <Row key={row.id} gap={10} align="end">
              <Field
                error={problem ? t(`config.key_${problem}`) : undefined}
                className="w-200"
              >
                <TextInput
                  mono
                  aria-label={t("config.new_key")}
                  placeholder={t("config.new_key_placeholder")}
                  value={row.key}
                  disabled={disabled}
                  onChange={(event) =>
                    update(row.id, { key: event.target.value })
                  }
                />
              </Field>
              {row.secret ? (
                <SecretInput
                  aria-label={t("add.env_value")}
                  value={row.value}
                  disabled={disabled}
                  onChange={(event) =>
                    update(row.id, { value: event.target.value })
                  }
                />
              ) : (
                <TextInput
                  aria-label={t("add.env_value")}
                  value={row.value}
                  disabled={disabled}
                  onChange={(event) =>
                    update(row.id, { value: event.target.value })
                  }
                />
              )}
              <Checkbox
                label={t("config.secret")}
                checked={row.secret}
                disabled={disabled}
                onChange={(event) =>
                  update(row.id, { secret: event.target.checked })
                }
              />
              <IconButton
                icon="x"
                size={32}
                label={t("config.remove", { key: row.key || "…" })}
                disabled={disabled}
                onClick={() => onChange(rows.filter((r) => r.id !== row.id))}
              />
            </Row>
          );
        })}
        <Hint>{t("add.env_hint")}</Hint>
        <Row>
          <Button
            size={32}
            disabled={disabled}
            onClick={() =>
              onChange([
                ...rows,
                { id: nextId, key: "", value: "", secret: true },
              ])
            }
          >
            {t("config.add")}
          </Button>
        </Row>
      </Stack>
    </div>
  );
}
