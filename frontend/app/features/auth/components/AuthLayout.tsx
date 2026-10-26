import type { ReactNode } from "react";
import { BrandLockup, Icon } from "~/components/ui";
import { cn } from "~/lib/cn";

export interface AuthHeroProps {
  title: ReactNode;
  description?: ReactNode;
  /** Figures along the bottom, e.g. { value: "5", label: "Outlets live" }. */
  stats?: ReadonlyArray<{ value: string; label: string }>;
  /** Icon + label bullets along the bottom. */
  features?: ReadonlyArray<{ icon: string; label: string }>;
}

export interface AuthLayoutProps {
  hero: AuthHeroProps;
  children: ReactNode;
  /** Form column width: sm = 400px (sign in), md = 440px (sign up). */
  width?: "sm" | "md";
}

/**
 * Split screen used by every auth page: gradient brand panel on the left, form on the right.
 * Below `lg` the brand panel collapses into a slim header so the form comes first.
 */
export function AuthLayout({ hero, children, width = "sm" }: AuthLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-card lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <AuthHero {...hero} />

      <header className="bg-gradient-sheen px-4 py-4 sm:px-8 lg:hidden">
        <BrandLockup onDark />
      </header>

      <main className="flex flex-1 justify-center px-4 py-10 sm:px-10 lg:items-center lg:py-12">
        <div className={cn("flex w-full flex-col gap-[22px]", width === "sm" ? "max-w-[400px]" : "max-w-[440px]")}>{children}</div>
      </main>
    </div>
  );
}

function AuthHero({ title, description, stats, features }: AuthHeroProps) {
  return (
    <aside className="hidden flex-col justify-between gap-10 bg-gradient-sheen px-14 pt-14 pb-12 text-white lg:flex">
      <BrandLockup onDark />

      <div className="max-w-[440px]">
        <h1 className="mb-4 type-display text-white">{title}</h1>
        {description && <p className="text-md leading-relaxed text-white/88">{description}</p>}
      </div>

      {stats && (
        <dl className="flex flex-wrap gap-7">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col-reverse">
              <dt className="type-caption text-white/80">{s.label}</dt>
              <dd className="font-display text-h2 font-bold">{s.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {features && (
        <ul className="flex flex-col gap-3.5">
          {features.map((f) => (
            <li key={f.label} className="flex items-center gap-3 type-label text-white/92">
              <Icon name={f.icon} filled />
              {f.label}
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
