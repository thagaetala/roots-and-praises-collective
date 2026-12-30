import { describe, expect, it } from "vitest";
import { permissionsFor, type FamilyRole } from "@/lib/heritage-permissions";
import {
  getPersonDisplayName,
  getPersonGivenNames,
  getPersonSearchText,
  findByName,
  findDuplicatePersonPairs,
  type Person,
  TREE_COLUMN_WIDTH,
  arrangeFamilyTree,
  buildTimeline,
  changeFamilySearch,
  ancestorGenerations,
  changePersonSearch,
  changeTreeSearch,
  describeKinship,
  familyOf,
  findKinship,
  findRelationshipPath,
  getAncestorIds,
  getRelatedComponentIds,
  describeLifeDates,
  describeLifeYears,
  getGenerationDepth,
  getRelatives,
  yearsBetween,
  wouldCreateAncestryCycle,
  noDate,
  readDateDraft,
  toDateDraft,
  isMinor,
  findSimilarPeople,
  fileTitle,
  formatHeritageDate,
  toFamilyLinks,
  type HeritageDate,
  type FamilyUnion,
} from "@/lib/heritage-data";
import { toCallUrl, toWhatsAppUrl } from "@/lib/heritage-data";

describe("phone number links", () => {
  it.each([
    ["071 370 4395", "https://wa.me/27713704395"],
    ["(071) 370-4395", "https://wa.me/27713704395"],
    ["+27713704395", "https://wa.me/27713704395"],
    ["27713704395", "https://wa.me/27713704395"],
    ["+27 (0)71 370 4395", "https://wa.me/27713704395"],
    ["+267 71 234 567", "https://wa.me/26771234567"],
    ["", null],
    ["   ", null],
    ["071 370", null],
    ["0713 704 3951", null],
    ["call Gogo", null],
    ["071 370 4395 / 082 000 0000", null],
  ])("turns %j into a WhatsApp chat", (phone, url) => {
    expect(toWhatsAppUrl(phone)).toBe(url);
  });
  it("rings the same number in international form, and never a partial one", () => {
    expect(toCallUrl("071 370 4395")).toBe("tel:+27713704395");
    expect(toCallUrl("071 370")).toBeNull();
  });
});

const dateFieldParts = (value: string) => {
  const [year = null, month = null, day = null] = value ? value.split("-").map(Number) : [];
  return { year, month, day };
};
const dateOf = (value: string): HeritageDate => ({ ...dateFieldParts(value), precision: "exact" });
const life = (born: string, died: string) => {
  const birth = dateFieldParts(born);
  const death = dateFieldParts(died);
  return {
    birth_year: birth.year,
    birth_month: birth.month,
    birth_day: birth.day,
    birth_precision_code: born ? "exact" : "unknown",
    death_year: death.year,
    death_month: death.month,
    death_day: death.day,
    death_precision_code: died ? "exact" : "unknown",
  };
};

describe("family navigation", () => {
  it("opens a newly created family and its home together without old family filters", () => {
    expect(
      changeFamilySearch(
        { family: "old-family", section: "tree", album: "old-album", personSearch: "old-person" },
        "new-family",
        "overview",
      ),
    ).toEqual({ family: "new-family", section: "overview" });
  });

  it("keeps the current section when choosing another existing family", () => {
    expect(changeFamilySearch({ family: "old-family", section: "memories" }, "new-family")).toEqual(
      {
        family: "new-family",
        section: "memories",
      },
    );
  });
});

it("names an uncaptioned memory after its uploaded file", () => {
  expect(fileTitle("f/48b12b6c-77ed-4aea-aa7f-7e71e6c9641c-Gogo_1960.v2.jpg")).toBe("Gogo_1960.v2");
});

describe("connections and ancestry", () => {
  const parent = (person_id: string, related_person_id: string, id = `${person_id}-link`) => ({
    id,
    person_id,
    related_person_id,
    relationship_type: "parent",
  });
  const links = [parent("grandparent", "parent", "one"), parent("parent", "child", "two")];
  it("blocks a grandchild becoming the grandparent's parent, and anyone their own parent", () => {
    expect(wouldCreateAncestryCycle("child", "grandparent", links)).toBe(true);
    expect(wouldCreateAncestryCycle("child", "child", links)).toBe(true);
  });
  it("allows another parent and an unchanged edited connection", () => {
    expect(wouldCreateAncestryCycle("adoptive-parent", "child", links)).toBe(false);
    expect(wouldCreateAncestryCycle("grandparent", "parent", links, "one")).toBe(false);
  });
  it("reads saved parent links and unions as one set of connections", () => {
    const base = { family_id: "f", created_at: "", updated_at: "" };
    const saved = toFamilyLinks(
      [
        {
          ...base,
          id: "p",
          parent_person_id: "gogo",
          child_person_id: "me",
          union_id: null,
          parentage_type_code: "adoptive",
          certainty_code: "oral_tradition",
          source_notes: "Remembered",
        },
      ],
      [
        {
          ...base,
          id: "u",
          import_uid: null,
          union_type_code: null,
          status_code: "former",
          union_order: 1,
          start_year: null,
          end_year: null,
          location: "",
          certainty_code: "confirmed",
          notes: "",
          union_partners: [{ person_id: "wife-2" }, { person_id: "me" }, { person_id: "wife-1" }],
        },
      ],
    );
    expect(saved[0]).toMatchObject({ subtype: "adoptive", notes: "Remembered", status: "" });
    expect(new Set(saved.map((link) => link.key)).size).toBe(4);
    const people = ["me", "gogo", "wife-1", "wife-2"].map((id) => ({ id }));
    const relatives = getRelatives("me", people, saved);
    expect(relatives.parents).toEqual([{ id: "gogo" }]);
    expect(relatives.partners).toEqual([{ id: "wife-1" }, { id: "wife-2" }]);
  });
});

