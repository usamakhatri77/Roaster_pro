import { Link, type LinkProps } from "react-router";
import { cn } from "~/lib/cn";

/** Inline brand-coloured link for in-app routes. Use a plain <a> for external URLs. */
export function TextLink({ className, ...rest }: LinkProps) {
  return <Link className={cn("type-label text-link transition-colors hover:text-brand-600 hover:underline", className)} {...rest} />;
}
