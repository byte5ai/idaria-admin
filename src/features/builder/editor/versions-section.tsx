"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  Button,
  Checkbox,
  Code,
  ConfirmAction,
  EmptyState,
  ErrorBlock,
  Field,
  Hint,
  InlineNotice,
  Menu,
  Modal,
  Pane,
  Row,
  Stack,
  Status,
  type StatusTone,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  TextArea,
  Th,
  Tr,
} from "@/components/ui";
import {
  captureSnapshot,
  getSnapshotDiff,
  listSnapshots,
  markSnapshotDeployReady,
  rollbackSnapshot,
  snapshotDownloadUrl,
} from "@/lib/core/api";
import type {
  SnapshotAssetStatus,
  SnapshotSummary,
} from "@/lib/core/snapshot-types";
import { useResource } from "@/lib/use-resource";

import { useWorkspace } from "../workspace-context";
import { AuditTimeline } from "./audit-timeline";
import { errorText } from "./shared";

const HASH_PREFIX = 12;
const NOTICE_MS = 3200;

function download(url: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = "";
  link.click();
}

const DIFF_TONE: Record<SnapshotAssetStatus, StatusTone> = {
  added: "ok",
  removed: "down",
  modified: "warn",
  identical: "rest",
};

type Notice = { tone: "info" | "down"; text: string };

function CaptureModal({
  draftId,
  onClose,
  onDone,
}: {
  draftId: string;
  onClose: () => void;
  onDone: (message: string) => Promise<void>;
}) {
  const t = useTranslations("builder.editor");
  const [notes, setNotes] = useState("");
  const [vendor, setVendor] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const trimmed = notes.trim();
    await captureSnapshot(draftId, {
      vendor,
      ...(trimmed ? { notes: trimmed } : {}),
    })
      .then((response) =>
        onDone(
          response.was_existing
            ? t("version.no_difference")
            : t("version.created", {
                hash: response.bundle_hash.slice(0, HASH_PREFIX),
              }),
        ),
      )
      .catch((err: unknown) => setError(errorText(err)));
    setBusy(false);
  };

  return (
    <Modal
      open
      width={520}
      title={t("version.create_title")}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("button.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={() => void submit()}
          >
            {t("version.create_confirm")}
          </Button>
        </>
      }
    >
      <Stack>
        <Field label={t("version.note")}>
          <TextArea
            rows={3}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </Field>
        <Checkbox
          label={t("version.vendor")}
          description={t("version.vendor_hint")}
          checked={vendor}
          onChange={(event) => setVendor(event.target.checked)}
        />
        {error && (
          <span role="alert" className="text-13 text-status-danger">
            {error}
          </span>
        )}
      </Stack>
    </Modal>
  );
}

function DiffModal({
  draftId,
  snapshot,
  onClose,
}: {
  draftId: string;
  snapshot: SnapshotSummary;
  onClose: () => void;
}) {
  const t = useTranslations("builder.editor");
  const diff = useResource(
    () => getSnapshotDiff(draftId, snapshot.snapshot_id, "live"),
    [draftId, snapshot.snapshot_id],
  );
  const short = (hash: string | null) =>
    hash ? hash.slice(0, HASH_PREFIX) : "–";

  return (
    <Modal
      open
      width={640}
      title={t("version.diff_title")}
      description={t("version.diff_description", {
        hash: snapshot.bundle_hash.slice(0, HASH_PREFIX),
      })}
      onClose={onClose}
    >
      {diff.error !== undefined && !diff.data ? (
        <ErrorBlock error={diff.error} onRetry={() => void diff.reload()} />
      ) : diff.data?.diffs.length === 0 ? (
        <Hint>{t("version.diff_empty")}</Hint>
      ) : (
        <TableScroll vertical className="max-h-420">
          <Table stickyHead>
            <thead>
              <tr>
                <Th>{t("version.diff_path")}</Th>
                <Th>{t("version.diff_status")}</Th>
                <Th>{t("version.diff_snapshot")}</Th>
                <Th>{t("version.diff_live")}</Th>
              </tr>
            </thead>
            <tbody>
              {!diff.data ? (
                <TableSkeletonRows rows={4} columns={4} />
              ) : (
                diff.data.diffs.map((entry) => (
                  <Tr key={entry.path}>
                    <Td strong>
                      <Code>{entry.path}</Code>
                    </Td>
                    <Td>
                      <Status tone={DIFF_TONE[entry.status]}>
                        {t(`version.diff_${entry.status}`)}
                      </Status>
                    </Td>
                    <Td>
                      <Code color="text">{short(entry.base_sha256)}</Code>
                    </Td>
                    <Td>
                      <Code color="text">{short(entry.target_sha256)}</Code>
                    </Td>
                  </Tr>
                ))
              )}
            </tbody>
          </Table>
        </TableScroll>
      )}
    </Modal>
  );
}