describe("normalised genealogy", () => {
  const parent = (
    parent_person_id: string,
    child_person_id: string,
    parentage_type_code = "biological",
  ) => ({
    id: `${parent_person_id}:${child_person_id}`,
    parent_person_id,
    child_person_id,
    parentage_type_code,
  });
  const people = ["mum", "dad", "other-dad", "me", "full", "half", "unknown", "adopted"].map(
    (id) => ({ id }),
  );
  const links = [
    parent("mum", "me"),
    parent("dad", "me"),
    parent("mum", "full"),
    parent("dad", "full"),
    parent("mum", "half"),
    parent("other-dad", "half"),
    parent("mum", "unknown"),
    parent("mum", "adopted", "adoptive"),
  ];
  it("reads one-way parent links and derives full and half siblings without inventing unknown parents", () => {
    const relatives = getRelatives("me", people, links);
    expect(relatives.parents.map((p) => p.id)).toEqual(["mum", "dad"]);
    expect(relatives.siblingKinds).toEqual({
      full: "full",
      half: "half",
      unknown: "shared_parent",
      adopted: "shared_parent",
    });
    expect(getRelatives("mum", people, links).children.map((p) => p.id)).toEqual([
      "me",
      "full",
      "half",
      "unknown",
      "adopted",
    ]);
    expect(getGenerationDepth(people, links)).toBe(1);
  });
  it("keeps multiple and former unions independent of their children", () => {
    const unions = [
      { union_partners: [{ person_id: "mum" }, { person_id: "dad" }] },
      { union_partners: [{ person_id: "mum" }, { person_id: "other-dad" }] },
    ];
    const relatives = getRelatives("mum", people, links, unions);
    expect(relatives.partners.map((p) => p.id)).toEqual(["dad", "other-dad"]);
    expect(getRelatives("me", people, links, unions).partners).toEqual([]);
    expect(getRelatives("other-dad", people, links, unions).children).toEqual([{ id: "half" }]);
  });
  it("supports all five parentage kinds at the same time without treating guardianship as biological evidence", () => {
    const kinds = ["biological", "adoptive", "step", "foster", "guardian"];
    const parents = kinds.map((id) => ({ id }));
    expect(
      getRelatives(
        "child",
        [...parents, { id: "child" }],
        kinds.map((id) => parent(id, "child", id)),
      ).parents,
    ).toEqual(parents);
  });
  it("checks cycles directly on the one-way links and allows an unchanged edit", () => {
    const ancestry = [parent("grandparent", "mum"), parent("mum", "me")];
    expect(wouldCreateAncestryCycle("me", "grandparent", ancestry)).toBe(true);
    expect(wouldCreateAncestryCycle("me", "me", ancestry)).toBe(true);
    expect(wouldCreateAncestryCycle("mum", "me", ancestry, "mum:me")).toBe(false);
    expect(getGenerationDepth([{ id: "grandparent" }, { id: "mum" }, { id: "me" }], ancestry)).toBe(
      2,
    );
  });
  it("counts partners as one generation, even when only one of them has recorded parents", () => {
    const family = ["gogo", "son", "wife", "child"].map((id) => ({ id }));
    // The child's father is not recorded, so only the wife leads down to the child.
    const ancestry = [parent("gogo", "son"), parent("wife", "child")];
    const married = [{ union_partners: [{ person_id: "son" }, { person_id: "wife" }] }];
    expect(getGenerationDepth(family, ancestry)).toBe(1);
    expect(getGenerationDepth(family, ancestry, married)).toBe(2);
  });
  it("counts by ancestry alone when a partnership runs across generations", () => {
    const family = ["gogo", "mum", "me"].map((id) => ({ id }));
    const ancestry = [parent("gogo", "mum"), parent("mum", "me")];
    const contradictory = [{ union_partners: [{ person_id: "gogo" }, { person_id: "me" }] }];
    expect(getGenerationDepth(family, ancestry, contradictory)).toBe(2);
  });
  it("does not count a shared adoptive, step, foster or guardian parent as a half-sibling link", () => {
    for (const kind of ["adoptive", "step", "foster", "guardian"]) {
      const family = [
        parent("mum", "me"),
        parent("dad", "me"),
        parent("other-mum", "other"),
        parent("other-dad", "other"),
        parent("dad", "other", kind),
      ];
      const both = [{ id: "me" }, { id: "other" }];
      expect(getRelatives("me", both, family).siblingKinds).toEqual({ other: "shared_parent" });
    }
  });
  it("preserves union membership and dates in the display links", () => {
    const union = {
      id: "union",
      import_uid: null,
      family_id: "family",
      union_type_code: "unmarried_partner",
      status_code: "former",
      union_order: 1,
      start_year: 1980,
      end_year: 1990,
      location: "",
      certainty_code: "confirmed",
      notes: "",
      created_at: "",
      updated_at: "",
      union_partners: [{ person_id: "mum" }, { person_id: "dad" }],
    } satisfies FamilyUnion;
    expect(toFamilyLinks([], [union])[0]).toMatchObject({
      id: "union",
      startYear: 1980,
      endYear: 1990,
      status: "former",
      subtype: "unmarried_partner",
    });
  });
});

