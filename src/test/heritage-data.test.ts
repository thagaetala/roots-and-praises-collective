import { describe, expect, it } from "vitest";
import {
  TREE_COLUMN_WIDTH,
  arrangeFamilyTree,
  buildTimeline,
  changeFamilySearch,
  changePersonSearch,
  describeLifeDates,
  getGenerationDepth,
  getRelatives,
  yearsBetween,
  wouldCreateAncestryCycle,
  relationshipDetailLabel,
} from "@/lib/heritage-data";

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

describe("relationship details and ancestry", () => {
  const links = [
    {
      id: "one",
      person_id: "grandparent",
      related_person_id: "parent",
      relationship_type: "parent",
    },
    { id: "two", person_id: "child", related_person_id: "parent", relationship_type: "child" },
  ];
  it("blocks a grandchild becoming the grandparent's parent, from either direction", () => {
    expect(
      wouldCreateAncestryCycle(
        { person_id: "child", related_person_id: "grandparent", relationship_type: "parent" },
        links,
      ),
    ).toBe(true);
    expect(
      wouldCreateAncestryCycle(
        { person_id: "grandparent", related_person_id: "child", relationship_type: "child" },
        links,
      ),
    ).toBe(true);
  });
  it("allows another parent and an unchanged edited connection", () => {
    expect(
      wouldCreateAncestryCycle(
        { person_id: "adoptive-parent", related_person_id: "child", relationship_type: "parent" },
        links,
      ),
    ).toBe(false);
    expect(wouldCreateAncestryCycle(links[0]!, links, "one")).toBe(false);
  });
  it("blocks self-links but does not treat partners as ancestry", () => {
    expect(
      wouldCreateAncestryCycle(
        { person_id: "child", related_person_id: "child", relationship_type: "spouse" },
        links,
      ),
    ).toBe(true);
    expect(
      wouldCreateAncestryCycle(
        { person_id: "child", related_person_id: "grandparent", relationship_type: "spouse" },
        links,
      ),
    ).toBe(false);
  });
  it("keeps multiple parent subtypes and former partners in the relative list", () => {
    const people = [{ id: "child" }, { id: "bio" }, { id: "adoptive" }, { id: "former" }];
    const relations = [
      {
        person_id: "bio",
        related_person_id: "child",
        relationship_type: "parent",
        relationship_subtype: "biological",
      },
      {
        person_id: "adoptive",
        related_person_id: "child",
        relationship_type: "parent",
        relationship_subtype: "adoptive",
      },
      {
        person_id: "child",
        related_person_id: "former",
        relationship_type: "spouse",
        relationship_subtype: "former_spouse",
      },
    ];
    expect(getRelatives("child", people, relations).parents).toEqual([
      { id: "bio" },
      { id: "adoptive" },
    ]);
    expect(getRelatives("child", people, relations).partners).toEqual([{ id: "former" }]);
    expect(relationshipDetailLabel("former_spouse")).toBe("Former spouse");
    expect(relationshipDetailLabel("oral_tradition")).toBe("Oral tradition");
  });
});

describe("family heritage chronology", () => {
  it("builds birth, remembrance, and dated family memories in newest-first order", () => {
    const people = [
      {
        id: "person-1",
        full_name: "Dineo Mokoena",
        birth_date: "1942-06-02",
        death_date: "2018-03-11",
        home_village: "Ga-Matlala",
        town_city: "Polokwane",
        province: "Limpopo",
      },
    ];
    const events = [
      {
        id: "event-1",
        title: "The family settled in Pretoria",
        description: "A new home.",
        event_date: "1982-01-05",
        event_type: "relocation",
        location: "Pretoria",
        person_id: null,
      },
      {
        id: "event-undated",
        title: "A story without a year",
        description: "Not dated.",
        event_date: null,
        event_type: "milestone",
        location: "",
        person_id: null,
      },
    ];

    expect(buildTimeline({ people, events }).map((item) => [item.year, item.title])).toEqual([
      ["2018", "Remembering Dineo Mokoena"],
      ["1982", "The family settled in Pretoria"],
      ["1942", "Dineo Mokoena was born"],
    ]);
  });

  it("counts three generations from two parent-child links", () => {
    const people = [{ id: "grandparent" }, { id: "parent" }, { id: "child" }];
    const relationships = [
      { person_id: "grandparent", related_person_id: "parent", relationship_type: "parent" },
      { person_id: "child", related_person_id: "parent", relationship_type: "child" },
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
    { person_id: "aunt", related_person_id: "grandfather", relationship_type: "child" },
    { person_id: "father", related_person_id: "mother", relationship_type: "spouse" },
    { person_id: "father", related_person_id: "me", relationship_type: "parent" },
    { person_id: "mother", related_person_id: "me", relationship_type: "parent" },
    { person_id: "mother", related_person_id: "sister", relationship_type: "parent" },
  ];

  it("lists parents, partner, children and siblings whichever side saved the connection", () => {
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
    const { levels, positions } = arrangeFamilyTree(people, relationships);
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
        { person_id: "a", related_person_id: "b", relationship_type: "parent" },
        { person_id: "b", related_person_id: "a", relationship_type: "parent" },
      ],
    );
    expect(positions.size).toBe(2);
  });

  it("writes life dates in full and works out ages from the saved dates", () => {
    expect(describeLifeDates("1940-07-30", "2015-03-02")).toBe("30 Jul 1940 — 2 Mar 2015");
    expect(describeLifeDates("1977-09-19", null)).toBe("Born 19 Sep 1977");
    expect(describeLifeDates(null, "2015-03-02")).toBe("Died 2 Mar 2015");
    expect(describeLifeDates(null, null)).toBe("");
    expect(yearsBetween("1940-07-30", "2015-03-02")).toBe(74);
    expect(yearsBetween("1940-07-30", "2015-07-30")).toBe(75);
    expect(yearsBetween("2015-03-02", "1940-07-30")).toBeNull();
  });

  it("opens and closes a person's profile without losing the chosen family", () => {
    expect(changePersonSearch({ family: "f", section: "tree" }, "p")).toEqual({
      family: "f",
      section: "tree",
      person: "p",
    });
    expect(
      changePersonSearch({ family: "f", section: "tree", person: "p" }, "", "timeline"),
    ).toEqual({ family: "f", section: "timeline" });
    expect(changeFamilySearch({ family: "f", person: "p" }, "g")).toEqual({ family: "g" });
  });
});
