# BarChart · LineChart · ProgressGauge

Ported from the Nebula design system's `components/data/*`. Pure SVG/CSS, no chart library, and
they scale to their container. Each takes a required `label` that screen readers announce.

## BarChart — `BarChart.tsx`

```tsx
<BarChart label="Wage cost per week" data={[24820, 26140, 28760]} labels={["W36", "W37", "W38"]} highlight={2} format={money0} />
<BarChart label="Cost by outlet" variant="duo" data={penalty} secondary={ordinary} labels={codes} />
```

| Prop | Notes |
| --- | --- |
| `highlight` | index drawn in brand purple; the rest are grey (`solid` only) |
| `target`, `targetLabel` | dashed reference line in data units |
| `variant="duo"` + `secondary` | stacks `secondary` (cyan) under `data` (purple) |
| `format` | formats values for the hover title and screen-reader text |

Used by: Reports, Appraisals (score history).

## LineChart — `LineChart.tsx`

```tsx
<LineChart label="Cumulative wage cost" data={cumulative} marker={todayIndex} dashedFrom={firstPlanned} target={budget} targetLabel="Budget" labels={["26 Oct", "2 Nov", "8 Nov"]} />
```

`marker` puts a dot and drop line on one point; `dashedFrom` draws the rest of the line dotted
(actual vs planned); `target` adds a dashed horizontal line. Used by the dashboard's
"Wage cost vs budget".

## ProgressGauge — `ProgressGauge.tsx`

```tsx
<ProgressGauge value={63} caption="5 of 8 tasks complete" />
```

Half-circle gauge, `value` 0–100, `label` defaults to "63%". Used by Onboarding.