describe("family heritage chronology", () => {
  it("builds birth, remembrance, and dated family memories in newest-first order", () => {
    const people = [
      {
        id: "person-1",
        full_name: "Dineo Mokoena",
        ...life("1942-06-02", "2018-03-11"),
        birth_sort_date: "1942-06-02",
        death_sort_date: "2018-03-11",
        birth_place: "Ga-Matlala, Polokwane, Limpopo",
      },
    ];
    const events = [
      {
        id: "event-1",
        title: "The family settled in Pretoria",
        description: "A new home.",
        sort_date: "1982-01-01",
        event_year: 1982,
        event_month: null,
        event_day: null,
        date_precision_code: "circa",
        event_type: "relocation",
        location: "Pretoria",
        person_ids: ["person-1"],
      },
      {
        id: "event-undated",
        title: "A story without a year",
        description: "Not dated.",
        sort_date: null,
        event_year: null,
        event_month: null,
        event_day: null,
        date_precision_code: "unknown",
        event_type: "milestone",
        location: "",
        person_ids: [],
      },
    ];

    expect(buildTimeline({ people, events }).map((item) => [item.date, item.title])).toEqual([
      ["11 Mar 2018", "Remembering Dineo Mokoena"],
      ["c. 1982", "The family settled in Pretoria"],
      ["2 Jun 1942", "Dineo Mokoena was born"],
      ["", "A story without a year"],
    ]);
    expect(
      buildTimeline({ people, events })
        .find((item) => item.key === "event-1")
        ?.people.map((person) => person.full_name),
    ).toEqual(["Dineo Mokoena"]);
  });

  it("counts three generations from two parent-child links", () => {
    const people = [{ id: "grandparent" }, { id: "parent" }, { id: "child" }];
    const relationships = [
      { person_id: "grandparent", related_person_id: "parent", relationship_type: "parent" },
      { person_id: "parent", related_person_id: "child", relationship_type: "parent" },
    ];

    expect(getGenerationDepth(people, relationships)).toBe(2);
  });
});

describe("family tree people", () => {
  const people = [
    { id: "grandfather" },
    { id: "grandmother" },
    { id: "father" },
    { id: "mother" },
    { id: "aunt" },
    { id: "me" },
    { id: "sister" },
  ];
  const relationships = [
    { person_id: "grandfather", related_person_id: "grandmother", relationship_type: "spouse" },
    { person_id: "grandfather", related_person_id: "father", relationship_type: "parent" },
    { person_id: "grandfather", related_person_id: "aunt", relationship_type: "parent" },
    { person_id: "father", related_person_id: "mother", relationship_type: "spouse" },
    { person_id: "father", related_person_id: "me", relationship_type: "parent" },
    { person_id: "mother", related_person_id: "me", relationship_type: "parent" },
    { person_id: "mother", related_person_id: "sister", relationship_type: "parent" },
  ];

  it("lists parents, partner, children, and siblings who share a parent", () => {
    const ids = (list: { id: string }[]) => list.map((person) => person.id);
    const father = getRelatives("father", people, relationships);
    expect(ids(father.parents)).toEqual(["grandfather"]);
    expect(ids(father.partners)).toEqual(["mother"]);
    expect(ids(father.children)).toEqual(["me"]);
    expect(ids(father.siblings)).toEqual(["aunt"]);
    expect(ids(getRelatives("mother", people, relationships).partners)).toEqual(["father"]);
    expect(ids(getRelatives("me", people, relationships).siblings)).toEqual(["sister"]);
    expect(ids(getRelatives("grandfather", people, relationships).children)).toEqual([
      "father",
      "aunt",
    ]);
  });

  it("puts children one row below their parents and partners side by side", () => {
    const { levels, positions } = arrangeFamilyTree(
      people,
      relationships
        .filter((link) => link.relationship_type === "parent")
        .map((link) => ({
          parent_person_id: link.person_id,
          child_person_id: link.related_person_id,
        })),
      relationships
        .filter((link) => link.relationship_type === "spouse")
        .map((link) => ({
          id: link.person_id,
          union_partners: [{ person_id: link.person_id }, { person_id: link.related_person_id }],
        })),
    );
    expect(levels.get("grandfather")).toBe(0);
    expect(levels.get("grandmother")).toBe(0);
    expect(levels.get("father")).toBe(1);
    expect(levels.get("mother")).toBe(1);
    expect(levels.get("aunt")).toBe(1);
    expect(levels.get("me")).toBe(2);
    expect(levels.get("sister")).toBe(2);
    const x = (id: string) => positions.get(id)?.x ?? Number.NaN;
    expect(Math.abs(x("father") - x("mother"))).toBe(TREE_COLUMN_WIDTH);
    expect(Math.abs(x("grandfather") - x("grandmother"))).toBe(TREE_COLUMN_WIDTH);
    const spots = people.map((person) => {
      const spot = positions.get(person.id);
      return `${spot?.x}:${spot?.y}`;
    });
    expect(new Set(spots).size).toBe(people.length);
  });

  it("still places everyone when connections loop back on themselves", () => {
    const { positions } = arrangeFamilyTree(
      [{ id: "a" }, { id: "b" }],
      [
        { parent_person_id: "a", child_person_id: "b" },
        { parent_person_id: "b", child_person_id: "a" },
      ],
      [],
    );
    expect(positions.size).toBe(2);
  });

  it("writes life dates in full and works out ages from the saved dates", () => {
    expect(describeLifeDates(life("1940-07-30", "2015-03-02"))).toBe("30 Jul 1940 — 2 Mar 2015");
    expect(describeLifeDates(life("1977-09-19", ""))).toBe("Born 19 Sep 1977");
    expect(describeLifeDates(life("", "2015-03-02"))).toBe("Died 2 Mar 2015");
    expect(describeLifeDates(life("", ""))).toBe("");
    expect(yearsBetween(dateOf("1940-07-30"), dateOf("2015-03-02"))).toBe(74);
    expect(yearsBetween(dateOf("1940-07-30"), dateOf("2015-07-30"))).toBe(75);
    expect(yearsBetween(dateOf("2015-03-02"), dateOf("1940-07-30"))).toBeNull();
  });

  it.each([
    ["1940-07-30", "2015-03-02", "1940 – 2015"],
    ["1952-09-19", "", "b. 1952"],
    ["", "2007-03-02", "d. 2007"],
    ["", "", ""],
  ])("condenses canvas dates %s / %s without inventing missing years", (born, died, expected) => {
    expect(describeLifeYears(life(born, died))).toBe(expected);
  });

  it("keeps circa, decade and unknown precision in the compact canvas years", () => {
    const person = life("1942", "2015");
    expect(describeLifeYears({ ...person, birth_precision_code: "circa" })).toBe("c. 1942 – 2015");
    expect(describeLifeYears({ ...person, birth_precision_code: "decade" })).toBe("1940s – 2015");
    expect(describeLifeYears({ ...person, birth_precision_code: "unknown" })).toBe("d. 2015");
    expect(describeLifeYears({ ...person, death_precision_code: "circa" })).toBe("1942 – c. 2015");
  });

  it("shows a partly known date only as exactly as it is known", () => {
    const partly = (precision: string, month: number | null = null) => ({
      year: 1974,
      month,
      day: null,
      precision,
    });
    expect(formatHeritageDate(partly("month", 9))).toBe("Sep 1974");
    expect(formatHeritageDate(partly("year"))).toBe("1974");
    expect(formatHeritageDate(partly("decade"))).toBe("1970s");
    expect(formatHeritageDate(partly("circa"))).toBe("c. 1974");
    expect(toDateDraft(partly("year")).choice).toBe("year");
    expect(yearsBetween(partly("year"), dateOf("2015-03-02"))).toBeNull();
  });

  it("opens and closes a person's profile without losing the chosen family", () => {
    expect(changePersonSearch({ family: "f", section: "tree" }, "p")).toEqual({
      family: "f",
      section: "tree",
      person: "p",
      focus: "p",
    });
    expect(
      changePersonSearch({ family: "f", section: "tree", person: "p" }, "", "timeline"),
    ).toEqual({ family: "f", section: "timeline" });
    expect(changeFamilySearch({ family: "f", person: "p" }, "g")).toEqual({ family: "g" });
  });
});

