import { redirect } from "next/navigation";

export type SearchParams = Record<string, string | string[] | undefined>;

/** The query string of `searchParams`, every key and repeated value kept. */
export function queryString(searchParams: SearchParams): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    const values = Array.isArray(value) ? value : [value];
    for (const item of values) if (item !== undefined) query.append(key, item);
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}

/** Sends a link the core still emits to the admin's route, query included. */
export async function redirectWithQuery(
  target: string,
  searchParams: Promise<SearchParams>,
): Promise<never> {
  redirect(`${target}${queryString(await searchParams)}`);
}
