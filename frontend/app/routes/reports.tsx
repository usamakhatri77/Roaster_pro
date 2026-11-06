import { useState } from "react";
import { Badge, BarChart, ButtonLink, SegmentedControl, WidgetCard, type Tone } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { reportsApi, type WorkforceCostReport } from "~/features/reports/api";
import { Loadable, PageHeader, RequirePermission } from "~/features/workforce";
import { useQuery } from "~/hooks/useQuery";
import { hours, money, money0, plural } from "~/lib/format";

export const meta = () => [{ title: pageTitle("Reports") }];

type Tab = "wage" | "overtime" | "outlet" | "superTax";

const TABS: Record<Tab, { label: string; title: string; sub: string }> = {
  wage: { label: "Wage cost", title: "Wage cost analysis", sub: "Total wage cost per week across all outlets" },
  overtime: { label: "Overtime", title: "Overtime analysis", sub: "Overtime hours per week" },
  outlet: { label: "By outlet", title: "Cost by outlet", sub: "Last fortnight by outlet — ordinary (cyan) vs penalties and overtime (purple)" },
  superTax: { label: "Super & tax", title: "Super & tax analysis", sub: "Estimated PAYG withholding plus superannuation per week" },
};

export default function ReportsRoute() {
  return (
    <RequirePermission permission="viewReports">
      <ReportsPage />
    </RequirePermission>
  );
}

/** Workforce cost reports from timesheets, with CSV (Excel) and PDF exports. */
function ReportsPage() {
  const [tab, setTab] = useState<Tab>("wage");
  const report = useQuery(() => reportsApi.workforceCost(), []);

  return (
    <>
      <PageHeader title="Reports" description="Eight weeks of workforce cost from timesheets — hours × each person's rate and award multipliers." />
      <div className="flex flex-wrap items-center gap-2.5 rounded-card bg-card px-5 py-4 shadow-card">
        <SegmentedControl label="Report" value={tab} onChange={setTab} options={(Object.keys(TABS) as Tab[]).map((value) => ({ value, label: TABS[value].label }))} />
        <div className="flex-1" />
        <ButtonLink size="sm" leftIcon="table_view" to={reportsApi.csvUrl} reloadDocument download>
          Excel (CSV)
        </ButtonLink>
        <ButtonLink size="sm" variant="secondary" leftIcon="picture_as_pdf" to={reportsApi.pdfUrl} reloadDocument download>
          PDF
        </ButtonLink>
      </div>
      <Loadable query={report}>{(r) => <ReportBody report={r} tab={tab} />}</Loadable>
    </>
  );
}

function ReportBody({ report: r, tab }: { report: WorkforceCostReport; tab: Tab }) {
  const last = r.labels.length - 1;
  const chart =
    tab === "outlet" ? (
      <BarChart
        label="Cost by outlet, last fortnight"
        variant="duo"
        data={r.byOutlet.map((o) => o.penalty)}
        secondary={r.byOutlet.map((o) => o.ordinary)}
        labels={r.byOutlet.map((o) => o.outlet.code)}
        height={240}
        format={money0}
      />
    ) : (
      <BarChart
        label={TABS[tab].title}
        data={tab === "wage" ? r.series.wageCost : tab === "overtime" ? r.series.overtime : r.series.superTax}
        labels={r.labels}
        highlight={last}
        height={240}
        format={tab === "overtime" ? (v) => hours(v) : money0}
      />
    );

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,360px),1fr))] items-start gap-5">
      <WidgetCard title={TABS[tab].title} subtitle={TABS[tab].sub}>
        {chart}
      </WidgetCard>
      <WidgetCard title="Period over period" subtitle="This fortnight vs the previous one">
        <div className="flex flex-col">
          {r.periodOverPeriod.map((row) => {
            const value = row.format === "money" ? money(row.value) : row.format === "hours" ? hours(row.value) : `${row.value.toFixed(1)}% of gross`;
            const up = (row.change ?? 0) > 0;
            const tone: Tone = row.change == null || row.change === 0 || !row.goodWhen ? "neutral" : (row.goodWhen === "up") === up ? "success" : "danger";
            return (
              <div key={row.key} className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-b-0">
                <div className="min-w-0">
                  <div className="type-label font-bold text-heading">{row.label}</div>
                  <div className="type-caption text-muted">
                    {value}
                    {row.people != null && row.value > 0 && ` across ${plural(row.people, "employee")}`}
                  </div>
                </div>
                <Badge tone={tone} icon={row.change == null ? undefined : up ? "trending_up" : "trending_down"}>
                  {row.change == null ? "New" : `${up ? "+" : ""}${row.change.toFixed(2)}%`}
                </Badge>
              </div>
            );
          })}
        </div>
      </WidgetCard>
    </div>
  );
}