describe("approximate dates", () => {
  const known = { year: 1977, month: 9, day: 19 };
  it.each([
    ["exact", "19 Sep 1977"],
    ["month", "Sep 1977"],
    ["year", "1977"],
    ["decade", "1970s"],
    ["circa", "c. 1977"],
    ["unknown", ""],
  ])("formats %s without inventing precision", (precision, formatted) => {
    expect(formatHeritageDate({ ...known, precision })).toBe(formatted);
  });
  it.each([
    { ...known, precision: "exact" },
    { ...known, day: null, precision: "month" },
    { year: 1977, month: null, day: null, precision: "year" },
    { year: 1970, month: null, day: null, precision: "decade" },
    { year: 1977, month: null, day: null, precision: "circa" },
    { year: null, month: null, day: null, precision: "unknown" },
  ])("keeps a saved $precision date when it is opened and saved again", (date) => {
    expect(readDateDraft(toDateDraft(date))).toEqual({ date });
  });
  it("counts no age from a partly known date", () => {
    expect(yearsBetween({ ...known, precision: "month" }, dateOf("2026-12-25"))).toBeNull();
    expect(
      yearsBetween({ ...known, year: null, precision: "exact" }, dateOf("2026-12-25")),
    ).toBeNull();
  });
  it("refuses an impossible exact date but allows a month without a day", () => {
    expect(
      readDateDraft({ ...noDate, choice: "exact", year: "1942", month: "2", day: "29" }).problem,
    ).toContain("days 1 to 28");
    expect(readDateDraft({ ...noDate, choice: "exact", year: "1942", month: "2" }).date).toEqual({
      year: 1942,
      month: 2,
      day: null,
      precision: "month",
    });
  });
  it("normalises a decade without claiming its first day is the birthday", () => {
    expect(readDateDraft({ ...noDate, choice: "decade", year: "1934" }).date).toEqual({
      year: 1930,
      month: null,
      day: null,
      precision: "decade",
    });
  });
  it("puts undated events last and sorts all other precisions by their saved sort date", () => {
    const base = { description: "", event_type: "milestone", location: "", person_ids: [] };
    const events = [
      {
        id: "unknown",
        event_year: null,
        event_month: null,
        event_day: null,
        date_precision_code: "unknown",
        sort_date: null,
      },
      {
        id: "decade",
        event_year: 1930,
        event_month: null,
        event_day: null,
        date_precision_code: "decade",
        sort_date: "1930-01-01",
      },
      {
        id: "circa",
        event_year: 1942,
        event_month: null,
        event_day: null,
        date_precision_code: "circa",
        sort_date: "1942-01-01",
      },
      {
        id: "year",
        event_year: 1977,
        event_month: null,
        event_day: null,
        date_precision_code: "year",
        sort_date: "1977-01-01",
      },
      {
        id: "month",
        event_year: 1977,
        event_month: 9,
        event_day: null,
        date_precision_code: "month",
        sort_date: "1977-09-01",
      },
      {
        id: "exact",
        event_year: 1977,
        event_month: 9,
        event_day: 19,
        date_precision_code: "exact",
        sort_date: "1977-09-19",
      },
    ].map((event) => ({ ...base, ...event, title: event.id }));
    expect(buildTimeline({ people: [], events }).map((item) => item.date)).toEqual([
      "19 Sep 1977",
      "Sep 1977",
      "1977",
      "c. 1942",
      "1930s",
      "",
    ]);
  });
});

describe("minor status from dates and country", () => {
  const now = new Date(2026, 11, 25);
  it("uses the country's age of majority", () => {
    const birthday = dateOf("2007-09-19");
    expect(isMinor(birthday, 18, now)).toBe(false);
    expect(isMinor(birthday, 21, now)).toBe(true);
  });
  it("waits until the birthday and treats an unknown birthday cautiously", () => {
    expect(isMinor(dateOf("2008-12-25"), 18, now)).toBe(false);
    expect(isMinor(dateOf("2008-12-26"), 18, now)).toBe(true);
    expect(isMinor({ year: null, month: null, day: null, precision: "unknown" }, 18, now)).toBe(
      true,
    );
  });
  it("uses the latest possible birthday for a year, decade, month or circa year", () => {
    expect(isMinor({ year: 2008, month: null, day: null, precision: "year" }, 18, now)).toBe(true);
    expect(isMinor({ year: 2000, month: null, day: null, precision: "decade" }, 18, now)).toBe(
      true,
    );
    expect(isMinor({ year: 2003, month: null, day: null, precision: "circa" }, 18, now)).toBe(true);
    expect(isMinor({ year: 2008, month: 12, day: null, precision: "month" }, 18, now)).toBe(true);
    expect(isMinor({ year: 1942, month: null, day: null, precision: "circa" }, 18, now)).toBe(
      false,
    );
  });
});

