import { IconButton, SegmentedControl } from "~/components/ui";
import { addDays, formatRange, isoWeek } from "~/lib/dates";

export interface PeriodNavigatorProps {
  /** Monday the period starts on. */
  from: string;
  days: number;
  onChange: (from: string, days: number) => void;
  /** Lengths to offer. Omit or pass one to hide the toggle. */
  lengths?: number[];
}

const LENGTH_LABELS: Record<number, string> = { 7: "Week", 14: "Fortnight", 28: "Month" };

/** ‹ 14 – 20 September 2026 › with an optional Week / Fortnight / Month switch. Used by roster and timesheets. */
export function PeriodNavigator({ from, days, onChange, lengths = [] }: PeriodNavigatorProps) {
  const to = addDays(from, days - 1);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-2">
        <IconButton icon="chevron_left" label={`Previous ${LENGTH_LABELS[days]?.toLowerCase() ?? "period"}`} onClick={() => onChange(addDays(from, -days), days)} />
        <div className="min-w-[180px]">
          <div className="type-label font-bold text-heading">{formatRange(from, to)}</div>
          <div className="type-caption text-muted">
            Week {isoWeek(from)}
            {days > 7 && `–${isoWeek(addDays(from, days - 7))}`}
          </div>
        </div>
        <IconButton icon="chevron_right" label={`Next ${LENGTH_LABELS[days]?.toLowerCase() ?? "period"}`} onClick={() => onChange(addDays(from, days), days)} />
      </div>
      {lengths.length > 1 && (
        <SegmentedControl
          label="Period length"
          value={String(days)}
          onChange={(v) => onChange(from, Number(v))}
          options={lengths.map((d) => ({ value: String(d), label: LENGTH_LABELS[d] ?? `${d} days` }))}
          className="w-[300px] max-w-full"
        />
      )}
    </div>
  );
}
