"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import {
  Button,
  Code,
  ConfirmAction,
  EmptyState,
  Field,
  Hint,
  Icon,
  IconButton,
  Pane,
  Row,
  Stack,
  Switch,
  TextInput,
  TextLink,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import type { JsonPatch, UiRoute } from "@/lib/core/builder-types";

import { useWorkspace } from "../workspace-context";
import { PageForm } from "./page-form";
import { SaveStatus, snakeKey, useSaveState, useSortableRows } from "./shared";
import { SlotCodeEditor } from "./slot-code-editor";

const ADMIN_UI_SLOT = "admin-ui-body";
const DEFAULT_ADMIN_PATH = "/api/<slug>/admin/index.html";

function adminScaffold(hint: string): string {
  return `<!-- #region builder:admin-ui-body -->
<main class="harness-main">
  <h1 class="harness-h1">{{AGENT_NAME}}</h1>
  <p class="harness-text">{{AGENT_DESCRIPTION_DE}}</p>
  <p class="harness-text">
    ${hint}
  </p>
</main>
<!-- #endregion -->`;
}

export function nextRouteId(
  routes: readonly Pick<UiRoute, "id" | "path" | "tab_label">[],
): string {
  for (let n = 1; ; n += 1) {
    const id = n === 1 ? "dashboard" : `page-${n}`;
    const label = humanize(id);
    if (
      !routes.some(
        (route) =>
          route.id === id ||
          route.path === `/${id}` ||
          route.tab_label === label,
      )
    )
      return id;
  }
}