describe("non-blocking similar people warning", () => {
  const me = { full_name: "John Mapodi Thobejane", surname: "Thobejane" };
  it("finds the same name case-insensitively, even with extra spaces or punctuation", () => {
    expect(
      findSimilarPeople({ full_name: "  JOHN  MAPODI THOBEJANE ", surname: "" }, [me]),
    ).toEqual([me]);
    expect(findSimilarPeople({ full_name: "John Mapodi-Thobejane", surname: "" }, [me])).toEqual([
      me,
    ]);
  });
  it("finds a slightly different name and a shorter name, without merging anyone", () => {
    expect(
      findSimilarPeople({ full_name: "Jon Mapodi Thobejane", surname: "Thobejane" }, [me]),
    ).toEqual([me]);
    expect(findSimilarPeople({ full_name: "John Thobejane", surname: "Thobejane" }, [me])).toEqual([
      me,
    ]);
  });
  it("does not warn merely because two relatives have the same surname", () => {
    expect(findSimilarPeople({ full_name: "Dineo Thobejane", surname: "Thobejane" }, [me])).toEqual(
      [],
    );
    expect(findSimilarPeople({ full_name: "", surname: "Thobejane" }, [me])).toEqual([]);
  });
});

// Additional edge cases use only one-way parent links and first-class partnerships.
describe("genealogy edge cases across marriages and generations", () => {
  const link = (
    parent_person_id: string,
    child_person_id: string,
    parentage_type_code = "biological",
  ) => ({
    id: `${parent_person_id}>${child_person_id}`,
    parent_person_id,
    child_person_id,
    parentage_type_code,
  });
  it("keeps three marriages, full siblings and half siblings independent in both directions", () => {
    const people = ["father", "first", "second", "third", "a", "b", "c", "d"].map((id) => ({ id }));
    const unions = ["first", "second", "third"].map((spouse) => ({
      union_partners: [{ person_id: "father" }, { person_id: spouse }],
    }));
    const links = [
      link("father", "a"),
      link("first", "a"),
      link("father", "b"),
      link("first", "b"),
      link("father", "c"),
      link("second", "c"),
      link("father", "d"),
      link("third", "d"),
    ];
    expect(getRelatives("father", people, links, unions).partners.map(({ id }) => id)).toEqual([
      "first",
      "second",
      "third",
    ]);
    expect(getRelatives("a", people, links, unions).siblingKinds).toEqual({
      b: "full",
      c: "half",
      d: "half",
    });
    expect(getRelatives("c", people, links, unions).siblingKinds).toEqual({
      a: "half",
      b: "half",
      d: "half",
    });
    expect(getRelatives("first", people, links, unions).children.map(({ id }) => id)).toEqual([
      "a",
      "b",
    ]);
    expect(getRelatives("a", people, links, unions).partners).toEqual([]);
  });
  it.each(["adoptive", "step", "foster"])(
    "preserves %s family links without inventing biological half-siblings",
    (kind) => {
      const people = ["carer", "biological", "child", "other"].map((id) => ({ id }));
      const links = [
        link("carer", "child", kind),
        link("biological", "child"),
        link("carer", "other", kind),
      ];
      expect(getRelatives("child", people, links).parents.map(({ id }) => id)).toEqual([
        "carer",
        "biological",
      ]);
      expect(getRelatives("carer", people, links).children.map(({ id }) => id)).toEqual([
        "child",
        "other",
      ]);
      expect(getRelatives("child", people, links).siblingKinds).toEqual({ other: "shared_parent" });
      expect(getRelatives("other", people, links).siblingKinds).toEqual({ child: "shared_parent" });
    },
  );
  it("deduplicates repeated links and marriages, and ignores self-links", () => {
    const people = ["parent", "child", "partner"].map((id) => ({ id }));
    const links = [link("parent", "child"), link("parent", "child"), link("child", "child")];
    const unions = [
      {
        union_partners: [
          { person_id: "parent" },
          { person_id: "partner" },
          { person_id: "parent" },
        ],
      },
    ];
    const relatives = getRelatives("parent", people, links, [...unions, ...unions]);
    expect(relatives.children).toEqual([{ id: "child" }]);
    expect(relatives.partners).toEqual([{ id: "partner" }]);
    expect(getRelatives("child", people, links).parents).toEqual([{ id: "parent" }]);
    expect(getRelatives("child", people, links).siblings).toEqual([]);
  });
  it("rejects cycles over five generations while allowing an unrelated branch and unchanged edits", () => {
    const people = Array.from({ length: 5 }, (_, index) => ({ id: `g${index}` }));
    const ancestry = people.slice(1).map((person, index) => link(`g${index}`, person.id));
    expect(getGenerationDepth(people, ancestry)).toBe(4);
    expect(wouldCreateAncestryCycle("g4", "g0", ancestry)).toBe(true);
    expect(wouldCreateAncestryCycle("g4", "g2", ancestry)).toBe(true);
    expect(wouldCreateAncestryCycle("unrelated", "g0", ancestry)).toBe(false);
    expect(wouldCreateAncestryCycle("g2", "g3", ancestry, "g2>g3")).toBe(false);
    const broken = [...ancestry, link("g4", "g1")];
    expect(wouldCreateAncestryCycle("unrelated", "g1", broken)).toBe(false);
    const tree = arrangeFamilyTree(people, broken, []);
    expect(tree.positions.size).toBe(5);
    expect(
      [...tree.positions.values()].every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)),
    ).toBe(true);
    expect(new Set([...tree.positions.values()].map(({ x, y }) => `${x}:${y}`)).size).toBe(5);
  });
});

