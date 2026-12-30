import { getPersonDisplayName, getPersonGivenNames } from "@/lib/heritage-data";
import { describe, expect, it } from "vitest";
import { exportFilename, exportToCsv, exportToGedcom } from "@/lib/tree-export";
import {
  findImportMatches,
  generateCsvTemplate,
  parseCsv,
  parseGedcom,
  type TreeImport,
} from "@/lib/tree-import";
import type { FamilyLink, Person } from "@/lib/heritage-data";

const person = (id: string, full_name: string, details: Partial<Person> = {}) =>
  ({
    id,
    full_name,
    surname: "Mokoena",
    maiden_surname: "",
    married_surname: "",
    praise_name: "",
    gender: "unspecified",
    is_living: true,
    biography: "",
    birth_place: "",
    resting_place: "",
    birth_year: null,
    birth_month: null,
    birth_day: null,
    birth_precision_code: "unknown",
    death_year: null,
    death_month: null,
    death_day: null,
    death_precision_code: "unknown",
    clans: [],
    cultures: [],
    ...details,
  }) as unknown as Person;
const born = (year: number, precision: string, month: number | null = null, day?: number) => ({
  birth_year: year,
  birth_month: month,
  birth_day: day ?? null,
  birth_precision_code: precision,
});
const link = (
  relationship_type: FamilyLink["relationship_type"],
  person_id: string,
  related_person_id: string,
  details: Partial<FamilyLink> = {},
): FamilyLink => {
  const id = details.id ?? `${relationship_type}-${person_id}-${related_person_id}`;
  return {
    key: id,
    id,
    table: relationship_type === "parent" ? "parent_child_links" : "unions",
    person_id,
    related_person_id,
    relationship_type,
    subtype: relationship_type === "parent" ? "biological" : "",
    status: relationship_type === "parent" ? "" : "current",
    certainty: "confirmed",
    notes: "",
    ...details,
  };
};

const longStory = `${"Ditšo tša rena ke lehumo. ".repeat(30)}\n\nShe wrote to family@example.com, "often".\n  - Indented line`;
const people = [
  person("sipho", "Sipho Mokoena", {
    gender: "male",
    is_living: false,
    ...born(1942, "circa"),
    death_year: 2001,
    death_month: 9,
    death_precision_code: "month",
    resting_place: "Ga-Mphahlele",
  }),
  // Known by a name that leaves the surname out.
  person("thandi", "Gogo Thandi Ntšhebele", {
    gender: "female",
    surname: "Dube",
    maiden_surname: "Šilowa",
    married_surname: "Mokoena",
    praise_name: "Mohlalefi",
    birth_place: "Marble Hall, Limpopo",
    ...born(1940, "decade"),
    biography: `${longStory}\n\nHome village: Ga-Mphahlele`,
  }),
  person("lerato", "Lerato Ndlovu", { gender: "female", surname: "Ndlovu", is_living: false }),
  person("neo", "Neo Mokoena", { gender: "male", ...born(1977, "exact", 9, 19) }),
  person("palesa", "Palesa Mokoena", { gender: "female", ...born(1980, "year") }),
  person("kabelo", "Kabelo Mokoena", { ...born(1999, "month", 9) }),
  person("zodwa", "Zodwa Khumalo", { gender: "female", surname: "Khumalo" }),
];
const relationships = [
  link("spouse", "sipho", "thandi", {
    id: "first-marriage",
    subtype: "customary_marriage",
    status: "former",
    startYear: 1960,
    endYear: 1970,
  }),
  link("spouse", "lerato", "sipho", {
    id: "second-marriage",
    subtype: "civil_marriage",
    status: "widowed",
    startYear: 1975,
  }),
  link("spouse", "neo", "zodwa", { id: "partners", subtype: "unmarried_partner" }),
  link("parent", "sipho", "neo", { unionId: "first-marriage" }),
  link("parent", "thandi", "neo", { unionId: "first-marriage" }),
  link("parent", "lerato", "palesa", { subtype: "adoptive", unionId: "second-marriage" }),
  link("parent", "sipho", "palesa", { subtype: "adoptive", unionId: "second-marriage" }),
  // Three parents, two of them parents together without a recorded partnership.
  link("parent", "neo", "kabelo", { certainty: "oral_tradition", notes: "Told by Gogo\nin 1999" }),
  link("parent", "palesa", "kabelo"),
  link("parent", "zodwa", "kabelo", { subtype: "guardian" }),
];
const family = { surname: "Mokoena" };

