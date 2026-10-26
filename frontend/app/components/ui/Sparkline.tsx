export interface SparklineProps {
  data: number[];
  width?: number;
  height?: number;
  /** Any CSS colour. Defaults to the brand colour. */
  color?: string;
}

/** Tiny trend line with no axes — for stat cards. Decorative: hidden from screen readers. */
export function Sparkline({ data, width = 72, height = 34, color = "var(--color-brand-500)" }: SparklineProps) {
  if (data.length < 2) return null;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const step = width / (data.length - 1);
  const d = data.map((v, i) => `${i ? "L" : "M"}${(i * step).toFixed(1)} ${(height - ((v - min) / (max - min || 1)) * height).toFixed(1)}`).join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block shrink-0 overflow-visible" aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