describe("approximate chronology and duplicate matching edge cases", () => {
  it.each([
    ["year", 1934, "1934"],
    ["decade", 1930, "1930s"],
    ["circa", 1942, "c. 1942"],
    ["unknown", null, ""],
  ] as const)(
    "preserves %s dates without inventing a birthday or age",
    (precision, year, label) => {
      const date = { year, month: null, day: null, precision };
      expect(formatHeritageDate(date)).toBe(label);
      expect(readDateDraft(toDateDraft(date))).toEqual({ date });
      expect(yearsBetween(date, dateOf("2026-12-26"))).toBeNull();
    },
  );
  it("returns every similar record without merging or mutating people", () => {
    const people = [
      { id: "one", full_name: "Naledi Mokoena", surname: "Mokoena" },
      { id: "two", full_name: "NALEDI MOKOENA", surname: "Mokoena" },
      { id: "other", full_name: "Sipho Mokoena", surname: "Mokoena" },
    ];
    const before = JSON.stringify(people);
    const matches = findSimilarPeople(
      { full_name: "  Naledi-Mokoena ", surname: "Mokoena" },
      people,
    );
    expect(matches.map(({ id }) => id)).toEqual(["one", "two"]);
    expect(matches[0]).toBe(people[0]);
    expect(matches[1]).toBe(people[1]);
    expect(JSON.stringify(people)).toBe(before);
    expect(findSimilarPeople({ full_name: "...", surname: "Mokoena" }, people)).toEqual([]);
    expect(findSimilarPeople({ full_name: "Naledi Mokoena", surname: "Mokoena" }, [])).toEqual([]);
  });
});

describe("genealogy role-permission boundaries", () => {
  it.each([
    ["owner", true, true],
    ["editor", true, false],
    ["viewer", false, false],
  ] as const)(
    "keeps %s genealogy reads separate from edits and Owner-only deletion",
    (role, canEdit, ownerOnly) => {
      expect(permissionsFor(role)).toEqual({
        canRead: true,
        canEdit,
        canManageCollaborators: ownerOnly,
        canDelete: ownerOnly,
      });
    },
  );
  it.each(["Owner", "OWNER", "editor ", "admin", "", null, undefined])(
    "does not grant write or Owner privileges to malformed role %j",
    (role) => {
      const permissions = permissionsFor(role as unknown as FamilyRole);
      expect(permissions.canEdit).toBe(false);
      expect(permissions.canDelete).toBe(false);
      expect(permissions.canManageCollaborators).toBe(false);
    },
  );
});

describe("duplicate decisions and namesakes", () => {
  const people = ["a", "b"].map((id) => ({
    id,
    family_id: "f",
    full_name: "Thabo Dube",
    surname: "Dube",
    maiden_surname: "",
    birth_year: null,
  })) as Person[];
  it("keeps undismissed unconnected namesakes as suggestions", () => {
    expect(findDuplicatePersonPairs(people)).toHaveLength(1);
  });
  it("excludes dismissed pairs in either order", () => {
    for (const ordered of [people, [...people].reverse()])
      expect(
        findDuplicatePersonPairs(ordered, {
          dismissedPairs: [{ person_a_id: "b", person_b_id: "a" }],
        }),
      ).toEqual([]);
  });
  it.each(["parent", "child", "spouse"] as const)(
    "excludes directly connected %s namesakes",
    (relationship_type) => {
      expect(
        findDuplicatePersonPairs(people, {
          relationships: [{ person_id: "b", related_person_id: "a", relationship_type }],
        }),
      ).toEqual([]);
    },
  );
  it("still excludes birth years more than two years apart", () => {
    expect(
      findDuplicatePersonPairs(
        people.map((person, i) => ({ ...person, birth_year: 1970 + i * 3 })),
      ),
    ).toEqual([]);
  });
});

describe("separate person names", () => {
  it("shows first and middle names with the birth surname", () => {
    expect(getPersonDisplayName({ full_name: " Piet Motsake ", surname: " Thobejane " })).toBe(
      "Piet Motsake Thobejane",
    );
  });
  it("keeps unnamed-parent placeholders without a surname untouched", () => {
    expect(getPersonDisplayName({ full_name: "Mother of Josiah", surname: "" })).toBe(
      "Mother of Josiah",
    );
    expect(getPersonGivenNames({ full_name: "Mother of Josiah", surname: "" })).toBe(
      "Mother of Josiah",
    );
  });
  it("never duplicates a legacy surname and strips only a trailing whole surname", () => {
    expect(
      getPersonDisplayName({ full_name: "Piet Motsake THOBEJANE", surname: "Thobejane" }),
    ).toBe("Piet Motsake THOBEJANE");
    expect(getPersonGivenNames({ full_name: "Piet Motsake Thobejane", surname: "Thobejane" })).toBe(
      "Piet Motsake",
    );
    expect(getPersonGivenNames({ full_name: "Jane MacDube", surname: "Dube" })).toBe(
      "Jane MacDube",
    );
    expect(getPersonDisplayName({ full_name: "Jane MacDube", surname: "Dube" })).toBe(
      "Jane MacDube Dube",
    );
  });
  it.each([
    "Meja Jane Thobejane",
    "Meja Jane THOBEJANE ",
    "Meja Jane Mabulana",
    "Meja Jane Mabulana Thobejane",
    "Meja Jane Thobejane Mabulana",
  ])("separates birth and married surnames written after the given names: %s", (full_name) => {
    const jane = { full_name, surname: "Mabulana", married_surname: "Thobejane" };
    expect(getPersonGivenNames(jane)).toBe("Meja Jane");
    expect(getPersonDisplayName(jane)).toBe("Meja Jane Mabulana");
  });
  it("never leaves a name empty when it is only a surname", () => {
    const only = { full_name: "Thobejane", surname: "Mabulana", married_surname: "Thobejane" };
    expect(getPersonGivenNames(only)).toBe("Thobejane");
    expect(getPersonDisplayName({ full_name: "Thobejane", surname: "Thobejane" })).toBe(
      "Thobejane",
    );
  });
  it("finds given names with either birth or married surname", () => {
    const jane = {
      full_name: "Jane Meja",
      surname: "Mabulana",
      married_surname: "Thobejane",
      clan_name: "Kwena",
    };
    expect(getPersonSearchText(jane)).toBe("jane meja mabulana thobejane kwena");
    expect(findByName([jane], "Jane Thobejane")).toEqual([jane]);
    expect(findByName([jane], "Jane Mabulana")).toEqual([jane]);
    expect(findByName([jane], "Jane Dube")).toEqual([]);
  });
});

