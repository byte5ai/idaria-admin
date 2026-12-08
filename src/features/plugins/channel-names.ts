/** Channel types as people know them. */
const CHANNEL_NAMES: Record<string, string> = {
  teams: "Microsoft Teams",
  slack: "Slack",
  telegram: "Telegram",
  discord: "Discord",
};

/** The product name of a channel type; an unknown one as it came. */
export function channelName(type: string): string {
  return Object.hasOwn(CHANNEL_NAMES, type) ? CHANNEL_NAMES[type]! : type;
}
