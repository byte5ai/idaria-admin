/** `"teams, web,teams"` → `["teams", "web"]`. */
export function channelList(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(",")
        .map((channel) => channel.trim())
        .filter((channel) => channel.length > 0),
    ),
  ];
}
