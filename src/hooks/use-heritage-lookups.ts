import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { FamilyUnion } from "@/lib/heritage-data";

/** One fixed choice; retired ones are kept so records that use them still show their name. */
export type Choice = { code: string; label: string; is_active: boolean };

const codeTables = [
  "languages",
  "parentage_types",
  "union_types",
  "union_statuses",
  "certainty_levels",
  "date_precisions",
  "source_types",
  "clan_affiliation_types",
] as const;

export type HeritageLookups = Record<(typeof codeTables)[number], Choice[]> & {
  /** Countries, each with the age at which someone there is an adult. */
  jurisdictions: (Choice & { minor_age_threshold: number })[];
};

/** Stands in until the lists have loaded. */
export const noLookups: HeritageLookups = {
  jurisdictions: [],
  languages: [],
  parentage_types: [],
  union_types: [],
  union_statuses: [],
  certainty_levels: [],
  date_precisions: [],
  source_types: [],
  clan_affiliation_types: [],
};

async function loadLookups(): Promise<HeritageLookups> {
  const readCodes = async (table: (typeof codeTables)[number]) => {
    const { data, error } = await supabase
      .from(table)
      .select("code, label, is_active")
      .order("sort_order");
    if (error) throw error;
    return [table, data] as const;
  };
  const readCountries = async () => {
    const { data, error } = await supabase
      .from("jurisdictions")
      .select("country_code, country_name, minor_age_threshold")
      .order("country_name");
    if (error) throw error;
    const countries = data.map((row) => ({
      code: row.country_code,
      label: row.country_name,
      is_active: true,
      minor_age_threshold: row.minor_age_threshold,
    }));
    // "Another country" belongs at the end, not among the A's.
    return [
      "jurisdictions",
      countries.sort((a, b) => Number(a.code === "OTHER") - Number(b.code === "OTHER")),
    ] as const;
  };
  const lists = await Promise.all([readCountries(), ...codeTables.map(readCodes)]);
  return { ...noLookups, ...Object.fromEntries(lists) };
}

/** Every fixed list of choices, read once and kept for the whole visit. */
export function useHeritageLookups() {
  return useQuery({
    queryKey: ["heritage-lookups"],
    queryFn: loadLookups,
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

export const labelOf = (choices: Choice[], code: string) =>
  choices.find((choice) => choice.code === code)?.label ?? code;

/** What is known about a partnership, such as "Customary marriage · Former · 1980–1990". */
export function describeUnion(union: FamilyUnion, lookups: HeritageLookups) {
  const { start_year: start, end_year: end } = union;
  return [
    union.union_type_code ? labelOf(lookups.union_types, union.union_type_code) : "",
    labelOf(lookups.union_statuses, union.status_code),
    start && end ? `${start}–${end}` : start ? `From ${start}` : end ? `Until ${end}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
