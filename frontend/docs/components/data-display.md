# Avatar · Badge · StatCard · WidgetCard · Meter · Sparkline · DataTable

Ported from the Nebula design system (`_ds/.../components/data`). All take `className` for
layout only.

## Avatar — `Avatar.tsx`

```tsx
<Avatar name="Aisha Rahman" />              // initials "AR" on brand-50
<Avatar name="Tom Whelan" size="sm" />      // sm 32 · md 40 (default) · lg 56
<Avatar name="Priya Naidu" src={url} ring /> // photo + white ring
```
The name is always available to screen readers. `initialsOf(name)` is exported too.

## Badge — `Badge.tsx`

Status pill. Tones from `tones.ts`.

```tsx
<Badge tone="success" icon="check_circle">Approved</Badge>
<Badge tone="warning">Draft · 2 changes</Badge>
<Badge tone="danger" variant="solid">Blocked</Badge>
```

## StatCard — `StatCard.tsx`

KPI tile. `variant="brand"` is the gradient card — use it for one figure per row.

```tsx
<StatCard label="Rostered this week" value="247.5h" icon="schedule" hint="14 – 20 Sep" />
<StatCard label="Wage cost" value="$7,979" variant="brand" spark={[18, 21, 20, 24]} />
```

## WidgetCard — `WidgetCard.tsx`

Titled panel. `action` sits top-right; `accent="danger" | "warning"` adds the coloured left edge
used by alert panels.

```tsx
<WidgetCard title="Open shifts" subtitle="Drag onto the grid" action={<Badge>3</Badge>} padding="md">…</WidgetCard>
```

## Meter — `Meter.tsx`

Stacked horizontal bar with an optional marker (a target or cap). `label` is required — it's
the accessible summary.

```tsx
<Meter
  max={40} marker={38} label="31 worked, 6 rostered, cap 38"
  segments={[
    { value: 31, className: "bg-brand-500", label: "Worked" },
    { value: 6, className: "bg-brand-200", label: "Still rostered" },
  ]}
/>
```

## Sparkline — `Sparkline.tsx`

Axis-less trend line, decorative (`aria-hidden`). `<Sparkline data={[3, 5, 4, 7]} />`.

## DataTable — `DataTable.tsx`

Typed, accessible table in the design's style; scrolls sideways below `minWidth`.

```tsx
<DataTable
  caption="Timesheets"
  rows={entries}
  rowKey={(e) => e.id}
  rowTone={(e) => (e.clean ? undefined : "danger")}   // highlights flagged rows
  columns={[
    { key: "name", header: "Employee", render: (e) => e.employee.name },
    { key: "hours", header: "Actual", align: "right", render: (e) => hours(e.paidHours) },
  ]}
  empty="No timesheets in this period."
/>
```

## SearchField — `SearchField.tsx`

White pill search box (team directory). `label` is the accessible name; `trailing` shows a count.

```tsx
<SearchField label="Search the team" value={q} onValueChange={setQ} trailing="8 of 12" />
```

## DetailList — `DetailList.tsx`

Label / value rows with hairlines — profiles, STP summary, payslip lines.

```tsx
<DetailList items={[
  { label: "Ordinary hours", detail: "60h @ $28.40", value: "$1,704.00" },
  { label: "PAYG withholding", value: "-$362.00", tone: "danger" },
  { label: "Net pay", value: "$1,874.78", tone: "success", strong: true },
]} />
```

## Slider — `Slider.tsx`

Labelled range input with a big readout (appraisal KPI scores). `value={null}` shows "—" until set.

```tsx
<Slider label="Service quality" hint="Weighting 35%" value={score} onValueChange={setScore} />
```
