"use client";

import {
  Children,
  createContext,
  type HTMLAttributes,
  type ReactNode,
  type TableHTMLAttributes,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/cn";

import { Skeleton } from "./skeleton";
import { Unfold, UNFOLD_EXIT_MS } from "./unfold";
import { useExitPresence } from "./use-exit-presence";

type TableStyle = { rowHeight: 44 | 52; stickyHead: boolean };

const TableContext = createContext<TableStyle>({
  rowHeight: 44,
  stickyHead: false,
});

/**
 * Scroll container with edge shadows. `vertical` adds a shadow under a sticky
 * head and needs a height limit in `className`, for example `max-h-230`.
 */
export function TableScroll({
  vertical,
  className,
  children,
}: {
  vertical?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  // Only a table that scrolls needs a solid ground for its edge shadows; any
  // other stays open to the glass of the pane around it.
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return undefined;
    const measure = () =>
      setOverflows(
        element.scrollWidth > element.clientWidth + 1 ||
          element.scrollHeight > element.clientHeight + 1,
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={scroller}
      className={cn(
        vertical ? "overflow-auto" : "overflow-x-auto",
        overflows && "bg-surface",
        overflows &&
          (vertical
            ? "scroll-shadow-xy-surface-head"
            : "scroll-shadow-x-surface"),
        className,
      )}
    >
      {children}
    </div>
  );
}

export type TableProps = TableHTMLAttributes<HTMLTableElement> & {
  /** 44 for plain rows, 52 for rows with two lines of text. */
  rowHeight?: 44 | 52;
  /** Head stays put while the rows scroll. Use with `TableScroll vertical`. */
  stickyHead?: boolean;
};

export function Table({
  rowHeight = 44,
  stickyHead = false,
  className,
  ...rest
}: TableProps) {
  return (
    <TableContext.Provider value={{ rowHeight, stickyHead }}>
      <table
        className={cn(
          "box-content w-full border-collapse tabular-nums",
          className,
        )}
        {...rest}
      />
    </TableContext.Provider>
  );
}

export type ThProps = ThHTMLAttributes<HTMLTableCellElement> & {
  align?: "left" | "right";
};

export function Th({ align = "left", className, ...rest }: ThProps) {
  const { stickyHead } = useContext(TableContext);
  return (
    <th
      scope="col"
      className={cn(
        "box-content h-38 border-b border-b-line px-14 py-0 text-13 font-medium whitespace-nowrap text-meta",
        align === "left" ? "text-left" : "text-right",
        stickyHead && "sticky top-0 z-1 bg-surface",
        className,
      )}
      {...rest}
    />
  );
}

export type TdProps = TdHTMLAttributes<HTMLTableCellElement> & {
  /** The row's lead cell: medium weight in `ink`. */
  strong?: boolean;
  align?: "left" | "right";
};

export function Td({ strong, align, className, ...rest }: TdProps) {
  const { rowHeight } = useContext(TableContext);
  return (
    <td
      className={cn(
        "border-b border-b-line px-14 py-8 align-middle",
        rowHeight === 52 ? "h-52" : "h-44",
        strong
          ? "text-15 font-medium text-ink"
          : "text-14 font-normal text-text",
        align === "right" && "text-right",
        className,
      )}
      {...rest}
    />
  );
}

export type TrProps = HTMLAttributes<HTMLTableRowElement> & {
  /** The row the detail pane shows: selection is light. */
  selected?: boolean;
  /** Inactive entry, pushed back into the half-dark. */
  muted?: boolean;
  /**
   * What this row opens. It always sits directly under the row, never below
   * the table, and spans all of the row's cells.
   */
  detail?: ReactNode;
};

export function Tr({
  selected,
  muted,
  detail,
  className,
  onClick,
  children,
  ...rest
}: TrProps) {
  return (
    <>
      <tr
        aria-selected={selected}
        onClick={onClick}
        className={cn(
          selected && "bg-lit",
          muted && "opacity-[.55]",
          onClick && "cursor-pointer transition-colors duration-150 ease-light",
          onClick && !selected && "hover:bg-ink/5",
          className,
        )}
        {...rest}
      >
        {children}
      </tr>
      <RowDetail detail={detail} span={Children.toArray(children).length} />
    </>
  );
}

function RowDetail({ detail, span }: { detail: ReactNode; span: number }) {
  const open = Boolean(detail);
  const shown = useExitPresence(open, UNFOLD_EXIT_MS);
  // The caller clears `detail` on close; the exit still shows the content.
  const [held, setHeld] = useState(detail);
  if (open && detail !== held) setHeld(detail);
  if (!shown) return null;
  return (
    <tr>
      <td colSpan={span} className="border-b border-b-line p-0">
        <Unfold open={open}>
          {/* Zero width: wide content scrolls in place, the columns keep theirs. */}
          <div className="flex w-0 min-w-full flex-col gap-16 p-14">{held}</div>
        </Unfold>
      </td>
    </tr>
  );
}

/** Placeholder rows while a table loads. Put it into `tbody`. */
export function TableSkeletonRows({
  rows = 5,
  columns,
}: {
  rows?: number;
  columns: number;
}) {
  return (
    <>
      {Array.from({ length: rows }, (_, row) => (
        <tr key={row} aria-hidden="true">
          {Array.from({ length: columns }, (_, column) => (
            <Td key={column}>
              <Skeleton width={column === 0 ? "70%" : "50%"} />
            </Td>
          ))}
        </tr>
      ))}
    </>
  );
}
