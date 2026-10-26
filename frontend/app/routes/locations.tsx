import { Navigate } from "react-router";
import { Alert, WidgetCard } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { useAuth } from "~/features/auth";
import { OutletGeofenceCard } from "~/features/locations";
import { PageHeader, can, useWorkforce } from "~/features/workforce";

export const meta = () => [{ title: pageTitle("Locations") }];

const HOW_IT_WORKS = [
  { title: "GPS first", text: "At clock-in and clock-out the phone shares one GPS reading. If it's inside the outlet's circle (allowing for GPS accuracy), the event is verified." },
  { title: "Network fallback", text: "If GPS is blocked or too imprecise, the request must come from one of the outlet's trusted networks instead." },
  { title: "Outside = blocked", text: "Clock-ins outside the fence are refused and managers get an alert. Clock-outs are never blocked, only flagged on the timesheet." },
  { title: "Privacy", text: "Location is read only when someone taps Clock in or Clock out — never tracked in the background — and stored with the timesheet." },
];

export default function LocationsPage() {
  const { user } = useAuth();
  const { outlets, reloadOutlets } = useWorkforce();
  if (!can(user, "manageOutlets")) return <Navigate replace to="/dashboard" />;

  return (
    <>
      <PageHeader title="Locations" description="Each outlet's geofence decides where staff can clock in. Stand in the outlet and tap “Use my location” to set it precisely." />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,360px),1fr))] items-start gap-5">
          {outlets.map((o) => (
            <OutletGeofenceCard key={o.id} outlet={o} onSaved={() => void reloadOutlets()} />
          ))}
          {!outlets.length && <Alert tone="neutral">No outlets yet.</Alert>}
        </div>
        <WidgetCard title="How verification works" padding="md">
          <ol className="flex flex-col gap-4">
            {HOW_IT_WORKS.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-50 type-caption font-bold text-brand-500">{i + 1}</span>
                <div>
                  <div className="type-label font-bold text-heading">{s.title}</div>
                  <p className="type-caption text-muted">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </WidgetCard>
      </div>
    </>
  );
}
