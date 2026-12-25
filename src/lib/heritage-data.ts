import type { Database } from "@/integrations/supabase/types";

type FamilySearch = {
  family?: string | undefined;
  section?: string | undefined;
  album?: string | undefined;
  personSearch?: string | undefined;
  person?: string | undefined;
  invite?: string | undefined;
};

export function changeFamilySearch(previous: FamilySearch, family: string, section?: string) {
  const { album: _album, personSearch: _personSearch, person: _person, ...rest } = previous;
  return { ...rest, family, ...(section ? { section } : {}) };
}

/** Opens one person's profile, or closes it with an empty id; optionally moves to a section. */
export function changePersonSearch(previous: FamilySearch, person: string, section?: string) {
  const { person: _person, ...rest } = previous;
  return { ...rest, ...(person ? { person } : {}), ...(section ? { section } : {}) };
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

const monthNames = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function dateParts(date: string | null | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? "");
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/** Formats a saved calendar date as "19 Sep 1977" without shifting it between time zones. */
export function formatHeritageDate(date: string | null | undefined) {
  const parts = dateParts(date);
  if (!parts) return "";
  return `${parts.day} ${monthNames[parts.month - 1] ?? ""} ${parts.year}`;
}

/** The line shown for a person's life: both dates, only a birth, only a death, or nothing. */
export function describeLifeDates(
  birthDate: string | null | undefined,
  deathDate: string | null | undefined,
) {
  const born = formatHeritageDate(birthDate);
  const died = formatHeritageDate(deathDate);
  if (born && died) return `${born} — ${died}`;
  if (born) return `Born ${born}`;
  if (died) return `Died ${died}`;
  return "";
}

/** Whole years between two saved dates, or null when either is missing or out of order. */
export function yearsBetween(from: string | null | undefined, to: string | null | undefined) {
  const start = dateParts(from);
  const end = dateParts(to);
  if (!start || !end) return null;
  let years = end.year - start.year;
  if (end.month < start.month || (end.month === start.month && end.day < start.day)) years -= 1;
  return years >= 0 ? years : null;
}

export type Relatives<T> = { parents: T[]; partners: T[]; children: T[]; siblings: T[] };

export const ancestrySubtypes = ["biological", "adoptive", "step", "foster", "guardian"] as const;
export const partnerSubtypes = ["spouse", "former_spouse", "unmarried_partner"] as const;

export function relationshipDetailLabel(value: string) {
  const labels: Record<string, string> = {
    biological: "Biological",
    adoptive: "Adoptive",
    step: "Step",
    foster: "Foster",
    guardian: "Guardian",
    spouse: "Spouse",
    former_spouse: "Former spouse",
    unmarried_partner: "Unmarried partner",
    confirmed: "Confirmed",
    oral_tradition: "Oral tradition",
    uncertain: "Uncertain",
  };
  return labels[value] ?? value;
}

/** Exclude the edited edge and follow descendants, with a visited set for legacy loops. */
export function wouldCreateAncestryCycle(
  candidate: RelationshipRecord,
  relationships: (RelationshipRecord & { id?: string })[],
  editingId?: string,
) {
  if (candidate.person_id === candidate.related_person_id) return true;
  if (candidate.relationship_type !== "parent" && candidate.relationship_type !== "child")
    return false;
  const parent =
    candidate.relationship_type === "parent" ? candidate.person_id : candidate.related_person_id;
  const child =
    candidate.relationship_type === "parent" ? candidate.related_person_id : candidate.person_id;
  const descendants = new Map<string, string[]>();
  for (const edge of relationships) {
    if (editingId && edge.id === editingId) continue;
    if (edge.relationship_type !== "parent" && edge.relationship_type !== "child") continue;
    const p = edge.relationship_type === "parent" ? edge.person_id : edge.related_person_id;
    const c = edge.relationship_type === "parent" ? edge.related_person_id : edge.person_id;
    descendants.set(p, [...(descendants.get(p) ?? []), c]);
  }
  const pending = [child];
  const visited = new Set<string>();
  while (pending.length) {
    const id = pending.pop();
    if (!id || visited.has(id)) continue;
    if (id === parent) return true;
    visited.add(id);
    pending.push(...(descendants.get(id) ?? []));
  }
  return false;
}

/**
 * Everyone directly connected to one person. A connection saved from either side counts,
 * and people who share a parent are siblings even when nobody saved that link.
 */
export function getRelatives<T extends { id: string }>(
  personId: string,
  people: T[],
  relationships: RelationshipRecord[],
): Relatives<T> {
  const parentIds = new Set<string>();
  const childIds = new Set<string>();
  const partnerIds = new Set<string>();
  const siblingIds = new Set<string>();
  const parentLinks: (readonly [string, string])[] = [];
  for (const relation of relationships) {
    const { person_id: first, related_person_id: second, relationship_type: type } = relation;
    if (first === second) continue;
    if (type === "parent") parentLinks.push([first, second]);
    if (type === "child") parentLinks.push([second, first]);
    if (first !== personId && second !== personId) continue;
    const other = first === personId ? second : first;
    if (type === "spouse") partnerIds.add(other);
    if (type === "sibling") siblingIds.add(other);
  }
  for (const [parent, child] of parentLinks) {
    if (child === personId) parentIds.add(parent);
    if (parent === personId) childIds.add(child);
  }
  for (const [parent, child] of parentLinks) {
    if (parentIds.has(parent) && child !== personId) siblingIds.add(child);
  }
  const pick = (ids: Set<string>) => people.filter((person) => ids.has(person.id));
  return {
    parents: pick(parentIds),
    partners: pick(partnerIds),
    children: pick(childIds),
    siblings: pick(siblingIds),
  };
}

export const TREE_COLUMN_WIDTH = 300;
export const TREE_ROW_HEIGHT = 320;

/**
 * Places every person on the tree: children sit one row below their parents, partners and
 * siblings share a row, and partners stand next to each other.
 */
export function arrangeFamilyTree(people: { id: string }[], relationships: RelationshipRecord[]) {
  const known = new Set(people.map((person) => person.id));
  const parentLinks: (readonly [string, string])[] = [];
  const peerLinks: (readonly [string, string])[] = [];
  const partnerLinks: (readonly [string, string])[] = [];
  for (const relation of relationships) {
    const { person_id: first, related_person_id: second, relationship_type: type } = relation;
    if (first === second || !known.has(first) || !known.has(second)) continue;
    if (type === "parent") parentLinks.push([first, second]);
    else if (type === "child") parentLinks.push([second, first]);
    else if (type === "spouse") {
      peerLinks.push([first, second]);
      partnerLinks.push([first, second]);
    } else if (type === "sibling") peerLinks.push([first, second]);
  }

  const levels = new Map(people.map((person) => [person.id, 0]));
  const deepest = Math.max(people.length - 1, 0);
  for (let pass = 0; pass < people.length * 2; pass += 1) {
    let changed = false;
    for (const [parent, child] of parentLinks) {
      const wanted = Math.min((levels.get(parent) ?? 0) + 1, deepest);
      if ((levels.get(child) ?? 0) < wanted) {
        levels.set(child, wanted);
        changed = true;
      }
    }
    for (const [first, second] of peerLinks) {
      const shared = Math.max(levels.get(first) ?? 0, levels.get(second) ?? 0);
      if (levels.get(first) !== shared || levels.get(second) !== shared) {
        levels.set(first, shared);
        levels.set(second, shared);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const positions = new Map<string, { x: number; y: number }>();
  const rows = new Map<number, string[]>();
  for (const person of people) {
    const level = levels.get(person.id) ?? 0;
    rows.set(level, [...(rows.get(level) ?? []), person.id]);
  }
  for (const level of [...rows.keys()].sort((a, b) => a - b)) {
    const row = rows.get(level) ?? [];
    const anchor = new Map<string, number>();
    for (const id of row) {
      const parentXs = parentLinks.flatMap(([parent, child]) => {
        const spot = child === id ? positions.get(parent) : undefined;
        return spot ? [spot.x] : [];
      });
      if (parentXs.length)
        anchor.set(id, parentXs.reduce((sum, x) => sum + x, 0) / parentXs.length);
    }
    // Partners in the same row travel together as one group.
    const groupOf = new Map(row.map((id) => [id, id]));
    const find = (id: string): string => {
      const parent = groupOf.get(id) ?? id;
      if (parent === id) return id;
      const root = find(parent);
      groupOf.set(id, root);
      return root;
    };
    for (const [first, second] of partnerLinks) {
      if (groupOf.has(first) && groupOf.has(second)) groupOf.set(find(first), find(second));
    }
    const groups = new Map<string, string[]>();
    for (const id of row) {
      const root = find(id);
      groups.set(root, [...(groups.get(root) ?? []), id]);
    }
    const ordered = [...groups.values()]
      .map((members, index) => {
        const anchors = members.flatMap((id) => {
          const value = anchor.get(id);
          return value === undefined ? [] : [value];
        });
        return {
          index,
          wanted: anchors.length ? Math.min(...anchors) : undefined,
          members: [...members].sort(
            (a, b) =>
              (anchor.get(a) ?? Number.POSITIVE_INFINITY) -
              (anchor.get(b) ?? Number.POSITIVE_INFINITY),
          ),
        };
      })
      .sort(
        (a, b) =>
          (a.wanted ?? Number.POSITIVE_INFINITY) - (b.wanted ?? Number.POSITIVE_INFINITY) ||
          a.index - b.index,
      );
    let nextFree = Number.NEGATIVE_INFINITY;
    for (const group of ordered) {
      const width = (group.members.length - 1) * TREE_COLUMN_WIDTH;
      const centred = group.wanted === undefined ? 0 : group.wanted - width / 2;
      let x = Math.max(nextFree === Number.NEGATIVE_INFINITY ? centred : nextFree, centred);
      if (group.wanted === undefined && nextFree === Number.NEGATIVE_INFINITY) x = 0;
      for (const id of group.members) {
        positions.set(id, { x, y: level * TREE_ROW_HEIGHT });
        x += TREE_COLUMN_WIDTH;
      }
      nextFree = x;
    }
  }
  return { levels, positions };
}
