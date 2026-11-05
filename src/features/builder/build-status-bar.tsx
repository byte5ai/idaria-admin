"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Hint,
  Mono,
  Pane,
  ProgressBeam,
  Row,
  Spacer,
  Stack,
  Status,
  Table,
  TableScroll,
  Td,
  TextLink,
  Th,
} from "@/components/ui";

import { useShell } from "./shell-context";
import { useWorkspace } from "./workspace-context";

export function BuildStatusBar() {
  const t = useTranslations("builder");
  const { build } = useWorkspace();
  const { busStatus, fixBuild } = useShell();
  const [open, setOpen] = useState(false);

  const failed = build.phase === "failed";
  const errors = failed ? build.errors : [];

  return (
    <Stack gap={10}>
      <Row gap={14}>
        <Hint>{t("build.label")}</Hint>
        {busStatus === "open" ? (
          <Status tone="ok">{t("build.bus_live")}</Status>
        ) : busStatus === "error" ? (
          <Status tone="warn">{t("build.bus_reconnecting")}</Status>
        ) : (
          <Status tone="rest">{t("build.bus_idle")}</Status>
        )}
        {build.phase === "idle" && (
          <Status tone="rest">{t("build.idle")}</Status>
        )}
        {build.phase === "ok" && (
          <Status tone="ok">{t("build.ok", { buildN: build.buildN })}</Status>
        )}
        {failed && (
          <Status tone="down">
            {build.errorCount > 0
              ? t("build.failed", { count: build.errorCount })
              : t("build.failed_plain")}
          </Status>
        )}
        {failed && build.reason && <Hint>{build.reason}</Hint>}
        <Spacer />
        {errors.length > 0 && (
          <TextLink onClick={() => setOpen((current) => !current)}>
            {open ? t("build.hide_errors") : t("build.show_errors")}
          </TextLink>
        )}
        {failed && (
          <Button size={32} variant="primary" onClick={fixBuild}>
            {t("button.fix_with_builder")}
          </Button>
        )}
      </Row>
      {build.phase === "building" && (
        <ProgressBeam label={t("build.building")} />
      )}
      {failed && open && errors.length > 0 && (
        <Pane flush>
          <TableScroll>
            <Table>
              <thead>
                <tr>
                  <Th>{t("build.column_file")}</Th>
                  <Th className="w-100">{t("build.column_code")}</Th>
                  <Th>{t("build.column_message")}</Th>
                </tr>
              </thead>
              <tbody>
                {errors.map((error) => (
                  <tr
                    key={`${error.file}:${error.line}:${error.column}:${error.code}`}
                  >
                    <Td>
                      <Mono size={12} color="text">
                        {error.file}:{error.line}:{error.column}
                      </Mono>
                    </Td>
                    <Td>
                      <Mono size={12} color="text">
                        {error.code}
                      </Mono>
                    </Td>
                    <Td>{error.message}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableScroll>
        </Pane>
      )}
    </Stack>
  );
}
