import { describe, expect, it } from "vitest";
import type { ParentLink, Person } from "@/lib/heritage-data";
import { familyHint, filterPeople, type PersonFilter } from "@/lib/person-search";

const person = (id: string, full_name: string, details: Partial<Person> = {}) =>
  ({
    id,
    full_name,
    family_id: "f",
    surname: full_name.split(" ").at(-1),
    maiden_surname: "",
    married_surname: "",
    birth_place: "",
    biography: "",
    birth_year: null,
    birth_month: null,
    birth_day: null,
    birth_precision_code: details.birth_year ? "year" : "unknown",
    death_year: null,
    death_month: null,
    death_day: null,
    death_precision_code: details.death_year ? "year" : "unknown",
    clans: [],
    cultures: [],
    ...details,
  }) as unknown as Person;

const primary = person("me", "Lerato Dube", { birth_year: 1977 });
const people = [
  primary,
  person("age", "Sipho Khumalo", { birth_year: 1978, death_year: 2001 }),
  person("surname", "Thabo Dube", { birth_year: 1940, birth_place: "Ga-Mphahlele" }),
  person("married", "Zanele Nkosi", {
    married_surname: "Dube",
    birth_year: 1910,
    biography: "Quiet and kind\n\nHome village: Marble Hall",
  }),
  person("double", "Lérato Jane Dube", { birth_year: 1976 }),
  person("given", "Lerato Mokoena", {
    clans: [{ clan_name: "Bakone", clan_branch: "", surname_variants: ["Mokwena"] }] as never,
  }),
  person("none", "Peter Smith", { birth_year: 1900 }),
];
const ids = (filter: PersonFilter, search = "", more = {}) =>
  filterPeople({ people, primary, filter, search, ...more }).map(({ id }) => id);
const parentOf = (parent: string, child: string) =>
  ({
    parent_person_id: parent,
    child_person_id: child,
    parentage_type_code: "biological",
  }) as ParentLink;

describe("finding a relative to merge", () => {
  it("puts the strongest likely matches first and leaves out the person themselves", () => {
    expect(ids("likely")).toEqual(["double", "given", "surname", "married", "age"]);
  });

  it("never suggests a dismissed pair or someone's own parent, child or partner", () => {
    expect(
      ids("likely", "", {
        dismissedPairs: [{ person_a_id: "double", person_b_id: "me" }],
        parentLinks: [parentOf("given", "me"), parentOf("me", "surname")],
        unions: [{ union_partners: [{ person_id: "me" }, { person_id: "married" }] }],
      }),
    ).toEqual(["age"]);
  });

  it("keeps relatives sharing any surname, birth or married", () => {
    expect(ids("surname").sort()).toEqual(["double", "married", "surname"]);
  });

  it.each([
    ["LERATO", ["double", "given"]],
    ["1940", ["surname"]],
    ["2001", ["age"]],
    ["mphahlele", ["surname"]],
    ["marble hall", ["married"]],
    ["bakone", ["given"]],
    ["mokwena", ["given"]],
    ["nkosi dube", ["married"]],
    ["lerato 1976", ["double"]],
    ["nobody", []],
  ])("finds %s by name, clan, village or year", (search, found) => {
    expect(ids("all", search)).toEqual(found);
  });

  it("tells namesakes apart by their parents and partners, or else their children", () => {
    const links = [parentOf("surname", "me"), parentOf("me", "none")];
    const unions = [{ union_partners: [{ person_id: "me" }, { person_id: "age" }] }];
    expect(familyHint("me", people, links, unions)).toBe(
      "Child of Thabo Dube · Partner of Sipho Khumalo",
    );
    expect(familyHint("surname", people, links, unions)).toBe("Parent of Lerato Dube");
    expect(familyHint("given", people, links, unions)).toBe("");
  });
});
