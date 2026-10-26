import type { Tone } from "~/components/ui";
import { distance } from "~/lib/format";
import type { EntryStatus, HourCategory, RequestStatus, RequestType, ShiftTime, TimeEntry } from "./types";

/** Every user-facing label for workforce statuses in one place. */

export const ENTRY_STATUS: Record<EntryStatus, { label: string; tone: Tone; icon?: string }> = {
  open: { label: "On the clock", tone: "brand", icon: "radio_button_checked" },
  submitted: { label: "Pending", tone: "warning" },
  approved: { label: "Approved", tone: "success", icon: "check_circle" },
  queried: { label: "Queried", tone: "danger", icon: "help" },
  processed: { label: "Processed", tone: "brand", icon: "lock" },
};

export const REQUEST_STATUS: Record<RequestStatus, { label: string; tone: Tone }> = {
  pending: { label: "Awaiting approval", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  declined: { label: "Declined", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const REQUEST_TYPE: Record<RequestType, { label: string; icon: string }> = {
  swap: { label: "Swap", icon: "swap_horiz" },
  release: { label: "Give away", icon: "logout" },
  claim: { label: "Pick up", icon: "add_task" },
};

export const HOUR_LABELS: Record<HourCategory, string> = {
  ordinary: "Ordinary",
  evening: "Evening",
  saturday: "Saturday",
  sunday: "Sunday",
  publicHoliday: "Public holiday",
  overtime1: "OT 1.5×",
  overtime2: "OT 2×",
};

export const SHIFT_TIME_LABELS: Record<ShiftTime, string> = { morning: "Mornings", midday: "Middays", evening: "Evenings" };

export const EMPLOYMENT_LABELS = { full_time: "Full-time", part_time: "Part-time", casual: "Casual" } as const;

/** "Sat 7.5 · OT 1.5× 1.2" — non-ordinary categories only. */
export function hoursBreakdown(hours: TimeEntry["hours"]) {
  if (!hours) return "";
  return (Object.keys(HOUR_LABELS) as HourCategory[])
    .filter((c) => c !== "ordinary" && hours[c] > 0)
    .map((c) => `${HOUR_LABELS[c]} ${hours[c]}`)
    .join(" · ");
}

/** How an entry's location was verified, for tables and cards. */
export function locationSummary(e: TimeEntry): { icon: string; text: string; tone: Tone } {
  if (e.flags.includes("outside_fence_in")) return { icon: "gpp_maybe", text: `Clocked in outside fence${e.clockIn.distanceM != null ? ` · ${distance(e.clockIn.distanceM)}` : ""}`, tone: "danger" };
  if (e.flags.includes("outside_fence_out")) {
    return { icon: "gpp_maybe", text: `Outside geofence at clock-out${e.clockOut?.distanceM != null ? ` · ${distance(e.clockOut.distanceM)}` : ""}`, tone: "danger" };
  }
  if (e.clockIn.method === "ip") return { icon: "wifi", text: "Verified on outlet network", tone: "neutral" };
  if (e.clockIn.method === "gps") return { icon: "location_on", text: "Verified on site", tone: "neutral" };
  return { icon: "location_off", text: "No location check", tone: "neutral" };
}
