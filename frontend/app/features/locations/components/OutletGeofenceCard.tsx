import { Button, Checkbox, TextField, WidgetCard, useToast } from "~/components/ui";
import { FormError } from "~/features/auth";
import { workforceApi, type Outlet } from "~/features/workforce";
import { useForm } from "~/hooks/useForm";
import { useGeolocation } from "~/hooks/useGeolocation";

interface Values {
  address: string;
  enabled: boolean;
  lat: string;
  lng: string;
  radiusM: string;
  allowedIps: string;
}

const toValues = (o: Outlet): Values => ({
  address: o.address,
  enabled: o.geofence.enabled,
  lat: o.geofence.lat != null ? String(o.geofence.lat) : "",
  lng: o.geofence.lng != null ? String(o.geofence.lng) : "",
  radiusM: String(o.geofence.radiusM),
  allowedIps: o.allowedIps.join(", "),
});

const IP_RULE = /^[0-9a-fA-F:.]+(\/\d{1,2})?$/;

function validate(v: Values) {
  const lat = Number(v.lat);
  const lng = Number(v.lng);
  const radius = Number(v.radiusM);
  const ips = v.allowedIps.split(",").map((s) => s.trim()).filter(Boolean);
  return {
    lat: v.enabled && !(v.lat.trim() && lat >= -90 && lat <= 90) ? "Latitude between -90 and 90." : undefined,
    lng: v.enabled && !(v.lng.trim() && lng >= -180 && lng <= 180) ? "Longitude between -180 and 180." : undefined,
    radiusM: !(Number.isInteger(radius) && radius >= 25 && radius <= 5000) ? "Whole metres, 25–5000." : undefined,
    allowedIps: ips.some((ip) => !IP_RULE.test(ip)) ? "Use addresses like 203.0.113.7 or ranges like 203.0.113.0/24." : undefined,
  };
}

/** One outlet's geofence: centre, radius, on/off, and trusted networks for the IP fallback. */
export function OutletGeofenceCard({ outlet, onSaved }: { outlet: Outlet; onSaved: () => void }) {
  const toast = useToast();
  const { locate, locating } = useGeolocation();
  const form = useForm<Values>(toValues(outlet), validate);

  const useHere = async () => {
    const { position, problem } = await locate();
    if (!position) return toast(problem ?? "Couldn't get your location.", "danger");
    form.setValue("lat", position.lat.toFixed(6));
    form.setValue("lng", position.lng.toFixed(6));
    toast(`Centre set to your position (±${Math.round(position.accuracy)} m). Save to apply.`, "brand");
  };

  const submit = form.handleSubmit(async (v) => {
    await workforceApi.updateOutlet(outlet.id, {
      address: v.address,
      geofence: { enabled: v.enabled, radiusM: Number(v.radiusM), ...(v.lat.trim() && { lat: Number(v.lat) }), ...(v.lng.trim() && { lng: Number(v.lng) }) },
      allowedIps: v.allowedIps.split(",").map((s) => s.trim()).filter(Boolean),
    });
    toast(`${outlet.name} saved`);
    onSaved();
  });

  const { lat, lng } = form.values;
  const mapUrl = lat && lng ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}` : null;

  return (
    <WidgetCard title={outlet.name} subtitle={outlet.geofence.enabled ? `Geofence on · ${outlet.geofence.radiusM} m radius` : "Geofence off — clock-ins aren't location-checked"} padding="md">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormError error={form.formError} />
        <TextField label="Address" leftIcon="storefront" {...form.field("address")} />
        <Checkbox label="Verify location when staff clock in and out" {...form.checkbox("enabled")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Latitude" inputMode="decimal" {...form.field("lat")} />
          <TextField label="Longitude" inputMode="decimal" {...form.field("lng")} />
        </div>
        <TextField label="Radius" inputMode="numeric" rightSlot={<span className="type-caption text-muted">metres</span>} {...form.field("radiusM")} />
        <TextField label="Trusted networks (optional)" placeholder="203.0.113.0/24" helpText="Used when GPS is unavailable or imprecise. Comma-separated." {...form.field("allowedIps")} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" loading={form.submitting}>
            Save
          </Button>
          <Button size="sm" variant="secondary" leftIcon="my_location" loading={locating} onClick={useHere}>
            Use my location
          </Button>
          {mapUrl && (
            <a href={mapUrl} target="_blank" rel="noreferrer" className="type-caption font-bold text-link hover:underline">
              View on map
            </a>
          )}
        </div>
      </form>
    </WidgetCard>
  );
}