describe("how two people are related", () => {
  // Each letter-coded person: "m" male, "f" female, "" when nobody has said.
  const genders: Record<string, string> = {
    me: "male",
    dad: "male",
    mum: "female",
    sister: "female",
    halfBrother: "male",
    dadsOtherWife: "female",
    grandpa: "male",
    grandma: "female",
    mumsMum: "female",
    greatGran: "",
    greatGreat: "female",
    uncle: "male",
    unclesWife: "female",
    aunt: "female",
    auntsEx: "male",
    cousin: "unspecified",
    cousinsChild: "female",
    cousinsHusband: "male",
    greatUncle: "male",
    dadsCousin: "female",
    dadsCousinsHusband: "male",
    secondCousin: "male",
    wife: "female",
    wifesDad: "male",
    wifesMum: "",
    wifesBrother: "male",
    wifesNiece: "female",
    sistersHusband: "male",
    sistersHusbandsDad: "male",
    sistersHusbandsDadsBrother: "male",
    niece: "female",
    son: "male",
    sonsWife: "female",
    grandchild: "",
    greatGrandchild: "female",
    stranger: "male",
    strangersSon: "male",
  };
  const people = Object.entries(genders).map(([id, gender]) => ({ id, gender }));
  const parents = (child: string, ...ids: string[]) =>
    ids.map((parent) => ({
      parent_person_id: parent,
      child_person_id: child,
      parentage_type_code: "biological",
    }));
  const spouse = (first: string, second: string, status = "current", subtype = "") => ({
    person_id: first,
    related_person_id: second,
    relationship_type: "spouse",
    status,
    subtype,
  });
  const links = [
    ...parents("me", "dad", "mum"),
    ...parents("sister", "dad", "mum"),
    ...parents("halfBrother", "dad", "dadsOtherWife"),
    ...parents("dad", "grandpa", "grandma"),
    ...parents("uncle", "grandpa", "grandma"),
    ...parents("aunt", "grandpa", "grandma"),
    ...parents("mum", "mumsMum"),
    ...parents("grandpa", "greatGran"),
    ...parents("greatUncle", "greatGran"),
    ...parents("greatGran", "greatGreat"),
    ...parents("dadsCousin", "greatUncle"),
    ...parents("secondCousin", "dadsCousin"),
    ...parents("cousin", "uncle", "unclesWife"),
    ...parents("cousinsChild", "cousin"),
    ...parents("wife", "wifesDad", "wifesMum"),
    ...parents("wifesBrother", "wifesDad", "wifesMum"),
    ...parents("wifesNiece", "wifesBrother"),
    ...parents("niece", "sister", "sistersHusband"),
    ...parents("sistersHusband", "sistersHusbandsDad"),
    ...parents("son", "me", "wife"),
    ...parents("grandchild", "son", "sonsWife"),
    ...parents("greatGrandchild", "grandchild"),
    ...parents("strangersSon", "stranger"),
    spouse("dad", "mum", "former"),
    spouse("dad", "dadsOtherWife"),
    spouse("grandpa", "grandma"),
    spouse("uncle", "unclesWife"),
    spouse("aunt", "auntsEx", "former"),
    spouse("cousin", "cousinsHusband"),
    spouse("dadsCousin", "dadsCousinsHusband"),
    spouse("me", "wife"),
    spouse("sister", "sistersHusband"),
    spouse("son", "sonsWife"),
  ];
  const label = (to: string, from = "me", relationships: typeof links = links) =>
    describeKinship(from, to, people, relationships)?.label ?? null;

  it.each([
    ["me", "You"],
    ["dad", "Your father"],
    ["mum", "Your mother"],
    ["son", "Your son"],
    ["wife", "Your wife"],
    ["sister", "Your sister"],
    ["halfBrother", "Your half-brother"],
    ["dadsOtherWife", "Your father’s wife"],
    ["grandpa", "Your paternal grandfather"],
    ["grandma", "Your paternal grandmother"],
    ["mumsMum", "Your maternal grandmother"],
    ["greatGran", "Your great-grandparent"],
    ["greatGreat", "Your great-great-grandmother"],
    ["grandchild", "Your grandchild"],
    ["greatGrandchild", "Your great-granddaughter"],
    ["uncle", "Your uncle"],
    ["unclesWife", "Your aunt"],
    ["auntsEx", "Your aunt’s former husband"],
    ["greatUncle", "Your great-uncle"],
    ["niece", "Your niece"],
    ["cousin", "Your first cousin"],
    ["cousinsChild", "Your first cousin once removed"],
    ["dadsCousin", "Your first cousin once removed"],
    ["cousinsHusband", "Your first cousin’s husband"],
    ["dadsCousinsHusband", "Husband of your first cousin once removed"],
    ["secondCousin", "Your second cousin"],
    ["wifesDad", "Your father-in-law"],
    ["wifesMum", "Your parent-in-law"],
    ["wifesBrother", "Your brother-in-law"],
    ["wifesNiece", "Your niece"],
    ["sistersHusband", "Your brother-in-law"],
    ["sonsWife", "Your daughter-in-law"],
    ["sistersHusbandsDad", "Relative (3 steps away)"],
    ["stranger", null],
  ])("calls %s %s", (to, expected) => {
    expect(label(to)).toBe(expected);
  });

  it("reads the same connection the right way round from the other person", () => {
    expect(label("me", "grandma")).toBe("Your grandson");
    expect(label("me", "unclesWife")).toBe("Your nephew");
    expect(label("me", "cousin")).toBe("Your first cousin");
    expect(label("me", "wifesDad")).toBe("Your son-in-law");
  });

  it("names everyone on the way, by blood before marriage when both are as short", () => {
    const path = findRelationshipPath("me", "secondCousin", people, links);
    expect(path?.map((step) => step.personId)).toEqual([
      "dad",
      "grandpa",
      "greatUncle",
      "dadsCousin",
      "secondCousin",
    ]);
    // An aunt who is also a parent's partner is still an aunt.
    const both = [...links, spouse("mum", "aunt")];
    expect(label("aunt", "me", both)).toBe("Your aunt");
    expect(findRelationshipPath("me", "aunt", people, both)?.[0]?.personId).toBe("dad");
  });

  it("calls siblings half only when both people's parents show it", () => {
    const one = parents("sister", "dad");
    expect(label("sister", "me", [...parents("me", "dad", "mum"), ...one])).toBe("Your sister");
    expect(label("sister", "me", [...parents("me", "dad"), ...one])).toBe("Your sister");
  });

  it("never claims blood through a step, foster or guardian link", () => {
    const raised = (code: string) => [
      { ...parents("me", "dad")[0]!, parentage_type_code: code },
      ...parents("dad", "grandma"),
    ];
    expect(label("dad", "me", raised("step"))).toBe("Your stepfather");
    expect(label("grandma", "me", raised("step"))).toBe("Your paternal grandmother (step family)");
    expect(label("dad", "me", raised("foster"))).toBe("Your foster father");
    expect(label("dad", "me", raised("guardian"))).toBe("Your guardian");
    expect(label("dad", "me", raised("adoptive"))).toBe("Your father");
    expect(getAncestorIds("me", raised("step"))).toEqual(new Set());
    expect(getAncestorIds("me", raised("adoptive"))).toEqual(new Set(["dad", "grandma"]));
  });

  it("says former and unmarried partners apart from husbands and wives", () => {
    expect(label("wife", "me", [spouse("me", "wife", "former")])).toBe("Your former wife");
    expect(label("wife", "me", [spouse("me", "wife", "widowed")])).toBe("Your wife");
    expect(label("wife", "me", [spouse("me", "wife", "current", "unmarried_partner")])).toBe(
      "Your partner",
    );
    // A couple who married again.
    expect(label("wife", "me", [spouse("me", "wife"), spouse("me", "wife", "former")])).toBe(
      "Your wife",
    );
  });

  it("leaves out the side of a grandparent both parents descend from", () => {
    const shared = [...links, ...parents("mum", "grandma")];
    expect(label("grandma", "me", shared)).toBe("Your grandmother");
  });

  it("ends on circular and self-linked records", () => {
    const circle = [
      ...parents("me", "dad", "me"),
      ...parents("dad", "grandpa"),
      ...parents("grandpa", "me"),
    ];
    expect(label("grandpa", "me", circle)).toBe("Your son");
    expect(label("stranger", "me", circle)).toBeNull();
    expect(getAncestorIds("me", circle)).toEqual(new Set(["dad", "grandpa"]));
    expect(getRelatedComponentIds("me", circle)).toEqual(new Set(["me", "dad", "grandpa"]));
  });

  it("stops looking after twelve steps", () => {
    const line = Array.from({ length: 15 }, (_, i) => ({ id: `p${i}`, gender: "male" }));
    const chain = line.slice(1).flatMap((person, i) => parents(`p${i}`, person.id));
    expect(describeKinship("p0", "p12", line, chain)?.label).toBe("Your 10× great-grandfather");
    expect(describeKinship("p0", "p13", line, chain)).toBeNull();
    expect(getAncestorIds("p0", chain).size).toBe(14);
  });

  it("finds a line of ancestors and everyone connected", () => {
    expect(Object.fromEntries(ancestorGenerations("me", links))).toEqual({
      dad: 1,
      mum: 1,
      grandpa: 2,
      grandma: 2,
      mumsMum: 2,
      greatGran: 3,
      greatGreat: 4,
    });
    const related = getRelatedComponentIds("me", links);
    expect(people.filter((person) => !related.has(person.id)).map((person) => person.id)).toEqual([
      "sistersHusbandsDadsBrother",
      "stranger",
      "strangersSon",
    ]);
  });

  it("leaves a partner out together with the partnership", () => {
    const union = (id: string, ...ids: string[]) => ({
      id,
      union_partners: ids.map((person_id) => ({ person_id })),
    });
    const shown = familyOf(new Set(["me", "dad", "mum"]), {
      people,
      parentLinks: [...parents("me", "dad", "mum"), ...parents("halfBrother", "dad")],
      unions: [union("one", "dad", "mum"), union("two", "dad", "dadsOtherWife")],
    });
    expect(shown.people.map((person) => person.id)).toEqual(["me", "dad", "mum"]);
    expect(shown.parentLinks).toHaveLength(2);
    expect(shown.unions.map((item) => item.id)).toEqual(["one"]);
  });

  it("says nothing before someone is linked, and is honest about people it cannot connect", () => {
    const known = people as unknown as Person[];
    const saved = links as unknown as Parameters<typeof findKinship>[3];
    expect(findKinship(null, "dad", known, saved)).toBeUndefined();
    expect(findKinship("me", "me", known, saved)).toBeUndefined();
    expect(findKinship("me", "stranger", known, saved)?.label).toBe(
      "Not connected to you on the tree yet",
    );
  });

  it("keeps the chosen filter while moving around one family, and drops it for another", () => {
    const start = changeTreeSearch({ family: "f" }, { filter: "ancestors" });
    expect(start).toEqual({ family: "f", treeFilter: "ancestors" });
    expect(changeTreeSearch(start, { focus: "p" })).toEqual({ ...start, focus: "p" });
    expect(changeTreeSearch(start, { filter: "everyone" })).toEqual({ family: "f" });
    expect(changeFamilySearch(start, "g")).toEqual({ family: "g" });
  });
});
