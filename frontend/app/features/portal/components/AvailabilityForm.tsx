import { useState } from "react";
import { Alert, Button, Checkbox, TextField, useToast } from "~/components/ui";
import { SHIFT_TIME_LABELS, portalApi, useWorkforce, type AvailabilityWindow, type Profile, type ShiftTime } from "~/features/workforce";
import { ApiError } from "~/lib/api";
import { cn } from "~/lib/cn";
import { WEEKDAYS_LONG } from "~/lib/dates";
import { PortalCard } from "./PortalLayout";

interface Day {
  on: boolean;
  start: string;
  end: string;
}

const toDays = (windows: AvailabilityWindow[]): Day[] =>
  WEEKDAYS_LONG.map((_, day) => {
    const w = windows.find((x) => x.day === day);
    // No windows at all means "available any time" — show every day ticked.
    return w ? { on: true, start: w.start, end: w.end } : { on: windows.length === 0, start: "06:00", end: "22:00" };
  });

/** Weekly availability and shift preferences — auto-scheduling and conflict checks use them. */
export function AvailabilityForm({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const toast = useToast();
  const { outlets } = useWorkforce();
  const [days, setDays] = useState(() => toDays(profile.availability));
  const [prefs, setPrefs] = useState(profile.preferences);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const setDay = (i: number, patch: Partial<Day>) => setDays((d) => d.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const save = async () => {
    setSaving(true);
    setError(null);
    const everyDayAllDay = days.every((d) => d.on && d.start === "00:00" && d.end === "23:59");
    const availability = everyDayAllDay ? [] : days.flatMap((d, day) => (d.on ? [{ day, start: d.start, end: d.end }] : []));
    try {
      const { profile: next } = await portalApi.updateAvailability({ availability, preferences: prefs });
      onSaved(next);
      toast("Availability saved");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalCard title="Availability & preferences">
      <p className="mb-3 type-caption text-muted">When you can work each week. Your manager's auto-scheduler only offers you shifts inside these times.</p>
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <ul className="flex flex-col gap-2">
        {days.map((d, i) => (
          <li key={WEEKDAYS_LONG[i]} className="flex flex-wrap items-center gap-2">
            <Checkbox label={WEEKDAYS_LONG[i]} checked={d.on} onCheckedChange={(on) => setDay(i, { on })} className="w-[120px]" />
            {d.on ? (
              <div className="flex flex-1 items-center gap-2">
                <input type="time" aria-label={`${WEEKDAYS_LONG[i]} from`} value={d.start} onChange={(e) => setDay(i, { start: e.target.value })} className="h-9 flex-1 rounded-md border border-line-field bg-field px-2 text-sm" />
                <span className="type-caption text-muted">to</span>
                <input type="time" aria-label={`${WEEKDAYS_LONG[i]} until`} value={d.end} onChange={(e) => setDay(i, { end: e.target.value })} className="h-9 flex-1 rounded-md border border-line-field bg-field px-2 text-sm" />
              </div>
            ) : (
              <span className="type-caption text-muted">Not available</span>
            )}
          </li>
        ))}
      </ul>

      <h3 className="mt-5 mb-2 type-label font-bold text-heading">I prefer</h3>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(SHIFT_TIME_LABELS) as ShiftTime[]).map((t) => {
          const on = prefs.times.includes(t);
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              onClick={() => setPrefs((p) => ({ ...p, times: toggle(p.times, t) }))}
              className={cn("cursor-pointer rounded-pill px-3.5 py-2 type-caption font-bold", on ? "bg-brand-500 text-white" : "bg-gray-100 text-body")}
            >
              {SHIFT_TIME_LABELS[t]}
            </button>
          );
        })}
      </div>

      <h3 className="mt-5 mb-2 type-label font-bold text-heading">Outlets I'd like to work at</h3>
      <div className="grid grid-cols-2 gap-2">
        {outlets.map((o) => (
          <Checkbox key={o.id} label={o.name} checked={prefs.outlets.includes(o.id)} onCheckedChange={() => setPrefs((p) => ({ ...p, outlets: toggle(p.outlets, o.id) }))} />
        ))}
      </div>

      <TextField label="Anything else? (optional)" className="mt-5" value={prefs.notes} onValueChange={(notes) => setPrefs((p) => ({ ...p, notes }))} maxLength={500} />
      <Button fullWidth size="md" className="mt-4" loading={saving} onClick={save}>
        Save availability
      </Button>
    </PortalCard>
  );
}
