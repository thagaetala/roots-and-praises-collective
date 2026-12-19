import { describe, expect, it } from "vitest";
import { buildTimeline, changeFamilySearch, getGenerationDepth } from "@/lib/heritage-data";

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
