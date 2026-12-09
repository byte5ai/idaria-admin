"use client";

import { useEffect, useState } from "react";

import { listAllAdminUsers } from "@/features/shared/admin-users";

type Names = ReadonlyMap<string, string>;

const EMPTY: Names = new Map();

let shared: Promise<Names> | null = null;

/** Pairs render this hook many times, so the list is fetched once per page. */
function loadNames(): Promise<Names> {
  shared ??= listAllAdminUsers()
    .then(
      (users): Names =>
        new Map(
          users.map((user) => [user.id, user.display_name || user.email]),
        ),
    )
    .catch(() => {
      shared = null;
      return EMPTY;
    });
  return shared;
}

/** Best effort: without a match, owners are shown by their id. */
export function useUserNames(): (id: string) => string | null {
  const [names, setNames] = useState<Names>(EMPTY);

  useEffect(() => {
    let current = true;
    void loadNames()
      .then((map) => {
        if (current) setNames(map);
        return map;
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);

  return (id) => names.get(id) ?? null;
}