/** What a re-imported file says, by name instead of the file's own references. */
function facts({ persons, relationships: links }: TreeImport) {
  const nameOf = new Map(persons.map((draft) => [draft.ref, getPersonDisplayName(draft)]));
  return {
    parents: links
      .filter((item) => item.relationship_type === "parent")
      .map(
        (item) => `${nameOf.get(item.from)} > ${nameOf.get(item.to)}: ${item.relationship_subtype}`,
      )
      .sort(),
    partners: links
      .filter((item) => item.relationship_type === "spouse")
      .map((item) => ({
        names: [nameOf.get(item.from), nameOf.get(item.to)].sort().join(" + "),
        type: item.union_type_code ?? item.relationship_subtype,
        status:
          item.status_code ??
          (item.relationship_subtype === "former_spouse" ? "former" : "current"),
        start: item.start_year,
      }))
      .sort((one, two) => one.names.localeCompare(two.names)),
  };
}
const expected = {
  parents: [
    "Gogo Thandi Ntšhebele Dube > Neo Mokoena: biological",
    "Lerato Ndlovu > Palesa Mokoena: adoptive",
    "Neo Mokoena > Kabelo Mokoena: biological",
    "Palesa Mokoena > Kabelo Mokoena: biological",
    "Sipho Mokoena > Neo Mokoena: biological",
    "Sipho Mokoena > Palesa Mokoena: adoptive",
    "Zodwa Khumalo > Kabelo Mokoena: guardian",
  ],
  partners: [
    {
      names: "Gogo Thandi Ntšhebele Dube + Sipho Mokoena",
      type: "customary_marriage",
      status: "former",
      start: 1960,
    },
    {
      names: "Lerato Ndlovu + Sipho Mokoena",
      type: "civil_marriage",
      status: "widowed",
      start: 1975,
    },
    {
      names: "Neo Mokoena + Zodwa Khumalo",
      type: "unmarried_partner",
      status: "current",
      start: null,
    },
  ],
};
const nameAndDates = (persons: (Person | TreeImport["persons"][number])[]) =>
  persons.map((item) => ({
    full_name: getPersonGivenNames(item),
    surname: item.surname,
    maiden_surname: item.maiden_surname,
    married_surname: item.married_surname,
    gender: item.gender,
    is_living: item.is_living,
    birth_place: item.birth_place,
    resting_place: item.resting_place,
    born: [item.birth_year, item.birth_month, item.birth_day, item.birth_precision_code],
    died: [item.death_year, item.death_month, item.death_day, item.death_precision_code],
  }));

describe("GEDCOM export", () => {
  const text = exportToGedcom(family, people, relationships, new Date(2026, 11, 26));

  it("is a GEDCOM 5.5.1 file in UTF-8 whose lines stay under 248 characters", () => {
    const lines = text.trimEnd().split("\r\n");
    expect(lines[0]).toBe("0 HEAD");
    expect(lines).toEqual(
      expect.arrayContaining([
        "1 SOUR SETLOGO",
        "2 VERS 5.5.1",
        "1 CHAR UTF-8",
        "1 DATE 26 DEC 2026",
      ]),
    );
    expect(lines.at(-1)).toBe("0 TRLR");
    expect(lines.every((line) => /^\d @?\w/.test(line) && line.length < 248)).toBe(true);
    expect(new Set(text.match(/^0 @\w+@/gm)).size).toBe(text.match(/^0 @/gm)?.length);
  });

  it("writes dates only as exactly as they are known", () => {
    for (const date of ["ABT 1942", "SEP 2001", "BET 1940 AND 1949", "19 SEP 1977", "1980"])
      expect(text).toContain(`2 DATE ${date}\r\n`);
    // Lerato has passed away, but nobody recorded when.
    expect(text).toMatch(/1 NAME Lerato \/Ndlovu\/\r\n(?:[2] .*\r\n)*1 SEX F\r\n1 DEAT Y\r\n/);
  });

  it("comes back with every name, date, marriage and adoptive parent", () => {
    const back = parseGedcom(text);
    expect(nameAndDates(back.persons)).toEqual(nameAndDates(people));
    expect(facts(back)).toEqual(expected);
    expect(back.relationships.find((item) => item.certainty === "oral_tradition")?.notes).toBe(
      "Told by Gogo\nin 1999",
    );
    expect(back.warnings).toEqual([]);
  });

  it("keeps a long story word for word and adds clan details other programs would miss", () => {
    const [, thandi] = parseGedcom(text).persons;
    expect(thandi?.biography).toBe(`${people[1]?.biography}\n\nPraise name: Mohlalefi`);
  });

  it("does not invent a partnership between two parents nobody recorded as partners", () => {
    expect(facts(parseGedcom(text)).partners.some(({ names }) => names.includes("Palesa"))).toBe(
      false,
    );
  });

  it("is recognised by the same family instead of being added twice", () => {
    const matches = findImportMatches(parseGedcom(text).persons, people);
    expect(matches.map(({ exactUid }) => exactUid)).toEqual(people.map(() => true));
    expect(matches.map(({ matches: [saved] }) => saved?.id)).toEqual(people.map(({ id }) => id));
  });

  it("gives a full wedding date back its place without repeating it at every export", () => {
    const wed = link("spouse", "sipho", "thandi", {
      startYear: 1960,
      notes: "Marriage date: 12 JUN 1960\nAt the old church",
    });
    const once = exportToGedcom(family, people, [wed]);
    expect(once).toContain("1 MARR\r\n2 DATE 12 JUN 1960\r\n");
    expect(parseGedcom(once).relationships[0]).toMatchObject({
      start_year: 1960,
      notes: "Marriage date: 12 JUN 1960\nAt the old church",
    });
  });
});

