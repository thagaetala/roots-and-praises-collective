import { describe, expect, it } from "vitest";
import { findDuplicatePersonPairs, type Person } from "@/lib/heritage-data";
import { combinedBiography, mergedPersonFields } from "@/lib/person-merge";
const person = (
  id: string,
  name: string,
  year: number | null = null,
  extra: Partial<Person> = {},
) =>
  ({
    id,
    family_id: "family",
    full_name: name,
    surname: "Dube",
    maiden_surname: "",
    married_surname: "",
    birth_year: year,
    birth_month: null,
    birth_day: null,
    birth_precision_code: "unknown",
    death_year: null,
    death_month: null,
    death_day: null,
    death_precision_code: "unknown",
    is_living: true,
    biography: "",
    clans: [],
    cultures: [],
    ...extra,
  }) as Person;
describe("possible duplicate suggestions", () => {
  it("finds names with casing, spacing and reordered given names", () => {
    expect(
      findDuplicatePersonPairs([
        person("a", "  LERATO Dube ", 1977),
        person("b", "Lerato   Dube", 1977),
      ])[0]?.reason,
    ).toBe("Same name & birth year");
    expect(
      findDuplicatePersonPairs([
        person("a", "Piet Motsake Dube"),
        person("b", "Motsake Piet Dube"),
      ]),
    ).toHaveLength(1);
  });
  it("never suggests people from different families or distant birth years", () => {
    expect(
      findDuplicatePersonPairs([
        person("a", "Lerato Dube", 1977),
        person("b", "Lerato Dube", 1997),
      ]),
    ).toEqual([]);
    expect(
      findDuplicatePersonPairs([
        person("a", "Lerato Dube"),
        person("b", "Lerato Dube", null, { family_id: "other" }),
      ]),
    ).toEqual([]);
  });
  it("accepts nearby years and returns no candidates for empty or single lists", () => {
    expect(
      findDuplicatePersonPairs([
        person("a", "Lerato Dube", 1977),
        person("b", "Lerato Dube", 1979),
      ]),
    ).toHaveLength(1);
    expect(findDuplicatePersonPairs([])).toEqual([]);
    expect(findDuplicatePersonPairs([person("a", "Lerato")])).toEqual([]);
  });
});
describe("field selection", () => {
  it("combines different stories but never doubles identical biographies", () => {
    const a = person("a", "A", null, { biography: "One" }),
      b = person("b", "B", null, { biography: "Two" });
    expect(combinedBiography(a, b)).toBe("One\n\nTwo");
    expect(combinedBiography(a, a)).toBe("One");
  });
  it("keeps date groups together and never makes someone deceased living by selecting a death date", () => {
    const a = person("a", "A"),
      b = person("b", "B", 1977, {
        birth_month: 9,
        birth_day: 19,
        birth_precision_code: "exact",
        is_living: false,
        death_year: 2000,
        death_precision_code: "year",
      });
    const fields = mergedPersonFields(
      a,
      b,
      { "Birth date / year": "remove", "Living / passed away and death date": "remove" },
      "Both",
    );
    expect(fields).toMatchObject({
      birth_year: 1977,
      birth_month: 9,
      birth_day: 19,
      birth_precision_code: "exact",
      death_year: 2000,
      is_living: false,
      biography: "Both",
    });
    expect(fields).not.toHaveProperty("family_id");
  });
  it("keeps the only number recorded, unless the merged relative has passed away", () => {
    const [a, b] = [
      person("a", "A", null, { phone_number: "" }),
      person("b", "B", null, { phone_number: "071 370 4395" }),
    ];
    expect(mergedPersonFields(a, b, {}, "")["phone_number"]).toBe("071 370 4395");
    expect(mergedPersonFields({ ...a, is_living: false }, b, {}, "")["phone_number"]).toBe("");
  });
});