function humanize(id: string): string {
  return id
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function AdminPage({ send }: { send: (patches: JsonPatch[]) => void }) {
  const t = useTranslations("builder.editor");
  const { draft, readOnly } = useWorkspace();
  const path = draft.spec.admin_ui_path;
  const enabled = typeof path === "string" && path.length > 0;
  const [value, setValue] = useState(path ?? "");
  const [seen, setSeen] = useState(path);
  if (seen !== path) {
    setSeen(path);
    setValue(path ?? "");
  }

  return (
    <Pane
      pad={16}
      title={t("surface.admin_title")}
      description={t("surface.admin_description")}
    >
      <Stack>
        <Switch
          label={t("surface.admin_toggle")}
          description={t("surface.admin_toggle_hint")}
          checked={enabled}
          disabled={readOnly}
          onChange={(on) =>
            send([
              on
                ? {
                    op: "add",
                    path: "/admin_ui_path",
                    value: DEFAULT_ADMIN_PATH,
                  }
                : { op: "remove", path: "/admin_ui_path" },
            ])
          }
        />
        {enabled ? (
          <>
            <Field label={t("surface.admin_path")}>
              <TextInput
                mono
                value={value}
                disabled={readOnly}
                onChange={(event) => setValue(event.target.value)}
                onBlur={() => {
                  if (value && value !== path) {
                    send([{ op: "add", path: "/admin_ui_path", value }]);
                  }
                }}
              />
            </Field>
            <SlotCodeEditor
              key={ADMIN_UI_SLOT}
              slotKey={ADMIN_UI_SLOT}
              language="html"
              height={280}
              fallback={adminScaffold(t("surface.admin_scaffold"))}
              label={t("surface.admin_body")}
              hint={t("surface.admin_body_hint")}
            />
            <Hint>{t("surface.admin_contract")}</Hint>
          </>
        ) : (
          <Hint>{t("surface.admin_off")}</Hint>
        )}
      </Stack>
    </Pane>
  );
}

function DashboardPages({ send }: { send: (patches: JsonPatch[]) => void }) {
  const t = useTranslations("builder.editor");
  const { draft, readOnly } = useWorkspace();
  const routes = draft.spec.ui_routes ?? [];
  const tools = draft.spec.tools ?? [];
  const [expanded, setExpanded] = useState<string | null>(null);

  const add = () => {
    const id = nextRouteId(routes);
    const route: UiRoute = {
      id,
      path: `/${id}`,
      tab_label: humanize(id),
      page_title: humanize(id),
      refresh_seconds: 60,
      render_mode: "library",
      ui_template: "list-card",
      interactive: false,
      item_template: { title: "${item.title}" },
    };
    send([
      routes.length === 0 && !draft.spec.ui_routes
        ? { op: "add", path: "/ui_routes", value: [route] }
        : { op: "add", path: "/ui_routes/-", value: route },
    ]);
    setExpanded(id);
  };

  const move = (from: number, to: number) => {
    const moved = routes[from];
    if (!moved) return;
    send([
      { op: "remove", path: `/ui_routes/${from}` },
      { op: "add", path: `/ui_routes/${to}`, value: moved },
    ]);
  };

  const sortable = useSortableRows(routes.length, move, readOnly);

  if (routes.length === 0) {
    return (
      <EmptyState
        title={t("surface.pages_title")}
        message={t("surface.pages_empty")}
        hint={t("surface.pages_empty_hint")}
        action={
          <TextLink icon="plus" disabled={readOnly} onClick={add}>
            {t("surface.pages_add_first")}
          </TextLink>
        }
      />
    );
  }

  return (
    <Pane
      flush
      title={t("surface.pages_title")}
      description={t("surface.pages_description")}
      actions={
        <Button size={32} icon="plus" disabled={readOnly} onClick={add}>
          {t("surface.pages_add")}
        </Button>
      }
    >
      {routes.map((route, index) => {
        const open = expanded === route.id;
        return (
          <div
            key={route.id}
            className={cn(
              "border-b border-b-line",
              sortable.over === index &&
                sortable.dragging !== index &&
                "bg-surface",
            )}
            {...sortable.rowProps(index)}
          >
            <div className="flex min-w-0 items-center gap-8 px-14 py-8">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setExpanded(open ? null : route.id)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-8 border-0 bg-transparent p-0 text-left text-14 text-ink"
              >
                <Icon
                  name={open ? "chevron-down" : "chevron-right"}
                  size={12}
                  className="text-dim"
                />
                <span className="min-w-0 truncate">
                  {route.tab_label || route.id}
                </span>
                <Code size={12} color="meta">
                  {route.path}
                </Code>
              </button>
              <Hint>{t(`page.mode_${snakeKey(route.render_mode)}`)}</Hint>
              <ConfirmAction
                level={1}
                title={t("surface.page_delete_title", {
                  name: route.tab_label || route.id,
                })}
                confirmLabel={t("surface.page_delete_confirm")}
                onConfirm={async () => {
                  send([{ op: "remove", path: `/ui_routes/${index}` }]);
                  setExpanded(null);
                }}
                trigger={({ start }) => (
                  <IconButton
                    icon="x"
                    size={26}
                    disabled={readOnly}
                    label={t("surface.page_delete")}
                    onClick={start}
                  />
                )}
              >
                {t("surface.page_delete_body")}
              </ConfirmAction>
            </div>
            {open && (
              <div className="border-t border-t-line px-14 py-16">
                <PageForm
                  route={route}
                  tools={tools}
                  takenIds={routes.map((entry) => entry.id)}
                  onRenamed={setExpanded}
                  onPatch={(patches) =>
                    send(
                      patches.map((patch) => ({
                        ...patch,
                        path: `/ui_routes/${index}${patch.path}`,
                      })),
                    )
                  }
                />
              </div>
            )}
          </div>
        );
      })}
    </Pane>
  );
}

export function UiSurfacesSection() {
  const t = useTranslations("builder.editor");
  const { patchSpec } = useWorkspace();
  const save = useSaveState();
  const send = (patches: JsonPatch[]) => {
    void save.track(() => patchSpec(patches));
  };

  return (
    <Stack gap={16}>
      <Row justify="between">
        <Hint>{t("surface.description")}</Hint>
        <SaveStatus state={save.state} />
      </Row>
      <AdminPage send={send} />
      <DashboardPages send={send} />
    </Stack>
  );
}
