import type { ReactNode } from "react";
import { cn } from "~/lib/cn";

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  /** Extra classes for this column's cells (e.g. a width). */
  className?: string;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Highlight a row, e.g. flagged timesheets. */
  rowTone?: (row: T) => "danger" | "warning" | undefined;
  /** Shown instead of the body when there are no rows. */
  empty?: ReactNode;
  /** Minimum table width before it scrolls horizontally. */
  minWidth?: number;
  caption?: string;
}

const ALIGN = { left: "text-left", right: "text-right", center: "text-center" };
const ROW_TONE = { danger: "bg-red-100/45", warning: "bg-amber-100/60" };

/** Plain, accessible table in the design's style. Scrolls sideways on small screens. */
export function DataTable<T>({ columns, rows, rowKey, rowTone, empty, minWidth = 720, caption }: DataTableProps<T>) {
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full border-collapse" style={{ minWidth }}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn("border-b border-line px-3 py-2.5 type-eyebrow text-muted", ALIGN[c.align ?? "left"], c.className)}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-10 text-center type-body text-muted">
                {empty ?? "Nothing to show."}
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const tone = rowTone?.(row);
              return (
                <tr key={rowKey(row)} className={tone && ROW_TONE[tone]}>
                  {columns.map((c) => (
                    <td key={c.key} className={cn("border-b border-line px-3 py-3.5 align-middle type-body text-body", ALIGN[c.align ?? "left"], c.className)}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
