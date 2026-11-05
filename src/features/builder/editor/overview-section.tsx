"use client";

import { useTranslations } from "next-intl";

import { Code, Fact, FactGrid, Pane, Prose, Stack } from "@/components/ui";

import { useWorkspace } from "../workspace-context";

const EMPTY = "–";

export function OverviewSection() {
  const t = useTranslations("builder.editor");
  const { draft } = useWorkspace();
  const { spec } = draft;
  const slotKeys = Object.keys(draft.slots);
  const count = (value: number) => (value === 0 ? t("overview.none") : value);

  return (
    <Stack gap={16}>
      <Pane title={t("overview.title_identity")} pad={16}>
        <FactGrid columns={4}>
          <Fact label={t("overview.id")}>
            {spec.id ? <Code>{spec.id}</Code> : EMPTY}
          </Fact>
          <Fact label={t("overview.name")}>{spec.name || EMPTY}</Fact>
          <Fact label={t("overview.author")}>{spec.author || EMPTY}</Fact>
          <Fact label={t("overview.version")}>
            {spec.version ? <Code>{spec.version}</Code> : EMPTY}
          </Fact>
          <Fact label={t("overview.template")}>
            {spec.template ? <Code>{spec.template}</Code> : EMPTY}
          </Fact>
          <Fact label={t("overview.category")}>{spec.category || EMPTY}</Fact>
          <Fact label={t("overview.domain")}>
            {spec.domain ? <Code>{spec.domain}</Code> : EMPTY}
          </Fact>
          <Fact label={t("overview.skill_role")}>
            {spec.skill?.role || EMPTY}
          </Fact>
        </FactGrid>
      </Pane>
      <Pane title={t("overview.title_scope")} pad={16}>
        <FactGrid columns={4}>
          <Fact label={t("overview.tools")}>
            <span className="tabular-nums">
              {count(spec.tools?.length ?? 0)}
            </span>
          </Fact>
          <Fact label={t("overview.slots")}>
            <span className="tabular-nums">{count(slotKeys.length)}</span>
          </Fact>
          <Fact label={t("overview.depends_on")}>
            <span className="tabular-nums">
              {count(spec.depends_on?.length ?? 0)}
            </span>
          </Fact>
          <Fact label={t("overview.setup_fields")}>
            <span className="tabular-nums">
              {count(spec.setup_fields?.length ?? 0)}
            </span>
          </Fact>
          <Fact label={t("overview.outbound")}>
            <span className="tabular-nums">
              {count(spec.network?.outbound?.length ?? 0)}
            </span>
          </Fact>
        </FactGrid>
      </Pane>
      <Pane title={t("overview.title_text")} pad={16}>
        <Stack>
          <Fact label={t("overview.description")}>
            <Prose>{spec.description || EMPTY}</Prose>
          </Fact>
          <Fact label={t("overview.when_to_use")}>
            <Prose>{spec.playbook?.when_to_use || EMPTY}</Prose>
          </Fact>
          <Fact label={t("overview.slot_keys")}>
            {slotKeys.length > 0 ? (
              <span className="flex flex-wrap gap-10">
                {slotKeys.map((key) => (
                  <Code key={key}>{key}</Code>
                ))}
              </span>
            ) : (
              EMPTY
            )}
          </Fact>
        </Stack>
      </Pane>
    </Stack>
  );
}
