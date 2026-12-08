"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Button,
  Hint,
  Row,
  Stack,
  Status,
  Table,
  TableScroll,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { discoverMcpTools } from "@/lib/core/agent-builder";

import { McpError } from "../mcp-error";
import {
  type CatalogEntry,
  type CatalogTestResult,
  readingTestTools,
  testCatalogTool,
} from "./catalog-api";

type Outcome =
  | { kind: "pending" }
  | { kind: "ok"; result?: CatalogTestResult; count?: number }
  | { kind: "failed"; status: string; error?: unknown };

export type TestState = {
  list: Outcome;
  tools: Record<string, Outcome>;
};

const PENDING: Outcome = { kind: "pending" };

/**
 * Passed when the tool list was read, named at least one tool, and every
 * reading test tool answered ok.
 */
export function testPassed(entry: CatalogEntry, state: TestState): boolean {
  return (
    state.list.kind === "ok" &&
    (state.list.count ?? 0) > 0 &&
    readingTestTools(entry).every((tool) => state.tools[tool]?.kind === "ok")
  );
}

/**
 * Reads the tool list, then calls each reading test tool of the entry. The
 * verdict is the typed status (ADR 0206), never the text of the answer.
 */
export function useCatalogTest(serverId: string, entry: CatalogEntry) {
  const [state, setState] = useState<TestState>({ list: PENDING, tools: {} });
  const [running, setRunning] = useState(true);
  // A test tool the entry does not list as reading is never called.
  const testTools = useMemo(() => readingTestTools(entry), [entry]);

  // No state is set before the first await: the effect below may call it.
  const execute = useCallback(async () => {
    const listed = await discoverMcpTools(serverId)
      .then((node): Outcome => ({
        kind: "ok",
        count: node.discoveredTools.length,
      }))
      .catch((error: unknown): Outcome => ({
        kind: "failed",
        status: "list_failed",
        error,
      }));
    setState((current) => ({ ...current, list: listed }));
    for (const tool of testTools) {
      const outcome = await testCatalogTool(serverId, tool)
        .then((result): Outcome =>
          result.ok
            ? { kind: "ok", result }
            : { kind: "failed", status: result.status },
        )
        .catch((error: unknown): Outcome => ({
          kind: "failed",
          status: "call_failed",
          error,
        }));
      setState((current) => ({
        ...current,
        tools: { ...current.tools, [tool]: outcome },
      }));
    }
    setRunning(false);
  }, [serverId, testTools]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- test on open
    void execute();
  }, [execute]);

  const run = () => {
    setRunning(true);
    setState({ list: PENDING, tools: {} });
    void execute();
  };

  return { state, running, run };
}

function OutcomeCell({
  outcome,
  okText,
}: {
  outcome: Outcome;
  okText: string;
}) {
  const t = useTranslations("mcp");
  if (outcome.kind === "pending")
    return <Hint>{t("catalog.test_running")}</Hint>;
  if (outcome.kind === "ok") return <Status tone="ok">{okText}</Status>;
  return (
    <Status tone="down">
      {t.has(`catalog.test_status.${outcome.status}`)
        ? t(`catalog.test_status.${outcome.status}`)
        : outcome.status}
    </Status>
  );
}

export function TestStep({
  entry,
  test,
}: {
  entry: CatalogEntry;
  test: ReturnType<typeof useCatalogTest>;
}) {
  const t = useTranslations("mcp");
  const { state, running, run } = test;
  const testTools = readingTestTools(entry);
  const failures = [
    state.list,
    ...testTools.map((tool) => state.tools[tool] ?? PENDING),
  ].filter(
    (outcome): outcome is Extract<Outcome, { kind: "failed" }> =>
      outcome.kind === "failed" && outcome.error !== undefined,
  );
  return (
    <Stack gap={12}>
      <TableScroll>
        <Table rowHeight={44}>
          <thead>
            <tr>
              <Th>{t("catalog.test_check")}</Th>
              <Th>{t("catalog.test_tool")}</Th>
              <Th>{t("catalog.test_result")}</Th>
            </tr>
          </thead>
          <tbody>
            <Tr>
              <Td strong>{t("catalog.test_list")}</Td>
              <Td>
                <span className="font-mono">tools/list</span>
              </Td>
              <Td>
                <OutcomeCell
                  outcome={state.list}
                  okText={t("catalog.test_list_ok", {
                    count:
                      state.list.kind === "ok" ? (state.list.count ?? 0) : 0,
                  })}
                />
              </Td>
            </Tr>
            {testTools.map((tool) => (
              <Tr key={tool}>
                <Td strong>{t("catalog.test_read")}</Td>
                <Td>
                  <span className="font-mono">{tool}</span>
                </Td>
                <Td>
                  <OutcomeCell
                    outcome={state.tools[tool] ?? PENDING}
                    okText={t("catalog.test_read_ok")}
                  />
                </Td>
              </Tr>
            ))}
            {entry.tools.write.length > 0 && (
              <Tr muted>
                <Td strong>{t("catalog.test_write")}</Td>
                <Td>
                  {t("catalog.test_write_tools", {
                    count: entry.tools.write.length,
                  })}
                </Td>
                <Td>
                  <Hint>{t("catalog.test_write_skipped")}</Hint>
                </Td>
              </Tr>
            )}
          </tbody>
        </Table>
      </TableScroll>
      {failures.map((failure, index) => (
        <McpError key={index} error={failure.error} />
      ))}
      <Row gap={12}>
        <Button
          size={32}
          variant="secondary"
          disabled={running}
          onClick={() => void run()}
        >
          {t("catalog.test_again")}
        </Button>
        <Hint>{t("catalog.test_never_writes")}</Hint>
      </Row>
    </Stack>
  );
}
