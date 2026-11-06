import { useEffect, useState } from "react";
import { Button } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { useAuth } from "~/features/auth";
import { myAppraisalApi } from "~/features/appraisals/api";
import { AvailabilityForm, MyReviewCard, PortalCard, ProfileForm } from "~/features/portal";
import { EMPLOYMENT_LABELS, Loadable, portalApi, useWorkforce, type Profile } from "~/features/workforce";
import { useQuery } from "~/hooks/useQuery";

export const meta = () => [{ title: pageTitle("My details") }];

/** Employment summary, the current performance review, availability & preferences, personal details, sign out. */
export default function PortalMe() {
  const { signOut } = useAuth();
  const { outletName } = useWorkforce();
  const query = useQuery(() => portalApi.profile().then((r) => r.profile), []);
  // The latest review still needing the employee (self-assessment, or acknowledging a signed one).
  const reviews = useQuery(() => myAppraisalApi.list().then((r) => r.appraisals), []);
  const review = reviews.data?.find((a) => a.status !== "acknowledged") ?? reviews.data?.[0];
  const [profile, setProfile] = useState<Profile>();
  useEffect(() => setProfile(query.data), [query.data]);

  return (
    <Loadable query={query}>
      {() =>
        profile && (
          <>
            <PortalCard title={`${profile.firstName} ${profile.lastName}`}>
              <dl className="grid grid-cols-2 gap-3">
                {[
                  { label: "Employee ID", value: profile.employeeId ?? "—" },
                  { label: "Position", value: profile.position || "—" },
                  { label: "Home outlet", value: outletName(profile.outlet) || "—" },
                  { label: "Employment", value: profile.employmentType ? EMPLOYMENT_LABELS[profile.employmentType] : "—" },
                ].map((d) => (
                  <div key={d.label} className="rounded-md bg-gray-100 px-3.5 py-2.5">
                    <dt className="type-caption text-muted">{d.label}</dt>
                    <dd className="type-label font-bold text-heading">{d.value}</dd>
                  </div>
                ))}
              </dl>
            </PortalCard>
            {review && <MyReviewCard appraisal={review} onChange={reviews.reload} />}
            <AvailabilityForm profile={profile} onSaved={setProfile} />
            <ProfileForm profile={profile} onSaved={setProfile} />
            <Button variant="secondary" fullWidth size="md" leftIcon="logout" onClick={() => void signOut()}>
              Sign out
            </Button>
          </>
        )
      }
    </Loadable>
  );
}
