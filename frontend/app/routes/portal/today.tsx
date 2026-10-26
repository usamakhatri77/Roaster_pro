import { TextLink } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { ClockCard, PortalCard, ShiftRow, WeekLoadCard } from "~/features/portal";
import { Loadable, portalApi, useWorkforce } from "~/features/workforce";
import { useQuery } from "~/hooks/useQuery";
import { addDays } from "~/lib/dates";

export const meta = () => [{ title: pageTitle("Today") }];

/** Clock in / out, this week's hours and the next few shifts. */
export default function PortalToday() {
  const { today } = useWorkforce();
  const clock = useQuery(() => portalApi.clock(), []);
  const upcoming = useQuery(() => portalApi.roster(today, addDays(today, 13)).then((r) => r.shifts), [today]);

  return (
    <>
      <Loadable query={clock}>
        {(status) => (
          <>
            <ClockCard status={status} onChange={() => Promise.all([clock.reload(), upcoming.reload()]).then(() => undefined)} />
            <WeekLoadCard week={status.week} />
          </>
        )}
      </Loadable>
      <PortalCard title="Coming up" action={<TextLink to="/portal/roster" className="type-caption">Full roster</TextLink>}>
        <Loadable query={upcoming}>
          {(shifts) => (shifts.length ? shifts.slice(0, 4).map((s) => <ShiftRow key={s.id} shift={s} />) : <p className="type-caption text-muted">No published shifts in the next two weeks.</p>)}
        </Loadable>
      </PortalCard>
    </>
  );
}
