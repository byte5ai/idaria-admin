"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import {
  Button,
  Counter,
  Icon,
  type IconName,
  Keycap,
  Mark,
  Monogram,
  Skeleton,
  Unfold,
  UNFOLD_EXIT_MS,
} from "@/components/ui";
import { useExitPresence } from "@/components/ui/use-exit-presence";
import { cn } from "@/lib/cn";

import {
  activeHref,
  allHrefs,
  type CountKey,
  DASHBOARD,
  HELP_HREF,
  type NavGroup,
  type NavLeaf,
} from "./nav-model";
import { type Identity, useSession } from "./session-provider";
import type { NavCounts } from "./use-nav-counts";

const LEAF =
  "flex shrink-0 items-center gap-10 rounded-menu border py-0 pr-10 text-14 no-underline transition-colors duration-150 ease-light";
const LEAF_LINK = "box-content h-32";
const LEAF_IDLE = "border-transparent bg-transparent font-normal hover:bg-lit";
const LEAF_ACTIVE = "border-line bg-lit font-medium shadow-lit";
const LEAF_LABEL =
  "min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap";

export function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

function NavCount({ count, label }: { count: number; label: string }) {
  return (
    <span aria-label={label} role="img">
      <Counter>{count}</Counter>
    </span>
  );
}

function TopLeaf({
  href,
  icon,
  label,
  active,
  onNavigate,
}: {
  href: string;
  icon: IconName;
  label: string;
  active: boolean;
  onNavigate: () => void;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : "false"}
      onClick={onNavigate}
      className={cn(
        LEAF,
        LEAF_LINK,
        "pl-10",
        active ? `${LEAF_ACTIVE} text-ink` : `${LEAF_IDLE} text-text`,
      )}
    >
      <Icon
        name={icon}
        size={15}
        className={active ? "text-ink" : "text-meta"}
      />
      <span className={LEAF_LABEL}>{label}</span>
    </Link>
  );
}

function GroupLeaf({
  item,
  active,
  count,
  onNavigate,
}: {
  item: NavLeaf;
  active: boolean;
  count: number;
  onNavigate: () => void;
}) {
  const t = useTranslations("shell");
  const label = item.labelKey ? t(`nav.${item.labelKey}`) : (item.label ?? "");
  return (
    <>
      <Link
        href={item.href}
        aria-current={active ? "page" : "false"}
        onClick={onNavigate}
        className={cn(
          LEAF,
          LEAF_LINK,
          "pl-35",
          active ? LEAF_ACTIVE : LEAF_IDLE,
          active ? "text-ink" : "text-text",
        )}
      >
        <span className={LEAF_LABEL}>{label}</span>
        {count > 0 && item.count && (
          <NavCount count={count} label={t(`count.${item.count}`, { count })} />
        )}
      </Link>
    </>
  );
}

