import { useState } from "react";
import { Badge, BarChart, ButtonLink, Icon, SegmentedControl, WidgetCard, type Tone } from "~/components/ui";
import { pageTitle } from "~/config/brand";
import { reportsApi, type WorkforceCostReport } from "~/features/reports/api";
import { Loadable, PageHeader, RequirePermission } from "~/features/workforce";
import { useQuery } from "~/hooks/useQuery";
import { hours, money, money0, plural } from "~/lib/format";

export const meta = () => [{ title: pageTitle("Reports") }];

type Tab = "wage" | "overtime" | "outlet" | "superTax" | "downloads";

const TABS: Record<Tab, { label: string; title: string; sub: string }> = {
  wage: { label: "Wage cost", title: "Wage cost analysis", sub: "Total wage cost per week across all outlets" },
  overtime: { label: "Overtime", title: "Overtime analysis", sub: "Overtime hours per week" },
  outlet: { label: "By outlet", title: "Cost by outlet", sub: "Last fortnight by outlet — ordinary (cyan) vs penalties and overtime (purple)" },
  superTax: { label: "Super & tax", title: "Super & tax analysis", sub: "Estimated PAYG withholding plus superannuation per week" },
  downloads: { label: "Excel reports", title: "Download reports", sub: "Formatted Excel workbooks generated from pay run data" },
};

const REPORT_TYPES = [
  { label: "Workforce cost", description: "Eight-week summary with outlet breakdown and period comparison.", url: reportsApi.xlsxUrl, icon: "monitoring" },
  { label: "Salary register", description: "Every pay run item — employee, period, gross, PAYG, HECS/HELP, super, net.", url: reportsApi.salaryRegisterUrl, icon: "receipt_long" },
  { label: "Tax summary", description: "Per-employee totals for the financial year — gross, PAYG, HECS/HELP, super.", url: reportsApi.taxSummaryUrl, icon: "account_balance" },
  { label: "Super liability", description: "Outstanding super per employee grouped by fund.", url: reportsApi.superLiabilityUrl, icon: "savings" },
  { label: "Leave liability", description: "Current leave balances multiplied by each employee's base rate.", url: reportsApi.leaveLiabilityUrl, icon: "event_available" },
] as const;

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
          CSV
        </ButtonLink>
        <ButtonLink size="sm" variant="secondary" leftIcon="picture_as_pdf" to={reportsApi.pdfUrl} reloadDocument download>
          PDF
        </ButtonLink>
      </div>
      {tab === "downloads" ? (
        <WidgetCard title={TABS.downloads.title} subtitle={TABS.downloads.sub}>
          <div className="flex flex-col gap-1">
            {REPORT_TYPES.map((r) => (
              <a
                key={r.label}
                href={r.url}
                download
                className="flex items-center gap-4 rounded-lg px-4 py-3 transition-colors hover:bg-brand-50"
              >
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-500">
                  <Icon name={r.icon} size={20} filled />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="type-label font-bold text-heading">{r.label}</div>
                  <div className="type-caption text-muted">{r.description}</div>
                </div>
                <Icon name="download" size={20} className="shrink-0 text-muted" />
              </a>
            ))}
          </div>
        </WidgetCard>
      ) : (
        <Loadable query={report}>{(r) => <ReportBody report={r} tab={tab} />}</Loadable>
      )}
    </>
  );
}

function ReportBody({ report: r, tab }: { report: WorkforceCostReport; tab: Exclude<Tab, "downloads"> }) {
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
