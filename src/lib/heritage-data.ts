import type { Database } from "@/integrations/supabase/types";

type FamilySearch = {
  family?: string | undefined;
  section?: string | undefined;
  album?: string | undefined;
  personSearch?: string | undefined;
  invite?: string | undefined;
};

export function changeFamilySearch(previous: FamilySearch, family: string, section?: string) {
  const { album: _album, personSearch: _personSearch, ...rest } = previous;
  return { ...rest, family, ...(section ? { section } : {}) };
}

type PersonRecord = Pick<
  Database["public"]["Tables"]["persons"]["Row"],
  "id" | "full_name" | "birth_date" | "death_date" | "home_village" | "town_city" | "province"
>;
type RelationshipRecord = Pick<
  Database["public"]["Tables"]["relationships"]["Row"],
  "person_id" | "related_person_id" | "relationship_type"
>;
type EventRecord = Pick<
  Database["public"]["Tables"]["timeline_events"]["Row"],
  "id" | "title" | "description" | "event_date" | "event_type" | "location" | "person_id"
>;

export type TimelineItem = {
  key: string;
  sortDate: string;
  year: string;
  title: string;
  description: string;
  kind: string;
  location: string;
};

export function buildTimeline(data: {
  events: EventRecord[];
  people: PersonRecord[];
}): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (const person of data.people) {
    if (person.birth_date)
      items.push({
        key: `${person.id}-birth`,
        sortDate: person.birth_date,
        year: person.birth_date.slice(0, 4),
        title: `${person.full_name} was born`,
        description: "A new name began its place in the family story.",
        kind: "Birth",
        location: [person.home_village, person.town_city, person.province]
          .filter(Boolean)
          .join(", "),
      });
    if (person.death_date)
      items.push({
        key: `${person.id}-death`,
        sortDate: person.death_date,
        year: person.death_date.slice(0, 4),
        title: `Remembering ${person.full_name}`,
        description: "Their place in the family is remembered.",
        kind: "In remembrance",
        location: "",
      });
  }
  for (const event of data.events) {
    if (!event.event_date) continue;
    const related = event.person_id
      ? data.people.find((person) => person.id === event.person_id)?.full_name
      : undefined;
    items.push({
      key: event.id,
      sortDate: event.event_date,
      year: event.event_date.slice(0, 4),
      title: related ? `${event.title} · ${related}` : event.title,
      description: event.description,
      kind: event.event_type,
      location: event.location,
    });
  }
  return items.sort((first, second) => second.sortDate.localeCompare(first.sortDate));
}

export function getGenerationDepth(people: { id: string }[], relationships: RelationshipRecord[]) {
  const levels = new Map(people.map((person) => [person.id, 0]));
  const parentLinks = relationships.flatMap((relation) =>
    relation.relationship_type === "parent"
      ? [[relation.person_id, relation.related_person_id] as const]
      : relation.relationship_type === "child"
        ? [[relation.related_person_id, relation.person_id] as const]
        : [],
  );
  for (let pass = 0; pass < people.length; pass += 1) {
    let changed = false;
    for (const [parent, child] of parentLinks) {
      const parentLevel = levels.get(parent);
      const childLevel = levels.get(child);
      if (
        parentLevel !== undefined &&
        childLevel !== undefined &&
        parentLevel < people.length - 1 &&
        childLevel <= parentLevel
      ) {
        levels.set(child, parentLevel + 1);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return Math.max(0, ...levels.values());
}
