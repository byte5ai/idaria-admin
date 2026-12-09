import type { ReactNode } from "react";

import { Hint } from "@/components/ui";

/** A small heading over one part of a confirmation. */
export function DescriptorSection({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="m-0 text-13 font-medium text-ink">{heading}</h3>
      {children}
    </section>
  );
}

/** A bullet list; keyed by position, so equal entries stay apart. */
export function BulletList({ items }: { items: readonly ReactNode[] }) {
  return (
    <ul className="m-0 flex list-disc flex-col gap-4 pl-20 text-14 leading-[1.5] text-text tabular-nums">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

/** A section listing text entries, or a hint when there are none. */
export function DescriptorList({
  heading,
  empty,
  items,
}: {
  heading: string;
  empty: string;
  items: readonly string[];
}) {
  return (
    <DescriptorSection heading={heading}>
      {items.length === 0 ? <Hint>{empty}</Hint> : <BulletList items={items} />}
    </DescriptorSection>
  );
}
