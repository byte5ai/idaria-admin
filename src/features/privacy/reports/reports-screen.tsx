"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  CopyValue,
  EmptyState,
  ErrorBlock,
  Hint,
  InlineNotice,
  Page,
  PageHeader,
  Pane,
  Row,
  Segmented,
  Stack,
  Status,
  Table,
  TableScroll,
  TableSkeletonRows,
  Td,
  TextLink,
  Th,
  Tr,
} from "@/components/ui";
import { ApiError } from "@/lib/core/api";
import {
  listMissReports,
  type MissReportDto,
  type MissReportStatusFilter,
  resolveMissReport,
} from "@/lib/core/privacy-reports";
import { useResource } from "@/lib/use-resource";

import { shortTurnId } from "../evidence/receipt-text";
import { evidenceHref, REPORTS_PATH } from "../paths";
import { ReportDetail } from "./report-detail";

function ReportRow({
  report,
  busy,
  onResolve,
  onTermAdded,
}: {
  report: MissReportDto;
  busy: boolean;
  onResolve: () => void;
  onTermAdded: () => Promise<void>;
}) {
  const t = useTranslations("privacy_reports");
  const [open, setOpen] = useState(false);
  const format = useFormatter();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  const resolved = report.status === "resolved";
  return (
    <Tr
      muted={resolved}
      detail={
        open && !resolved ? (
          <ReportDetail
            report={report}
            resolving={busy}
            onResolve={onResolve}
            onTermAdded={onTermAdded}
          />
        ) : undefined
      }
    >
      <Td strong>
        <CopyValue value={report.term} label={t("table.copy")} />
      </Td>
      <Td>{report.description ?? t("row.none")}</Td>
      <Td>
        {t("row.reported", {
          reporter: report.reporter,
          when: when(report.createdAt),
        })}
      </Td>
      <Td>
        {report.turnId ? (
          <span title={t("row.turn_title", { id: report.turnId })}>
            <TextLink href={evidenceHref(report.turnId)}>
              <Code color="text">{shortTurnId(report.turnId)}</Code>
            </TextLink>
          </span>
        ) : (
          t("row.none")
        )}
      </Td>
      <Td>
        {resolved ? (
          <Stack gap={2}>
            <Status tone="rest">{t("status.resolved")}</Status>
            {report.resolvedAt && (
              <Hint>
                {t("row.resolved_by", {
                  by: report.resolvedBy ?? t("row.none"),
                  when: when(report.resolvedAt),
                })}
              </Hint>
            )}
          </Stack>
        ) : (
          <Button
            size={32}
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            {t(open ? "button.close" : "button.edit")}
          </Button>
        )}
      </Td>
    </Tr>
  );
}

export function ReportsScreen() {
  const t = useTranslations("privacy_reports");
  const [filter, setFilter] = useState<MissReportStatusFilter>("open");
  const [shown, setShown] = useState<MissReportStatusFilter>("open");
  const reports = useResource(async () => {
    const page = await listMissReports(filter);
    setShown(filter);
    return page;
  }, [filter]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [addedTerm, setAddedTerm] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(undefined);

  const resolve = async (id: string) => {
    setBusyId(id);
    setConflict(false);
    setAddedTerm(null);
    setError(undefined);
    await resolveMissReport(id)
      .then(() => reports.reload())
      .catch(async (cause: unknown) => {
        if (cause instanceof ApiError && cause.status === 409) {
          setConflict(true);
          await reports.reload();
          return;
        }
        setError(cause);
      });
    setBusyId(null);
  };

  const termAdded = async (report: MissReportDto) => {
    await resolve(report.id);
    setAddedTerm(report.term);
  };

  const items = reports.data?.items;
  // A failed filter change keeps the previous filter and its list.
  const failedSwitch = reports.error != null && !reports.loading;
  const selected = failedSwitch ? shown : filter;

  return (
    <Page>
      <PageHeader
        title={t("page.title")}
        breadcrumbs={[
          { label: t("page.section") },
          { label: t("page.title"), href: REPORTS_PATH },
        ]}
        description={t("page.description")}
      />
      <Row gap={12}>
        <Segmented
          aria-label={t("filter.label")}
          value={selected}
          onChange={setFilter}
          options={[
            { value: "open", label: t("filter.open") },
            { value: "resolved", label: t("filter.resolved") },
            { value: "all", label: t("filter.all") },
          ]}
        />
      </Row>
      {addedTerm !== null && (
        <InlineNotice
          tone="info"
          title={t("notice.term_added", { term: addedTerm })}
          onDismiss={() => setAddedTerm(null)}
        />
      )}
      {conflict && <InlineNotice tone="warn" title={t("notice.conflict")} />}
      {error != null && <ErrorBlock error={error} />}
      {failedSwitch && (
        <ErrorBlock
          title={t("error.list")}
          error={reports.error}
          onRetry={() => void reports.reload()}
        />
      )}
      {items?.length === 0 && !reports.loading ? (
        <EmptyState message={t(`empty.${selected}`)} />
      ) : (
        (items || reports.loading) && (
          <Pane flush>
            <TableScroll>
              <Table rowHeight={52} className="min-w-860">
                <thead>
                  <tr>
                    <Th>{t("table.term")}</Th>
                    <Th>{t("table.description")}</Th>
                    <Th>{t("table.reporter")}</Th>
                    <Th>{t("table.turn")}</Th>
                    <Th className="w-200">{t("table.status")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {!items && <TableSkeletonRows rows={3} columns={5} />}
                  {items?.map((report) => (
                    <ReportRow
                      key={report.id}
                      report={report}
                      busy={busyId === report.id}
                      onResolve={() => void resolve(report.id)}
                      onTermAdded={() => termAdded(report)}
                    />
                  ))}
                </tbody>
              </Table>
            </TableScroll>
          </Pane>
        )
      )}
    </Page>
  );
}