describe("spreadsheet export", () => {
  const text = exportToCsv(people, relationships);

  it("starts with the UTF-8 mark Excel needs and the template's own columns", () => {
    expect(text.startsWith("\uFEFF")).toBe(true);
    const template = generateCsvTemplate().split("\r\n")[0] ?? "";
    expect(text.split("\r\n")[0]?.startsWith(template)).toBe(true);
  });

  it("links parents and partners by row and escapes commas, quotes and line breaks", () => {
    expect(text).toContain("\r\nP4,Neo,Mokoena,,M,1977-09-19,,P1,P2,biological,P7,unmarried");
    expect(text).toContain('"Marble Hall, Limpopo"');
    expect(text).toContain('""often"".\n');
    expect(text).toContain('"P2; P3","former; widowed"');
  });

  it("comes back with every name, date, marriage and adoptive parent", () => {
    const back = parseCsv(text);
    expect(nameAndDates(back.persons)).toEqual(nameAndDates(people));
    expect(facts(back)).toEqual(expected);
    expect(back.placeholderCount).toBe(0);
    expect(back.warnings).toEqual([]);
  });

  it("puts noted villages and saved clans in their columns, and keeps the story itself", () => {
    const clan = { clan_name: "Bakwena", clan_branch: "", affiliation_type_code: "maternal" };
    const [first = person("x", "X")] = [people[1]].filter((item) => !!item);
    const back = parseCsv(
      exportToCsv([{ ...first, clans: [clan as Person["clans"][number]] }], []),
    );
    expect(back.persons[0]?.biography).toBe(
      `${longStory}\n\nMaternal clan: Bakwena\n\nPraise name: Mohlalefi\n\nHome village: Ga-Mphahlele`,
    );
  });

  it("never lets a saved detail run as a formula in Excel, and restores it on import", () => {
    const risky = person("a", '=HYPERLINK("http://example.com")', {
      biography: "- first\n- second",
    });
    const file = exportToCsv([risky], []);
    expect(file).toContain(`"'=HYPERLINK(`);
    expect(parseCsv(file).persons[0]).toMatchObject({
      full_name: '=HYPERLINK("http://example.com")',
      biography: "- first\n- second",
    });
  });
});

it("names the file after the family and the day", () => {
  expect(exportFilename("Ntšhebele / Dube", "ged", new Date(2026, 0, 5))).toBe(
    "ntshebele-dube-family-tree-2026-01-05.ged",
  );
});

describe("phone numbers in exported files", () => {
  it("holds phone numbers only when the Owner asks, and only of living relatives", () => {
    const [local, abroad, gone] = [
      person("a", "Lerato", { phone_number: "0713704395" }),
      person("b", "Neo", { phone_number: "+267 71 234 567" }),
      person("c", "Gogo", { phone_number: "0820000000", is_living: false }),
    ];
    const everyone = [local, abroad, gone] as Person[];
    expect(exportToCsv(everyone, [])).not.toMatch(/phone|370|234 567|0820/);
    const file = exportToCsv(everyone, [], { phoneNumbers: true });
    expect(parseCsv(file).persons.map((back) => back.phone_number)).toEqual([
      "071 370 4395",
      "+267 71 234 567",
      "",
    ]);
  });

  it("never puts a phone number in a GEDCOM file", () => {
    const file = exportToGedcom(
      { surname: "Mokoena" },
      [person("a", "Lerato", { phone_number: "0713704395" })],
      [],
    );
    expect(file).not.toMatch(/PHON|3704395/);
  });
});
