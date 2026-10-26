import { useState } from "react";
import { Alert, Badge, Button, Icon, SelectField } from "~/components/ui";
import { DEMO_MODE } from "~/config/demo";
import { portalApi, useWorkforce, type ClockStatus } from "~/features/workforce";
import { useGeolocation, type Position } from "~/hooks/useGeolocation";
import { useNow } from "~/hooks/useNow";
import { ApiError } from "~/lib/api";
import { elapsed } from "~/lib/format";
import { PortalCard } from "./PortalLayout";

type Simulated = "device" | "onsite" | "away";

export interface ClockCardProps {
  status: ClockStatus;
  onChange: () => Promise<void>;
}

/**
 * Clock in / out with one GPS reading per tap (Modules 02 + 04). The API decides whether the
 * position is inside the outlet's geofence; a refusal is shown with its reason.
 */
export function ClockCard({ status, onChange }: ClockCardProps) {
  const { outletName } = useWorkforce();
  const { locate, locating } = useGeolocation();
  const now = useNow(15_000);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(null);
  const [simulate, setSimulate] = useState<Simulated>("device");

  const { entry, shift, outlet } = status;
  const fence = outlet?.geofence;

  /** A real GPS reading, or (demo only) a pretend one at / away from the outlet. */
  async function position(): Promise<{ position: Position | null; problem?: string }> {
    if (DEMO_MODE && simulate !== "device" && fence?.lat != null && fence.lng != null) {
      const offset = simulate === "away" ? 0.0126 : 0.0001; // ≈1.4 km / ≈10 m north
      return { position: { lat: fence.lat - offset, lng: fence.lng, accuracy: 12 } };
    }
    if (!outlet?.requiresLocation) return { position: null };
    return locate();
  }

  async function act(kind: "in" | "out" | "breakStart" | "breakEnd") {
    setBusy(true);
    setMessage(null);
    let gpsProblem: string | undefined;
    try {
      if (kind === "breakStart") await portalApi.startBreak();
      else if (kind === "breakEnd") await portalApi.endBreak();
      else {
        const { position: pos, problem } = await position();
        gpsProblem = problem;
        const r = kind === "in" ? await portalApi.clockIn(pos) : await portalApi.clockOut(pos);
        setMessage({ tone: r.entry.flags.some((f) => f.startsWith("outside")) ? "warning" : "success", text: kind === "in" ? r.location : `Clocked out · ${r.entry.paidHours.toFixed(2)}h sent for approval. ${r.location}` });
      }
      await onChange();
    } catch (e) {
      const reason = e instanceof ApiError ? e.message : "Something went wrong. Please try again.";
      setMessage({ tone: "danger", text: gpsProblem ? `${reason} (${gpsProblem})` : reason });
    } finally {
      setBusy(false);
    }
  }

  const onBreak = entry?.onBreak;
  const badge = entry ? (onBreak ? { tone: "warning" as const, icon: "free_breakfast", label: "On break" } : { tone: "success" as const, icon: "radio_button_checked", label: "On the clock" }) : { tone: "neutral" as const, icon: "schedule", label: "Off the clock" };

  return (
    <PortalCard title="Today" action={<Badge tone={badge.tone} icon={badge.icon}>{badge.label}</Badge>}>
      <div className="font-display text-h2 font-bold tracking-tight text-heading">{entry ? `In since ${entry.clockIn.time}` : "Not clocked in"}</div>
      <p className="mt-0.5 type-body text-muted">
        {shift ? `Rostered ${shift.start} – ${shift.end} · ${outletName(outlet?.id)}${shift.position ? ` · ${shift.position}` : ""}` : entry ? `Unrostered · ${entry.outlet.name}` : "No shift rostered right now."}
      </p>
      {entry && <p className="type-caption text-muted">{elapsed(entry.clockIn.at, now)} on the clock</p>}

      <div className="mt-4 flex flex-col gap-2.5">
        {!entry ? (
          <Button fullWidth size="md" leftIcon="fingerprint" loading={busy || locating} disabled={Boolean(status.clockInOpensAt)} onClick={() => void act("in")}>
            {status.clockInOpensAt ? `Clock in from ${status.clockInOpensAt}` : "Clock in"}
          </Button>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <Button size="md" variant="secondary" leftIcon={onBreak ? "play_arrow" : "free_breakfast"} disabled={busy} onClick={() => void act(onBreak ? "breakEnd" : "breakStart")}>
              {onBreak ? "End break" : "Start break"}
            </Button>
            <Button size="md" tone="danger" leftIcon="logout" loading={busy || locating} onClick={() => void act("out")}>
              Clock out
            </Button>
          </div>
        )}
      </div>

      {message && (
        <Alert tone={message.tone} icon={message.tone === "success" ? "location_on" : undefined} className="mt-3.5">
          {message.text}
        </Alert>
      )}

      {outlet?.requiresLocation && !message && (
        <p className="mt-3 flex items-center gap-1.5 type-caption text-muted">
          <Icon name="my_location" size={16} />
          Your location is checked once when you tap — never tracked.
        </p>
      )}

      {DEMO_MODE && outlet?.requiresLocation && (
        <SelectField
          label="Demo: location"
          className="mt-4"
          value={simulate}
          onValueChange={(v) => setSimulate(v as Simulated)}
          options={[
            { value: "device", label: "Use this device's GPS" },
            { value: "onsite", label: `Pretend I'm at ${outlet.name}` },
            { value: "away", label: "Pretend I'm 1.4 km away" },
          ]}
          helpText="Demo builds only — lets you try the geofence from anywhere."
        />
      )}
    </PortalCard>
  );
}