function SnapshotRow({
  draftId,
  snapshot,
  onDiff,
  onChanged,
  onFailed,
}: {
  draftId: string;
  snapshot: SnapshotSummary;
  onDiff: () => void;
  onChanged: (message: string) => Promise<void>;
  onFailed: (message: string) => void;
}) {
  const t = useTranslations("builder.editor");
  const format = useFormatter();
  const hash = snapshot.bundle_hash.slice(0, HASH_PREFIX);
  const url = snapshotDownloadUrl(draftId, snapshot.snapshot_id);

  const markReady = () =>
    void markSnapshotDeployReady(draftId, snapshot.snapshot_id)
      .then(() => onChanged(t("version.marked")))
      .catch((err: unknown) => onFailed(errorText(err)));

  return (
    <Tr>
      <Td>
        {format.dateTime(new Date(snapshot.created_at), {
          dateStyle: "short",
          timeStyle: "short",
        })}
      </Td>
      <Td strong>
        <Code>{hash}</Code>
      </Td>
      <Td>{snapshot.created_by}</Td>
      <Td>{snapshot.notes || "–"}</Td>
      <Td>
        {snapshot.is_deploy_ready ? (
          <Status tone="ok">{t("version.deploy_ready")}</Status>
        ) : (
          <Status tone="rest">{t("version.not_ready")}</Status>
        )}
      </Td>
      <Td align="right">
        <ConfirmAction
          level={3}
          tone="down"
          title={t("version.rollback_title")}
          confirmLabel={t("version.rollback_confirm")}
          acknowledgeLabel={t("version.rollback_acknowledge")}
          typeValue={hash}
          typeLabel={t("version.rollback_type", { hash })}
          onConfirm={async () => {
            const response = await rollbackSnapshot(
              draftId,
              snapshot.snapshot_id,
            );
            await onChanged(
              t("version.rolled_back", {
                count: response.diverged_assets.length,
              }),
            );
          }}
          trigger={({ start }) => (
            <Menu
              label={t("version.actions")}
              items={[
                { label: t("version.diff"), onSelect: onDiff },
                {
                  label: t("version.mark_ready"),
                  disabled: snapshot.is_deploy_ready,
                  onSelect: markReady,
                },
                {
                  label: t("version.download_plugin"),
                  icon: "download",
                  onSelect: () => download(url),
                },
                {
                  label: t("version.download_bundle"),
                  icon: "download",
                  onSelect: () => download(`${url}?format=bundle`),
                },
                {
                  label: t("version.rollback"),
                  danger: true,
                  onSelect: start,
                },
              ]}
            />
          )}
        >
          {t("version.rollback_body")}
        </ConfirmAction>
      </Td>
    </Tr>
  );
}

export function VersionsSection() {
  const t = useTranslations("builder.editor");
  const { draft } = useWorkspace();
  const draftId = draft.id;
  const snapshots = useResource(() => listSnapshots(draftId), [draftId]);
  const { reload } = snapshots;
  const [capture, setCapture] = useState(false);
  const [diff, setDiff] = useState<SnapshotSummary | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const show = useCallback((next: Notice) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    setNotice(next);
    if (next.tone === "info") {
      timer.current = window.setTimeout(() => setNotice(null), NOTICE_MS);
    }
  }, []);

  const changed = useCallback(
    async (message: string) => {
      show({ tone: "info", text: message });
      await reload();
    },
    [reload, show],
  );

  const list = snapshots.data?.snapshots;

  return (
    <Stack gap={16}>
      {notice && (
        <InlineNotice
          tone={notice.tone}
          title={notice.text}
          onDismiss={() => setNotice(null)}
        />
      )}
      {snapshots.error !== undefined && !list ? (
        <ErrorBlock
          title={t("version.title")}
          error={snapshots.error}
          onRetry={() => void reload()}
        />
      ) : list?.length === 0 ? (
        <EmptyState
          title={t("version.title")}
          message={t("version.empty")}
          hint={t("version.empty_hint")}
          action={
            <Row>
              <Button size={32} onClick={() => setCapture(true)}>
                {t("version.create")}
              </Button>
            </Row>
          }
        />
      ) : (
        <Pane
          flush
          title={t("version.title")}
          description={t("version.description")}
          actions={
            <Button size={32} icon="plus" onClick={() => setCapture(true)}>
              {t("version.create")}
            </Button>
          }
        >
          <TableScroll>
            <Table className="min-w-760">
              <thead>
                <tr>
                  <Th>{t("version.column_created")}</Th>
                  <Th>{t("version.column_hash")}</Th>
                  <Th>{t("version.column_by")}</Th>
                  <Th>{t("version.column_note")}</Th>
                  <Th>{t("version.column_status")}</Th>
                  <Th className="w-40" />
                </tr>
              </thead>
              <tbody>
                {!list ? (
                  <TableSkeletonRows rows={3} columns={6} />
                ) : (
                  list.map((snapshot) => (
                    <SnapshotRow
                      key={snapshot.snapshot_id}
                      draftId={draftId}
                      snapshot={snapshot}
                      onDiff={() => setDiff(snapshot)}
                      onChanged={changed}
                      onFailed={(text) => show({ tone: "down", text })}
                    />
                  ))
                )}
              </tbody>
            </Table>
          </TableScroll>
        </Pane>
      )}
      <AuditTimeline draftId={draftId} />
      {capture && (
        <CaptureModal
          draftId={draftId}
          onClose={() => setCapture(false)}
          onDone={async (message) => {
            setCapture(false);
            await changed(message);
          }}
        />
      )}
      {diff && (
        <DiffModal
          draftId={draftId}
          snapshot={diff}
          onClose={() => setDiff(null)}
        />
      )}
    </Stack>
  );
}
