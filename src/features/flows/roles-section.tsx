"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  ErrorBlock,
  Field,
  Hint,
  IconButton,
  Pane,
  Row,
  Skeleton,
  Stack,
  Table,
  TableScroll,
  Td,
  TextInput,
  TextLink,
  Th,
} from "@/components/ui";
import {
  assignRoleHolder,
  type ConductorRole,
  createConductorRole,
  deleteConductorRole,
  updateConductorRoleLabel,
} from "@/lib/core/api";
import type { Resource } from "@/lib/use-resource";

/** Renaming changes the label only; the key stays, so steps keep resolving. */
function RenameRole({
  role,
  onChanged,
}: {
  role: ConductorRole;
  onChanged: () => void;
}) {
  const t = useTranslations("workflows");
  const [label, setLabel] = useState(role.label);
  const next = label.trim();
  return (
    <ConfirmAction
      level={1}
      title={t("role.rename_title", { key: role.key })}
      confirmLabel={t("role.rename_confirm")}
      confirmVariant="primary"
      trigger={({ start, busy }) => (
        <TextLink
          onClick={() => {
            if (busy) return;
            setLabel(role.label);
            start();
          }}
        >
          {t("role.rename_short")}
        </TextLink>
      )}
      onConfirm={async () => {
        if (!next || next === role.label) return;
        await updateConductorRoleLabel(role.key, next);
        onChanged();
      }}
    >
      <Field label={t("role.label")} required>
        <TextInput
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
      </Field>
    </ConfirmAction>
  );
}

/** A role that a step still names is refused by the server (`role_in_use`). */
function DeleteRole({
  role,
  onChanged,
}: {
  role: ConductorRole;
  onChanged: () => void;
}) {
  const t = useTranslations("workflows");
  return (
    <ConfirmAction
      level={1}
      tone="warn"
      title={t("role.delete_title", { key: role.key })}
      confirmLabel={t("role.delete_confirm")}
      trigger={({ start, busy }) => (
        <TextLink
          onClick={() => {
            if (!busy) start();
          }}
        >
          {t("role.delete_short")}
        </TextLink>
      )}
      onConfirm={async () => {
        await deleteConductorRole(role.key);
        onChanged();
      }}
    >
      <Hint>{t("role.delete_body", { count: role.holders.length })}</Hint>
    </ConfirmAction>
  );
}

function RoleRow({
  role,
  onChanged,
  onError,
}: {
  role: ConductorRole;
  onChanged: () => void;
  onError: (error: unknown) => void;
}) {
  const t = useTranslations("workflows");
  const [holder, setHolder] = useState("");
  const [busy, setBusy] = useState(false);

  const assign = async (holderId: string, action: "add" | "remove") => {
    if (!holderId.trim()) return;
    setBusy(true);
    await assignRoleHolder(role.key, holderId.trim(), action)
      .then((result) => {
        if (action === "add") setHolder("");
        onChanged();
        return result;
      })
      .catch(onError);
    setBusy(false);
  };

  return (
    <tr>
      <Td strong>
        <div className="flex flex-col gap-2">
          <Row gap={6}>
            <span className="text-14 font-medium text-ink">{role.label}</span>
            <RenameRole role={role} onChanged={onChanged} />
            <DeleteRole role={role} onChanged={onChanged} />
          </Row>
          <Code size={12} color="meta">
            {role.key}
          </Code>
          {role.description && <Hint>{role.description}</Hint>}
        </div>
      </Td>
      <Td>{role.scope ?? "–"}</Td>
      <Td>
        {role.holders.length === 0 ? (
          <Hint>{t("role.no_holder")}</Hint>
        ) : (
          <Row gap={8}>
            {role.holders.map((item) => (
              <span key={item} className="inline-flex items-center gap-4">
                <Code size={13} color="text">
                  {item}
                </Code>
                <IconButton
                  icon="x"
                  size={26}
                  disabled={busy}
                  label={t("role.remove_holder", { holder: item })}
                  onClick={() => void assign(item, "remove")}
                />
              </span>
            ))}
          </Row>
        )}
      </Td>
      <Td>
        <Row gap={8}>
          <TextInput
            className="min-w-160 flex-1"
            aria-label={t("role.holder")}
            placeholder={t("role.holder_placeholder")}
            value={holder}
            onChange={(event) => setHolder(event.target.value)}
          />
          <Button
            size={32}
            disabled={!holder.trim() || busy}
            onClick={() => void assign(holder, "add")}
          >
            {t("role.add_holder")}
          </Button>
        </Row>
      </Td>
    </tr>
  );
}

/** Roles resolve live to their holders; moving the baton reroutes open requests. */
export function RolesSection({
  roles,
}: {
  roles: Resource<{ roles: ConductorRole[] }>;
}) {
  const t = useTranslations("workflows");
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [failure, setFailure] = useState<unknown>(undefined);

  const refresh = () => {
    setFailure(undefined);
    void roles.reload();
  };

  const create = async () => {
    setCreating(true);
    setFailure(undefined);
    await createConductorRole(key.trim(), label.trim())
      .then(() => {
        setKey("");
        setLabel("");
        void roles.reload();
        return undefined;
      })
      .catch((error: unknown) => setFailure(error));
    setCreating(false);
  };

  return (
    <Stack gap={20}>
      <Pane flush title={t("role.title")} description={t("role.subtitle")}>
        {roles.error !== undefined && roles.data === undefined ? (
          <ErrorBlock
            what={t("role.load_error")}
            error={roles.error}
            onRetry={() => void roles.reload()}
          />
        ) : roles.data === undefined ? (
          <Skeleton height={120} />
        ) : roles.data.roles.length === 0 ? (
          <div className="p-16">
            <Hint>{t("role.empty")}</Hint>
          </div>
        ) : (
          <TableScroll>
            <Table rowHeight={52}>
              <thead>
                <tr>
                  <Th className="w-220">{t("role.col_role")}</Th>
                  <Th className="w-100">{t("role.col_scope")}</Th>
                  <Th>{t("role.col_holders")}</Th>
                  <Th className="w-300" />
                </tr>
              </thead>
              <tbody>
                {roles.data.roles.map((role) => (
                  <RoleRow
                    key={role.key}
                    role={role}
                    onChanged={refresh}
                    onError={setFailure}
                  />
                ))}
              </tbody>
            </Table>
          </TableScroll>
        )}
      </Pane>
      <Pane title={t("role.create_title")}>
        <Stack>
          <Row gap={12} align="end">
            <Field label={t("role.key")} required>
              <TextInput
                mono
                className="w-220"
                placeholder="approver.release"
                value={key}
                onChange={(event) => setKey(event.target.value)}
              />
            </Field>
            <Field label={t("role.label")} required>
              <TextInput
                className="w-220"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
            </Field>
            <Button
              loading={creating}
              disabled={!key.trim() || !label.trim() || creating}
              onClick={() => void create()}
            >
              {t("role.create")}
            </Button>
          </Row>
          {failure !== undefined && <ErrorBlock error={failure} />}
        </Stack>
      </Pane>
    </Stack>
  );
}
