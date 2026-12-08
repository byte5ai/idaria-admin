"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import { Hint, TextInput } from "@/components/ui";
import {
  type DirectoryPerson,
  getDirectoryPerson,
  listDirectory,
} from "@/lib/core/api";

/** What the UI shows for a directory person id: a name, never the id. */
export type PersonName = { name: string; mail: string | null };

const MAX_RESOLVED = 50;

/**
 * Names for directory person ids, read one by one (`GET
 * /admin/directory/people/:id`). At most {@link MAX_RESOLVED} ids are read;
 * the rest stay unnamed, which the caller shows as a count. An id the
 * directory no longer holds resolves to `null`.
 */
export function useDirectoryNames(
  ids: readonly string[],
): ReadonlyMap<string, PersonName | null> {
  const [names, setNames] = useState<ReadonlyMap<string, PersonName | null>>(
    new Map(),
  );
  const key = useMemo(
    () => [...new Set(ids)].slice(0, MAX_RESOLVED).sort().join(","),
    [ids],
  );

  useEffect(() => {
    const wanted = key ? key.split(",") : [];
    const missing = wanted.filter((id) => !names.has(id));
    if (missing.length === 0) return;
    let live = true;
    void Promise.all(
      missing.map((id) =>
        getDirectoryPerson(id)
          .then(
            ({ person }) =>
              [id, { name: person.displayName, mail: person.mail }] as const,
          )
          .catch(() => [id, null] as const),
      ),
    ).then((entries) => {
      if (!live) return entries;
      setNames((current) => new Map([...current, ...entries]));
      return entries;
    });
    return () => {
      live = false;
    };
    // `names` is read, not followed: a resolved id is never read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return names;
}

/**
 * Search the directory for active people (from 2 characters, 250 ms pause)
 * and pick one. Shows name and mail, never the id.
 */
export function DirectoryPersonSearch({
  exclude,
  disabled,
  onPick,
}: {
  exclude: readonly string[];
  disabled?: boolean;
  onPick: (person: DirectoryPerson) => void;
}) {
  const t = useTranslations("plugins");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<DirectoryPerson[]>([]);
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
          setHits(result.people.slice(0, 8));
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

  const shown = hits.filter((person) => !exclude.includes(person.id));
  // A query under two characters searches nothing; an older answer stays
  // hidden until the next search.
  const open = query.trim().length >= 2 && state !== "idle";

  return (
    <div className="relative min-w-0">
      <TextInput
        aria-label={t("direct_messages.person_search")}
        placeholder={t("direct_messages.person_search")}
        value={query}
        disabled={disabled}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setQuery("");
        }}
      />
      {open && (
        <div className="absolute z-20 mt-4 flex max-h-260 w-full flex-col gap-1 overflow-y-auto rounded-menu border border-line-strong bg-lit p-4 shadow-lit">
          {state === "done" &&
            shown.map((person) => (
              <button
                key={person.id}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onPick(person);
                  setQuery("");
                }}
                className="flex w-full cursor-pointer flex-col rounded-menu border-0 bg-transparent px-8 py-6 text-left hover:bg-surface"
              >
                <span className="text-14 text-ink">{person.displayName}</span>
                <span className="text-12 text-meta">
                  {person.mail ?? person.upn ?? ""}
                </span>
              </button>
            ))}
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