function Group({
  group,
  open,
  containsActive,
  active,
  counts,
  onToggle,
  onNavigate,
}: {
  group: NavGroup;
  open: boolean;
  containsActive: boolean;
  active: string | undefined;
  counts: NavCounts;
  onToggle: () => void;
  onNavigate: () => void;
}) {
  const t = useTranslations("shell");
  const shown = useExitPresence(open, UNFOLD_EXIT_MS);
  // The group of the current page is simply there on load.
  const [startedOpen, setStartedOpen] = useState(open);
  if (startedOpen && !open) setStartedOpen(false);
  const countOf = (key: CountKey | undefined) => (key ? (counts[key] ?? 0) : 0);
  const sum = group.items.reduce(
    (total, item) => total + countOf(item.count),
    0,
  );
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={cn(
          "flex h-32 w-full shrink-0 cursor-pointer items-center gap-10 rounded-menu border-0 bg-transparent px-10 py-0 text-left text-13 font-medium transition-colors duration-150 ease-light hover:bg-lit",
          "mt-2",
          containsActive ? "text-ink" : "text-meta",
        )}
      >
        <Icon
          name={group.icon}
          size={15}
          className={containsActive ? "text-ink" : "text-meta"}
        />
        <span className="flex-1">{t(`group.${group.key}`)}</span>
        {!open && sum > 0 && (
          <NavCount count={sum} label={t("count.open", { count: sum })} />
        )}
        <Icon
          name="chevron-right"
          size={12}
          className={cn(
            "text-dim transition-transform duration-200 ease-light",
            open && "rotate-90",
          )}
        />
      </button>
      {shown && (
        <Unfold open={open} appear={!startedOpen} className="shrink-0">
          <div className="flex flex-col gap-1 pt-1">
            {group.items.map((item) => (
              <GroupLeaf
                key={item.href}
                item={item}
                active={item.href === active}
                count={countOf(item.count)}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </Unfold>
      )}
    </>
  );
}

function SessionLine({ identity }: { identity: Identity }) {
  const t = useTranslations("shell");
  const format = useFormatter();
  if (identity.kind !== "authed") return null;
  return (
    <span className="text-12 text-meta tabular-nums">
      {t("session_until", {
        time: format.dateTime(new Date(identity.expiresAt), {
          hour: "2-digit",
          minute: "2-digit",
        }),
      })}
    </span>
  );
}

function Person({
  onOpenAccount,
  accountTriggerRef,
}: {
  onOpenAccount: () => void;
  accountTriggerRef: React.Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("shell");
  const { identity } = useSession();

  if (identity.kind === "anon") {
    return (
      <div className="mt-8 border-t border-t-line p-10">
        <Button size={32} href="/login">
          {t("button.sign_in")}
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-8 flex items-center gap-10 border-t border-t-line p-10">
      {identity.kind === "authed" ? (
        <Monogram size={30}>{initialsOf(identity.user.display_name)}</Monogram>
      ) : (
        <Skeleton height={30} width={30} className="shrink-0" />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {identity.kind === "authed" && (
          <>
            <span className="overflow-hidden text-13 font-medium text-ellipsis whitespace-nowrap text-ink">
              {identity.user.display_name}
            </span>
            <SessionLine identity={identity} />
          </>
        )}
        {identity.kind === "loading" && (
          <span className="flex flex-col gap-6">
            <Skeleton height={12} width="70%" />
            <Skeleton height={10} width="50%" />
          </span>
        )}
        {identity.kind === "error" && (
          <details className="text-12 text-meta">
            <summary className="cursor-pointer">
              {t("identity_unavailable")}
            </summary>
            <span className="break-words">{identity.message}</span>
          </details>
        )}
      </div>
      <button
        ref={accountTriggerRef}
        type="button"
        aria-label={t("button.account")}
        onClick={onOpenAccount}
        className="inline-flex h-32 w-32 shrink-0 cursor-pointer items-center justify-center rounded-menu border border-transparent bg-transparent transition-colors duration-150 ease-light hover:bg-lit"
      >
        <Icon name="dots" size={16} className="text-text" />
      </button>
    </div>
  );
}

export type NavProps = {
  pathname: string;
  groups: readonly NavGroup[];
  counts: NavCounts;
  /** Below the desktop width the navigation is toggled. */
  mobileOpen: boolean;
  onNavigate: () => void;
  onOpenPalette: () => void;
  onOpenAccount: () => void;
  onOpenReport: () => void;
  accountTriggerRef: React.Ref<HTMLButtonElement>;
  /** The platform's state, above help. */
  notice?: React.ReactNode;
};

/** In Experience mode each part floats on its own over the room. */
const FLOATING =
  "min-[820px]:floating-nav:glass-nav min-[820px]:floating-nav:rounded-panel min-[820px]:floating-nav:border min-[820px]:floating-nav:border-line min-[820px]:floating-nav:shadow-lit";

/** Main navigation. Only the group of the current page opens by itself. */
export function Nav({
  pathname,
  groups,
  counts,
  mobileOpen,
  notice,
  onNavigate,
  onOpenPalette,
  onOpenAccount,
  onOpenReport,
  accountTriggerRef,
}: NavProps) {
  const t = useTranslations("shell");
  const hrefs = useMemo(() => allHrefs(groups), [groups]);
  const active = activeHref(pathname, hrefs);
  const activeGroup = groups.find((group) =>
    group.items.some((item) => item.href === active),
  )?.key;

  // Manual toggles last until the next page.
  const [toggled, setToggled] = useState<{
    pathname: string;
    keys: readonly string[];
  }>({ pathname, keys: [] });
  const keys = toggled.pathname === pathname ? toggled.keys : [];
  const isOpen = (key: string) => (key === activeGroup) !== keys.includes(key);

  const toggle = (key: string) =>
    setToggled({
      pathname,
      keys: keys.includes(key)
        ? keys.filter((entry) => entry !== key)
        : [...keys, key],
    });

  return (
    <div
      data-nav-open={mobileOpen ? "" : undefined}
      className={cn(
        "flex-col bg-surface",
        "min-[820px]:absolute min-[820px]:inset-y-0 min-[820px]:left-0 min-[820px]:z-10 min-[820px]:flex min-[820px]:w-248 min-[820px]:justify-between min-[820px]:border-r min-[820px]:border-r-line",
        "min-[820px]:floating-nav:inset-y-10 min-[820px]:floating-nav:left-10 min-[820px]:floating-nav:w-236 min-[820px]:floating-nav:gap-10 min-[820px]:floating-nav:border-r-0 min-[820px]:floating-nav:bg-transparent",
        mobileOpen ? "fixed inset-x-0 top-56 bottom-0 z-20 flex" : "hidden",
      )}
    >
      <nav
        id="shell-nav"
        aria-label={t("nav.label")}
        className={cn(
          FLOATING,
          "flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-y-none px-10 pt-14 pb-10 min-[820px]:flex-[0_1_auto]",
        )}
      >
        <div className="hidden shrink-0 items-center justify-between px-10 pt-6 pb-12 min-[820px]:flex">
          <span className="inline-flex items-center gap-8 text-ink">
            <Mark size={18} />
            <span className="text-15 font-medium text-ink font-stretch-[108%]">
              idaria
            </span>
            <span className="text-15 font-light text-meta">
              {t("brand.suffix")}
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenPalette}
          className="mx-2 mt-0 mb-10 flex h-34 shrink-0 cursor-pointer items-center gap-8 rounded-menu border border-line bg-lit px-10 py-0 text-13 text-meta transition-colors duration-150 ease-light hover:border-line-strong hover:text-ink"
        >
          <Icon name="search" size={14} className="text-meta" />
          <span className="flex-1 text-left">{t("button.search")}</span>
          <Keycap>⌘K</Keycap>
        </button>
        <TopLeaf
          href={DASHBOARD.href}
          icon={DASHBOARD.icon}
          label={t("nav.dashboard")}
          active={active === DASHBOARD.href}
          onNavigate={onNavigate}
        />
        {groups.map((group) => (
          <Group
            key={group.key}
            group={group}
            open={isOpen(group.key)}
            containsActive={group.key === activeGroup}
            active={active}
            counts={counts}
            onToggle={() => toggle(group.key)}
            onNavigate={onNavigate}
          />
        ))}
      </nav>
      <div className={cn(FLOATING, "flex shrink-0 flex-col gap-2 px-10 pt-10")}>
        {notice}
        <TopLeaf
          href={HELP_HREF}
          icon="help"
          label={t("nav.help")}
          active={active === HELP_HREF}
          onNavigate={onNavigate}
        />
        <button
          type="button"
          onClick={onOpenReport}
          className={cn(
            LEAF,
            LEAF_IDLE,
            "box-border h-34 w-full cursor-pointer pl-10 text-left",
          )}
        >
          <Icon name="bug" size={15} className="text-meta" />
          <span className={LEAF_LABEL}>{t("nav.report")}</span>
        </button>
        <Person
          onOpenAccount={onOpenAccount}
          accountTriggerRef={accountTriggerRef}
        />
      </div>
    </div>
  );
}
