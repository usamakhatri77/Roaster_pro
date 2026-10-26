import { useEffect, useState } from "react";
import { useDebouncedValue } from "~/hooks/useDebouncedValue";
import { authApi } from "./api";
import type { Company } from "./types";

/** Looks the company identifier up as the employee types (debounced). */
export function useCompanyLookup(slug: string) {
  const query = useDebouncedValue(slug.trim().toLowerCase(), 400);
  const [company, setCompany] = useState<Company | null>(null);

  useEffect(() => {
    setCompany(null);
    if (query.length < 2) return;
    let cancelled = false;
    authApi
      .findCompany(query)
      .then(({ company }) => !cancelled && setCompany(company))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [query]);

  return company;
}
