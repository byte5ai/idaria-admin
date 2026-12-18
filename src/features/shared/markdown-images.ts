import type { ComponentProps } from "react";
import type ReactMarkdown from "react-markdown";

type Plugins = NonNullable<
  ComponentProps<typeof ReactMarkdown>["rehypePlugins"]
>;

type HastNode = {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** What stands in for an image: its alt text, linked to the address. */
function standIn(image: HastNode, linked: boolean): HastNode[] {
  const src = text(image.properties?.src);
  const label = text(image.properties?.alt) || src;
  if (!label) return [];
  const node: HastNode = { type: "text", value: label };
  if (linked || !src) return [node];
  return [
    {
      type: "element",
      tagName: "a",
      properties: { href: src },
      children: [node],
    },
  ];
}

function walk(node: HastNode, linked: boolean) {
  if (!node.children) return;
  node.children = node.children.flatMap((child) => {
    if (child.type !== "element") return [child];
    if (child.tagName === "img") return standIn(child, linked);
    walk(child, linked || child.tagName === "a");
    return [child];
  });
}

/**
 * Text from a model is data: an image in it would make the browser call the
 * address on every render, so it becomes a link that waits for a click.
 */
export const imagesAsLinks: Plugins[number] = () => (tree: unknown) =>
  walk(tree as HastNode, false);
