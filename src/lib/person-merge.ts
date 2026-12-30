import {
  getPersonGivenNames,
  birthOf,
  deathOf,
  formatHeritageDate,
  type Person,
} from "@/lib/heritage-data";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";

export const mergeGroups = [
  { label: "Full name", keys: ["full_name"] },
  { label: "Surname", keys: ["surname"] },
  { label: "Maiden / birth surname", keys: ["maiden_surname"] },
  { label: "Married surname", keys: ["married_surname"] },
  { label: "Gender", keys: ["gender"] },
  {
    label: "Birth date / year",
    keys: ["birth_year", "birth_month", "birth_day", "birth_precision_code"],
  },
  {
    label: "Living / passed away and death date",
    keys: ["is_living", "death_year", "death_month", "death_day", "death_precision_code"],
  },
  { label: "Cellphone number", keys: ["phone_number"] },
  { label: "Birthplace", keys: ["birth_place"] },
  { label: "Resting place", keys: ["resting_place"] },
  { label: "Praise name", keys: ["praise_name"] },
  { label: "Country", keys: ["country_code"] },
  { label: "Minor / adult override", keys: ["minor_override"] },
  { label: "Portrait photo", keys: ["avatar_storage_path"] },
  { label: "Import identifier", keys: ["gedcom_uid"] },
] as const;
/** What a field holds when nothing was recorded, as the database keeps it. */
export const emptyMergeValue = (key: string) =>
  key === "married_surname" || key === "phone_number" ? "" : null;
export function mergeValue(person: Person, label: string) {
  if (label === "Birth date / year") return formatHeritageDate(birthOf(person)) || "Not recorded";
  if (label === "Living / passed away and death date")
    return person.is_living
      ? "Living"
      : `Passed away · ${formatHeritageDate(deathOf(person)) || "date not recorded"}`;
  if (label === "Portrait photo")
    return person.avatar_storage_path ? "Portrait saved" : "Not recorded";
  if (label === "Minor / adult override")
    return person.minor_override === null ? "Auto" : person.minor_override ? "Minor" : "Adult";
  const group = mergeGroups.find((item) => item.label === label);
  return String(group ? (person[group.keys[0]] ?? "") : "") || "Not recorded";
}
export function mergedPersonFields(
  keep: Person,
  remove: Person,
  choices: Record<string, string>,
  biography: string,
) {
  const result: Record<string, string | number | boolean | null> = { biography };
  for (const group of mergeGroups) {
    const useful = (person: Person) =>
      group.keys.some(
        (key) =>
          person[key] !== null &&
          person[key] !== undefined &&
          person[key] !== "" &&
          person[key] !== "unknown" &&
          person[key] !== "unspecified",
      );
    const source =
      choices[group.label] === "remove" ||
      (!choices[group.label] && !useful(keep) && useful(remove))
        ? remove
        : keep;
    for (const key of group.keys) result[key] = source[key] ?? emptyMergeValue(key);
  }
  // A number is kept only to reach someone living.
  if (result["is_living"] === false) result["phone_number"] = "";
  result["full_name"] = getPersonGivenNames({
    full_name: String(result["full_name"] ?? ""),
    surname: String(result["surname"] ?? ""),
    married_surname: String(result["married_surname"] ?? ""),
  });
  return result;
}
export function combinedBiography(a: Person, b: Person) {
  return [...new Set([a.biography.trim(), b.biography.trim()].filter(Boolean))].join("\n\n");
}
export function mergeCounts(data: FamilyWorkspace, id: string) {
  return {
    connections:
      data.parentLinks.filter((l) => l.parent_person_id === id || l.child_person_id === id).length +
      data.unions.filter((u) => u.union_partners.some((p) => p.person_id === id)).length,
    photos:
      data.media.filter((m) => m.person_ids.includes(id) && m.media_type === "photo").length +
      (data.people.find((p) => p.id === id)?.avatar_storage_path ? 1 : 0),
    histories: data.histories.filter(
      (h) => h.person_ids.includes(id) || h.storyteller_person_id === id,
    ).length,
    praises: data.poetry.filter((p) => p.reciter_person_id === id).length,
    events: data.events.filter((e) => e.person_ids.includes(id)).length,
  };
}
