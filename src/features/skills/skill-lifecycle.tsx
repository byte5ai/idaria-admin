"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  EmptyState,
  Field,
  Hint,
  Page,
  PageHeader,
  Pane,
  Row,
  Select,
  Stack,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  TextInput,
  Th,
  Tr,
} from "@/components/ui";
import {
  type AdminSkillDto,
  listAdminSkills,
  promoteSkill,
  type SkillLifecycleStatus,
} from "@/lib/core/admin-skills";
import { useResource } from "@/lib/use-resource";

import { CodedError } from "../shared/coded-error";
import { shortDateTime } from "../shared/date-text";
import {
  isKnownStatus,
  notPromotableReason,
  type PromotionKind,
  promotionTarget,
} from "./lifecycle-text";
import { SKILLS_PATH, SkillViewTabs } from "./skill-view-tabs";

const STATUS_TONE: Record<SkillLifecycleStatus, StatusTone> = {
  draft: "rest",
  reviewed: "neutral",
  published: "ok",
  archived: "rest",
};

function PromoteForm({
  skill,
  onPromoted,
}: {
  skill: AdminSkillDto;
  onPromoted: () => Promise<unknown>;
}) {
  const t = useTranslations("skills");
  const [kind, setKind] = useState<PromotionKind>("group");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<unknown>(undefined);
  const target = promotionTarget(kind, reference);
  const label = kind === "group" ? t("promote.group_ref") : t("promote.org_id");

  const submit = async () => {
    if (!target) return;
    setError(undefined);
    await promoteSkill(skill.id, target)
      .then(() => {
        setReference("");
        return onPromoted();
      })
      // The dialog closes; the sentence for the code stands under the row.
      .catch((cause: unknown) => setError(cause));
  };

  return (
    <Stack gap={8}>
      <Row gap={8}>
        <Select<PromotionKind>
          aria-label={t("promote.kind_label")}
          className="w-140"
          value={kind}
          onChange={setKind}
          options={[
            { value: "group", label: t("promote.kind.group") },
            { value: "org", label: t("promote.kind.org") },
          ]}
        />
        <Field label="" className="w-200">
          <TextInput
            mono
            aria-label={label}
            placeholder={label}
            value={reference}
            onChange={(event) => setReference(event.target.value)}
          />
        </Field>
        <ConfirmAction
          level={kind === "org" ? 2 : 1}
          tone="warn"
          title={t("promote.confirm_title", { name: skill.name })}
          confirmLabel={t("promote.submit")}
          acknowledgeLabel={t("promote.acknowledge")}
          onConfirm={submit}
          trigger={({ start, busy }) => (
            <Button
              size={32}
              loading={busy}
              disabled={target === null}
              onClick={start}
            >
              {t("promote.submit")}
            </Button>
          )}
        >
          <span className="text-14 leading-[1.5] text-text">
            {t(`promote.confirm_text.${kind}`, { id: reference.trim() })}
          </span>
        </ConfirmAction>
      </Row>
      {error != null && (
        <CodedError
          error={error}
          codes={{
            "skill_promotion.not_eligible": t("promote.error_not_eligible"),
            "skill_promotion.not_found": t("promote.error_not_found"),
            "skill_promotion.transition_rejected": t("promote.error_rejected"),
            "skill_promotion.invalid_request": t("promote.error_invalid"),
            "skill_promotion.automation_blocked": t("promote.error_automation"),
          }}
        />
      )}
    </Stack>
  );
}

function SkillRow({
  skill,
  onPromoted,
}: {
  skill: AdminSkillDto;
  onPromoted: () => Promise<unknown>;
}) {
  const t = useTranslations("skills");
  const format = useFormatter();
  const status = skill.lifecycle_status;
  return (
    <Tr>
      <Td strong>
        {skill.name}
        <br />
        <Code size={12} color="meta">
          {skill.slug}
        </Code>
      </Td>
      <Td>
        {skill.owner_scope ? (
          <Code size={12} color="text">
            {skill.owner_scope}
          </Code>
        ) : (
          <Hint>{t("lifecycle.unowned")}</Hint>
        )}
      </Td>
      <Td>
        {isKnownStatus(status) ? (
          <Status tone={STATUS_TONE[status]}>
            {t(`lifecycle.status.${status}`)}
          </Status>
        ) : (
          <Code color="text">{status}</Code>
        )}
      </Td>
      <Td>
        {skill.required_capabilities === null ? (
          <Status tone="down">{t("lifecycle.capabilities_invalid")}</Status>
        ) : skill.required_capabilities.length === 0 ? (
          t("lifecycle.capabilities_none")
        ) : (
          <Code size={12} color="text">
            {skill.required_capabilities.join(", ")}
          </Code>
        )}
      </Td>
      <Td>
        {skill.manifest_signed_at ? (
          <Code color="text">
            {shortDateTime(skill.manifest_signed_at, format)}
          </Code>
        ) : (
          t("lifecycle.never_signed")
        )}
      </Td>
      <Td>
        {skill.promotable ? (
          <PromoteForm skill={skill} onPromoted={onPromoted} />
        ) : (
          <Hint>
            {t(`lifecycle.not_promotable.${notPromotableReason(skill)}`)}
          </Hint>
        )}
      </Td>
    </Tr>
  );
}

/** Home scope and lifecycle of every skill, and the promotion to a team or the organisation. */
export function SkillLifecycle() {
  const t = useTranslations("skills");
  const skills = useResource(() => listAdminSkills());
  const list = skills.data;

  return (
    <Page>
      <PageHeader
        title={t("title.page")}
        breadcrumbs={[
          { label: t("breadcrumb.capabilities") },
          { label: t("title.page"), href: SKILLS_PATH },
        ]}
        description={t("lifecycle.description")}
      />
      <SkillViewTabs view="lifecycle" />
      <Hint>{t("lifecycle.hint")}</Hint>
      {skills.error != null && !list ? (
        <CodedError
          title={t("lifecycle.load_failed")}
          error={skills.error}
          codes={{}}
          onRetry={() => void skills.reload()}
        />
      ) : list?.length === 0 ? (
        <EmptyState message={t("lifecycle.empty")} />
      ) : (
        <Pane flush>
          <TableScroll>
            <Table rowHeight={52} className="min-w-1000">
              <thead>
                <tr>
                  <Th>{t("lifecycle.skill")}</Th>
                  <Th className="w-200">{t("lifecycle.owner")}</Th>
                  <Th className="w-130">{t("lifecycle.state")}</Th>
                  <Th className="w-200">{t("lifecycle.capabilities")}</Th>
                  <Th className="w-140">{t("lifecycle.signed")}</Th>
                  <Th className="w-520">{t("lifecycle.promote")}</Th>
                </tr>
              </thead>
              <tbody>
                {!list && <TableSkeletonRows rows={4} columns={6} />}
                {list?.map((skill) => (
                  <SkillRow
                    key={skill.id}
                    skill={skill}
                    onPromoted={() => skills.reload()}
                  />
                ))}
              </tbody>
            </Table>
          </TableScroll>
        </Pane>
      )}
    </Page>
  );
}
