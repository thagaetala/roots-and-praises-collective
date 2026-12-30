import { readFileSync } from "node:fs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StoryForm } from "@/components/story-form";
import {
  buildStoryRequest,
  gatherStoryDetails,
  withoutHeadingMarks,
  type StoryPerson,
  type StoryRecords,
} from "@/lib/story-details.server";

vi.mock("@/lib/family-stories.functions", () => ({ generateFamilyStory: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));

const today = new Date(2026, 11, 26);
const person = (id: string, full_name: string, extra: Partial<StoryPerson> = {}): StoryPerson => ({
  id,
  full_name,
  surname: "Mokoena",
  praise_name: "",
  is_living: true,
  minor_override: null,
  birth_year: null,
  birth_month: null,
  birth_day: null,
  birth_precision_code: "unknown",
  death_year: null,
  death_month: null,
  death_day: null,
  death_precision_code: "unknown",
  birth_place: "",
  jurisdictions: null,
  person_clan_affiliations: [],
  person_cultural_affiliations: [],
  ...extra,
});
const born = (year: number, month: number | null = null, day: number | null = null) => ({
  birth_year: year,
  birth_month: month,
  birth_day: day,
  birth_precision_code: day ? "exact" : month ? "month" : "year",
});
type Event = StoryRecords["events"][number];
const event = (title: string, people: string[], extra: Partial<Event> = {}): Event => ({
  title,
  event_type: "milestone",
  location: "",
  event_year: null,
  event_month: null,
  event_day: null,
  date_precision_code: "unknown",
  source_type_code: "family_memory",
  timeline_event_persons: people.map((person_id) => ({ person_id })),
  ...extra,
});
const on = (event_year: number, event_month: number, event_day: number) => ({
  event_year,
  event_month,
  event_day,
  date_precision_code: "exact",
});

const sipho = person("sipho", "Sipho Mokoena", {
  ...born(1950, 4, 9),
  birth_place: "Ga-Mphahlele",
});
const lerato = person("lerato", "Lerato Mokoena", { ...born(1982, 7, 2), birth_place: "Durban" });
const naledi = person("naledi", "Naledi Grace Mokoena", {
  ...born(2015, 3, 14),
  birth_place: "Tembisa, Gauteng",
  praise_name: "Mofokeng wa Tembisa",
  person_clan_affiliations: [{ clan_profiles: { clan_name: "Bafokeng" } }],
  person_cultural_affiliations: [{ affiliation_label: "Basotho" }],
});

const family = (extra: Partial<StoryRecords> = {}): StoryRecords => ({
  family: { surname: "Mokoena", motto: "", description: "" },
  ageOfMajority: 18,
  people: [sipho, lerato, naledi],
  parentLinks: [],
  unions: [],
  events: [],
  clans: [],
  praises: [],
  ...extra,
});
const gather = (extra: Partial<StoryRecords> = {}) => gatherStoryDetails(family(extra), today);

describe("what a family story shares about living children", () => {
  it("sends only a first name and an age group for a living minor", () => {
    expect(gather().relatives).toContainEqual({ name: "Naledi", ageGroup: "child under 18" });
  });

  it("leaves a minor's birth date, places and full name out of the whole request", () => {
    const { input } = buildStoryRequest(
      family({
        family: {
          surname: "Mokoena",
          motto: "",
          description:
            "Naledi Grace Mokoena arrived on 14 March 2015. Naledi Mokoena: 2015-03-14, 14/03/2015, March 14, 2015.",
        },
        events: [
          event("Naledi is born in Tembisa", ["naledi", "lerato"], {
            event_type: "birth",
            location: "Tembisa",
            ...on(2015, 3, 14),
          }),
          event("Naledi starts school in Soweto, 11 January 2021", ["naledi"], {
            location: "Soweto, Gauteng",
            ...on(2021, 1, 11),
          }),
        ],
        clans: [
          { clan_name: "Bafokeng", origin_story: "Told to Naledi Mokoena.", languages: null },
        ],
      }),
      today,
    );
    for (const secret of [
      "Tembisa",
      "Soweto",
      "Gauteng",
      "Naledi Grace",
      "Naledi Mokoena",
      "2015",
      "Mar",
      "Jan",
      "2021-",
    ])
      expect(input).not.toContain(secret);
    expect(input).toContain("Naledi starts school in [private], [private]");
  });

  it("keeps only the year of a gathering that a child was part of", () => {
    const [milestone] = gather({
      events: [
        event("Family reunion", ["sipho", "naledi"], { location: "Tembisa", ...on(2023, 12, 16) }),
      ],
    }).milestones;
    expect(milestone).toEqual({
      kind: "milestone",
      title: "Family reunion",
      people: ["Sipho Mokoena", "Naledi"],
      date: "2023",
      source: "family memory, not documented",
    });
  });

  it("protects a child whom an event names but does not tag, and a recent birth nobody is tagged in", () => {
    const { milestones } = gather({
      events: [
        event("Naledi wins a prize", ["lerato"], { location: "Soweto", ...on(2024, 5, 6) }),
        event("A new grandchild", ["lerato"], {
          event_type: "birth",
          location: "Soweto",
          ...on(2020, 5, 6),
        }),
      ],
    });
    expect(milestones).toHaveLength(1);
    expect(milestones[0]).toMatchObject({ date: "2024" });
    expect(milestones[0]).not.toHaveProperty("location");
  });

  it("treats an unknown age as a child's only for someone with no children of their own", () => {
    const { relatives } = gather({
      people: [
        person("gogo", "Maria Mokoena", { birth_place: "Lebowakgomo" }),
        person("pule", "Pule Mokoena", { birth_place: "Tembisa" }),
      ],
      parentLinks: [
        {
          parent_person_id: "gogo",
          child_person_id: "pule",
          parentage_type_code: "biological",
          certainty_code: "confirmed",
        },
      ],
    });
    expect(relatives).toEqual([
      expect.objectContaining({
        name: "Maria Mokoena",
        birthplaceOrHomeVillage: "Lebowakgomo",
      }),
      { name: "Pule", ageGroup: "age not recorded" },
    ]);
  });

  it("follows the family's own Minor or Adult choice and the person's country", () => {
    const { relatives } = gather({
      people: [
        person("a", "Thabo Mokoena", { ...born(2000), minor_override: true }),
        person("b", "Zanele Mokoena", { ...born(2010), minor_override: false }),
        person("c", "Kagiso Mokoena", {
          ...born(2006, 1, 1),
          jurisdictions: { minor_age_threshold: 21 },
        }),
      ],
    });
    expect(relatives).toEqual([
      { name: "Thabo", ageGroup: "child under 18" },
      expect.objectContaining({ name: "Zanele Mokoena", born: "2010" }),
      { name: "Kagiso", ageGroup: "child under 21" },
    ]);
  });

  it("still shares the dates and places of adults and of relatives who have passed on", () => {
    const { relatives } = gather({
      people: [
        sipho,
        person("neo", "Neo Mokoena", {
          ...born(2012, 5, 1),
          birth_place: "Polokwane",
          is_living: false,
          death_year: 2014,
          death_precision_code: "year",
        }),
      ],
    });
    expect(relatives).toEqual([
      expect.objectContaining({ born: "9 Apr 1950", birthplaceOrHomeVillage: "Ga-Mphahlele" }),
      expect.objectContaining({
        name: "Neo Mokoena",
        born: "1 May 2012",
        died: "2014",
        birthplaceOrHomeVillage: "Polokwane",
      }),
    ]);
  });
});

describe("the connections and events a family story is built from", () => {
  it("states saved parents and partners by name, with how sure the family is", () => {
    const { relationships } = gather({
      parentLinks: [
        {
          parent_person_id: "sipho",
          child_person_id: "lerato",
          parentage_type_code: "biological",
          certainty_code: "confirmed",
        },
        {
          parent_person_id: "lerato",
          child_person_id: "naledi",
          parentage_type_code: "foster",
          certainty_code: "oral_tradition",
        },
      ],
      unions: [
        {
          union_type_code: "customary_marriage",
          status_code: "widowed",
          certainty_code: "uncertain",
          start_year: 1975,
          end_year: 1999,
          union_partners: [{ person_id: "sipho" }, { person_id: "lerato" }],
        },
      ],
    });
    expect(relationships).toEqual([
      {
        connection: "Sipho Mokoena is the biological parent of Lerato Mokoena",
        certainty: "confirmed by the family",
      },
      {
        connection: "Lerato Mokoena is the foster parent of Naledi",
        certainty: "oral tradition, not documented",
      },
      {
        connection:
          "Sipho Mokoena and Lerato Mokoena are recorded as partners: customary marriage, ended by a death, from 1975, until 1999",
        certainty: "uncertain",
      },
    ]);
  });

  it("tells relatives with the same name apart", () => {
    const { relationships } = gather({
      people: [sipho, { ...sipho, id: "junior", ...born(1978) }],
      parentLinks: [
        {
          parent_person_id: "sipho",
          child_person_id: "junior",
          parentage_type_code: "biological",
          certainty_code: "confirmed",
        },
      ],
    });
    expect(relationships[0]?.connection).toBe(
      "Sipho Mokoena is the biological parent of Sipho Mokoena [2]",
    );
  });

  it("shares an adult's event with its date, place and source", () => {
    expect(
      gather({
        events: [
          event("Moved to the city", ["sipho"], {
            event_type: "relocation",
            location: "Johannesburg",
            source_type_code: "documented",
            ...on(1971, 6, 3),
          }),
        ],
      }).milestones,
    ).toEqual([
      {
        kind: "relocation",
        title: "Moved to the city",
        people: ["Sipho Mokoena"],
        date: "3 Jun 1971",
        location: "Johannesburg",
        source: "documented record",
      },
    ]);
  });

  it("removes heading markers from the finished story and keeps its words", () => {
    expect(withoutHeadingMarks("### Our roots\n\nSipho was #1.\n## Later")).toBe(
      "Our roots\n\nSipho was #1.\nLater",
    );
  });
});

it("tells the family what is shared and what is held back, and waits for their agreement", () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StoryForm familyId="family" onSaved={() => {}} />
    </QueryClientProvider>,
  );
  expect(screen.getByText(/who is whose parent, child or partner/)).toBeInTheDocument();
  expect(screen.getByText(/timeline events with their dates/)).toBeInTheDocument();
  expect(screen.getByText(/birth date and birthplace are left out/)).toBeInTheDocument();
  expect(
    screen.getByText(/never send phone numbers, biographies, photos, audio or documents/),
  ).toBeInTheDocument();
  expect(screen.getByRole("checkbox")).not.toBeChecked();
  expect(screen.getByRole("button", { name: "Generate our family story" })).toBeDisabled();
});

