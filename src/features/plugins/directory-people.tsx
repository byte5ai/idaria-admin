"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useMemo, useState } from "react";

import { Hint, TextInput } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  type DirectoryPerson,
  getDirectoryPerson,
  listDirectory,
} from "@/lib/core/api";

import {
  idsToRead,
  lookupOf,
  lookupOfError,
  type PersonLookup,
} from "./directory-lookup";

export type DirectoryNames = {
  /** One entry per id read so far; absent while the read runs. */
  names: ReadonlyMap<string, PersonLookup>;
  /** Reads the failed ids again. */
  retry: () => void;
};

/**
 * Names for directory person ids, read one by one (`GET
 * /admin/directory/people/:id`). The caller pages the ids; only the ids it
 * passes are read. A 404 resolves to `gone` and stays; any other failure is
 * `failed` and read again on {@link DirectoryNames.retry}.
 */
export function useDirectoryNames(ids: readonly string[]): DirectoryNames {
  const [names, setNames] = useState<ReadonlyMap<string, PersonLookup>>(
    new Map(),
  );
  const [attempt, setAttempt] = useState(0);
  const key = useMemo(() => [...new Set(ids)].sort().join(","), [ids]);

  useEffect(() => {
    const wanted = key ? key.split(",") : [];
    const missing = idsToRead(wanted, names);
    if (missing.length === 0) return;
    let live = true;
    void Promise.all(
      missing.map((id) =>
        getDirectoryPerson(id)
          .then(({ person }) => [id, lookupOf(person)] as const)
          .catch((error: unknown) => [id, lookupOfError(error)] as const),
      ),
    ).then((entries) => {
      if (!live) return entries;
      setNames((current) => new Map([...current, ...entries]));
      return entries;
    });
    return () => {
      live = false;
    };
    // `names` is read, not followed: a known id is not read again, a failed
    // one only on the next attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const retry = useCallback(() => {
    setNames(
      (current) =>
        new Map([...current].filter(([, entry]) => entry.kind !== "failed")),
    );
    setAttempt((value) => value + 1);
  }, []);

  return { names, retry };
}

const MAX_HITS = 8;

/**
 * Search the directory for active people (from 2 characters, 250 ms pause)
 * and pick one, by mouse or with the arrow keys and Enter. Shows name and
 * mail, never the id. A combobox with a listbox; the state of the search is
 * announced.
 */
export function DirectoryPersonSearch({
  exclude,
  hide,
  disabled,
  onPick,
}: {
  exclude: readonly string[];
  /** Hides people the caller already holds by another key than the id. */
  hide?: (person: DirectoryPerson) => boolean;
  disabled?: boolean;
  onPick: (person: DirectoryPerson) => void;
}) {
  const t = useTranslations("plugins");
  const listId = useId();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<DirectoryPerson[]>([]);
  const [active, setActive] = useState(0);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">(
    "idle",
  );

  useEffect(() => {
    const search = query.trim();
    if (search.length < 2) return;
    let live = true;
    const timer = window.setTimeout(() => {
      setState("loading");
      void listDirectory({ search, status: "active" })
        .then((result) => {
          if (!live) return result;
          setHits(result.people.slice(0, MAX_HITS));
          setActive(0);
          setState("done");
          return result;
        })
        .catch(() => {
          if (live) setState("error");
        });
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const shown = hits.filter(
    (person) => !exclude.includes(person.id) && !(hide?.(person) ?? false),
  );
  // A query under two characters searches nothing; an older answer stays
  // hidden until the next search.
  const open = query.trim().length >= 2 && state !== "idle";
  const listed = open && state === "done" && shown.length > 0;
  const current = listed ? shown[Math.min(active, shown.length - 1)] : null;
  const optionId = (id: string) => `${listId}-${id}`;

  const pick = (person: DirectoryPerson) => {
    onPick(person);
    setQuery("");
    setState("idle");
  };

  const status = !open
    ? ""
    : state === "loading"
      ? t("direct_messages.person_searching")
      : state === "error"
        ? t("direct_messages.person_error")
        : shown.length === 0
          ? t("direct_messages.person_none")
          : t("direct_messages.person_hits", { count: shown.length });

  return (
    <div className="relative min-w-0">
      <TextInput
        role="combobox"
        aria-label={t("direct_messages.person_search")}
        aria-expanded={listed}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={current ? optionId(current.id) : undefined}
        placeholder={t("direct_messages.person_search")}
        value={query}
        disabled={disabled}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setQuery("");
          if (!listed) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((index) => (index + step + shown.length) % shown.length);
          }
          if (event.key === "Enter" && current) {
            event.preventDefault();
            pick(current);
          }
        }}
      />
      <span className="sr-only" aria-live="polite">
        {status}
      </span>
      {open && (
        <div className="absolute z-20 mt-4 flex max-h-260 w-full flex-col gap-1 overflow-y-auto rounded-menu border border-line-strong bg-lit p-4 shadow-lit">
          <div
            id={listId}
            role="listbox"
            aria-label={t("direct_messages.person_search")}
            className="flex flex-col gap-1"
          >
            {listed &&
              shown.map((person) => (
                <div
                  key={person.id}
                  id={optionId(person.id)}
                  role="option"
                  aria-selected={current?.id === person.id}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActive(shown.indexOf(person))}
                  onClick={() => pick(person)}
                  className={cn(
                    "flex w-full cursor-pointer flex-col rounded-menu px-8 py-6 text-left hover:bg-ink/5",
                    current?.id === person.id && "bg-surface",
                  )}
                >
                  <span className="text-14 text-ink">{person.displayName}</span>
                  <span className="text-12 text-meta">
                    {person.mail ?? person.upn ?? ""}
                  </span>
                </div>
              ))}
          </div>
          {state === "loading" && (
            <Hint>{t("direct_messages.person_searching")}</Hint>
          )}
          {state === "done" && shown.length === 0 && (
            <Hint>{t("direct_messages.person_none")}</Hint>
          )}
          {state === "error" && (
            <Hint>{t("direct_messages.person_error")}</Hint>
          )}
        </div>
      )}
    </div>
  );
}
