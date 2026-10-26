/** Shared status palette, so Alert, IconTile and friends stay consistent. */
export type Tone = "brand" | "success" | "danger" | "warning" | "neutral";

export const TONE_STYLES: Record<Tone, { soft: string; ink: string; icon: string }> = {
  brand: { soft: "bg-brand-50", ink: "text-brand-500", icon: "info" },
  success: { soft: "bg-green-100", ink: "text-green-500", icon: "check_circle" },
  danger: { soft: "bg-red-100", ink: "text-red-500", icon: "error" },
  warning: { soft: "bg-amber-100", ink: "text-amber-700", icon: "warning" },
  neutral: { soft: "bg-gray-100", ink: "text-brand-500", icon: "info" },
};