it("shares complete adult birth names and married surnames but not children's surnames", () => {
  const records: StoryRecords = {
    family: { surname: "Example", motto: "", description: "" },
    ageOfMajority: 18,
    people: [
      person("adult", "Jane Meja", {
        surname: "Mabulana",
        married_surname: "Thobejane",
        minor_override: false,
      }),
      person("child", "Neo", {
        surname: "Mabulana",
        married_surname: "Hidden",
        minor_override: true,
      }),
    ],
    parentLinks: [],
    unions: [],
    events: [],
    clans: [],
    praises: [],
  };
  const shared = gatherStoryDetails(records, today);
  expect(shared.relatives[0]).toMatchObject({
    name: "Jane Meja Mabulana",
    marriedSurname: "Thobejane",
  });
  expect(shared.relatives[1]).toEqual({ name: "Neo", ageGroup: "child under 18" });
});

describe("relatives' phone numbers", () => {
  it("never reach the story service, even when a record holds one", () => {
    const withPhone = { ...sipho, phone_number: "071 370 4395" };
    const { instructions, input } = buildStoryRequest(family({ people: [withPhone] }), today);
    expect(input).toContain("Sipho");
    expect(instructions + input).not.toMatch(/phone|370 4395/i);
  });
  it("are never read for a story", () => {
    const source = readFileSync("src/lib/family-stories.functions.ts", "utf8");
    const people = source.match(/\.from\("persons"\)\s*\.select\(\s*`([^`]*)`/)?.[1] ?? "";
    expect(people).toContain("full_name");
    expect(people).not.toMatch(/phone_number|\*/);
    expect(source).not.toContain("phone_number");
  });
});
