import { useId } from "react";
import { cn } from "~/lib/cn";

export interface LineChartProps {
  data: number[];
  /** Labels under the plot, spread evenly (not necessarily one per point). */
  labels?: string[];
  height?: number;
  /** Index of the point marked with a dot and a dashed drop line (e.g. today). */
  marker?: number;
  /** A dashed horizontal reference line, in data units (e.g. a daily budget). */
  target?: number;
  targetLabel?: string;
  /** Faded fill under the line. */
  area?: boolean;
  /** Points from this index on are drawn dashed (e.g. planned vs actual). */
  dashedFrom?: number;
  format?: (v: number) => string;
  /** Accessible summary of what the chart shows. */
  label: string;
  className?: string;
}

/** Single-series trend line from the design system. Scales to its container's width. */
export function LineChart({ data, labels, height = 220, marker, target, targetLabel, area = true, dashedFrom, format = String, label, className }: LineChartProps) {
  const gradient = useId();
  if (data.length < 2) return null;
  const w = 1000;
  const h = height;
  const values = target != null ? [...data, target] : data;
  const max = Math.max(...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const x = (i: number) => (i * w) / (data.length - 1);
  const y = (v: number) => h - ((v - min) / span) * (h - 24) - 12;
  const pts = data.map((v, i) => [x(i), y(v)] as const);
  const path = (list: readonly (readonly [number, number])[]) => list.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const split = dashedFrom != null && dashedFrom > 0 && dashedFrom < data.length ? dashedFrom : null;
  const solid = split != null ? pts.slice(0, split + 1) : pts;
  const mi = marker == null ? -1 : Math.min(pts.length - 1, Math.max(0, marker));

  return (
    <figure className={cn("relative m-0", className)}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" className="block overflow-visible" role="img" aria-label={`${label}: from ${format(data[0])} to ${format(data[data.length - 1])}`}>
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand-500)" stopOpacity="0.2" />
            <stop offset="100%" stopColor="var(--color-brand-500)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((i) => (
          <line key={i} x1="0" x2={w} y1={(h / 3) * i} y2={(h / 3) * i} stroke="var(--color-gray-200)" strokeWidth="1" strokeDasharray="6 8" vectorEffect="non-scaling-stroke" />
        ))}
        {area && <path d={`${path(pts)} L${w} ${h} L0 ${h} Z`} fill={`url(#${gradient})`} />}
        {target != null && <line x1="0" x2={w} y1={y(target)} y2={y(target)} stroke="var(--color-brand-400)" strokeWidth="2" strokeDasharray="8 8" vectorEffect="non-scaling-stroke" />}
        <path d={path(solid)} fill="none" stroke="var(--color-brand-500)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {split != null && <path d={path(pts.slice(split))} fill="none" stroke="var(--color-brand-400)" strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
        {mi >= 0 && (
          <>
            <line x1={pts[mi][0]} x2={pts[mi][0]} y1={pts[mi][1]} y2={h} stroke="var(--color-brand-400)" strokeWidth="1" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
            <circle cx={pts[mi][0]} cy={pts[mi][1]} r="6" fill="white" stroke="var(--color-brand-500)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
          </>
        )}
      </svg>
      {target != null && targetLabel && (
        <span className="absolute right-0 type-caption font-bold text-brand-500" style={{ top: Math.max(0, y(target) - 22) }}>
          {targetLabel}
        </span>
      )}
      {labels && (
        <div className="mt-2.5 flex justify-between">
          {labels.map((l, i) => (
            <span key={`${l}-${i}`} className="type-caption text-muted">
              {l}
            </span>
          ))}
        </div>
      )}
    </figure>
  );
}
