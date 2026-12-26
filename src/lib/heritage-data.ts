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

type Tables = Database["public"]["Tables"];

/** A saved date: any part can be missing when the family only knows the month, year or decade. */
export type HeritageDate = {
  year: number | null;
  month: number | null;
  day: number | null;
  precision: string;
};

/** The name a stored file was uploaded with, without its folder, id and ending. */
export const fileTitle = (path: string) =>
  (path.split("/").pop() ?? "").replace(/^[0-9a-f-]{36}-/i, "").replace(/\.[^.]+$/, "");

/** A person together with the clan and cultural group their record shows first. */
export type Person = Tables["persons"]["Row"] & {
  clan_name: string;
  clan_affiliation_type: string | null;
  cultural_label: string;
};

export const birthOf = (person: LifeDates): HeritageDate => ({
  year: person.birth_year,
  month: person.birth_month,
  day: person.birth_day,
  precision: person.birth_precision_code,
});
export const deathOf = (person: LifeDates): HeritageDate => ({
  year: person.death_year,
  month: person.death_month,
  day: person.death_day,
  precision: person.death_precision_code,
});
export const eventDateOf = (
  record: Pick<
    Tables["media"]["Row"],
    "event_year" | "event_month" | "event_day" | "date_precision_code"
  >,
): HeritageDate => ({
  year: record.event_year,
  month: record.event_month,
  day: record.event_day,
  precision: record.date_precision_code,
});

type LifeDates = Pick<
  Tables["persons"]["Row"],
  | "birth_year"
  | "birth_month"
  | "birth_day"
  | "birth_precision_code"
  | "death_year"
  | "death_month"
  | "death_day"
  | "death_precision_code"
>;
type PersonRecord = LifeDates &
  Pick<
    Tables["persons"]["Row"],
    "id" | "full_name" | "birth_sort_date" | "death_sort_date" | "birth_place"
  >;
type EventRecord = Pick<
  Tables["timeline_events"]["Row"],
  "id" | "title" | "description" | "sort_date" | "event_type" | "location"
> &
  Parameters<typeof eventDateOf>[0] & { person_ids: string[] };

/** The two ends of a connection: "parent" runs from parent to child, "spouse" joins partners. */
type LinkEnds = { person_id: string; related_person_id: string; relationship_type: string };

export type ParentLink = {
  id?: string;
  parent_person_id: string;
  child_person_id: string;
  parentage_type_code?: string;
};
export type FamilyUnion = Tables["unions"]["Row"] & {
  union_partners: { person_id: string }[];
};
type GenealogyLink = LinkEnds | ParentLink;
const parentEnds = (links: GenealogyLink[]) =>
  links.flatMap((link) =>
    "parent_person_id" in link
      ? [[link.parent_person_id, link.child_person_id] as const]
      : link.relationship_type === "parent"
        ? [[link.person_id, link.related_person_id] as const]
        : [],
  );

/** One saved connection as the tree and profiles show it. */
export type FamilyLink = LinkEnds & {
  key: string;
  id: string;
  table: "parent_child_links" | "unions";
  relationship_type: "parent" | "spouse";
  /** How someone is a parent, or what kind of union it is; empty when nobody has said. */
  subtype: string;
  /** Current, former, widowed or separated; only unions have one. */
  status: string;
  certainty: string;
  notes: string;
  unionId?: string | null;
  startYear?: number | null;
  endYear?: number | null;
};

export function toFamilyLinks(
  parentLinks: Tables["parent_child_links"]["Row"][],
  unions: (Tables["unions"]["Row"] & { union_partners: { person_id: string }[] })[],
): FamilyLink[] {
  return [
    ...parentLinks.map((link): FamilyLink => ({
      key: link.id,
      id: link.id,
      table: "parent_child_links",
      person_id: link.parent_person_id,
      related_person_id: link.child_person_id,
      relationship_type: "parent",
      subtype: link.parentage_type_code,
      status: "",
      certainty: link.certainty_code,
      notes: link.source_notes,
      unionId: link.union_id,
    })),
    // A union can hold more than two partners; the tree draws a line between each pair.
    ...unions.flatMap((union) => {
      const partners = union.union_partners.map((partner) => partner.person_id).sort();
      return partners.flatMap((first, index) =>
        partners.slice(index + 1).map((second): FamilyLink => ({
          key: `${union.id}:${first}:${second}`,
          id: union.id,
          table: "unions",
          person_id: first,
          related_person_id: second,
          relationship_type: "spouse",
          subtype: union.union_type_code ?? "",
          status: union.status_code,
          certainty: union.certainty_code,
          notes: union.notes,
          startYear: union.start_year,
          endYear: union.end_year,
        })),
      );
    }),
  ];
}

export type TimelineItem = {
  key: string;
  /** Empty for an event nobody can date; those come last. */
  sortDate: string;
  date: string;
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
    if (person.birth_sort_date)
      items.push({
        key: `${person.id}-birth`,
        sortDate: person.birth_sort_date,
        date: formatHeritageDate(birthOf(person)),
        title: `${person.full_name} was born`,
        description: "A new name began its place in the family story.",
        kind: "Birth",
        location: person.birth_place,
      });
    if (person.death_sort_date)
      items.push({
        key: `${person.id}-death`,
        sortDate: person.death_sort_date,
        date: formatHeritageDate(deathOf(person)),
        title: `Remembering ${person.full_name}`,
        description: "Their place in the family is remembered.",
        kind: "In remembrance",
        location: "",
      });
  }
  for (const event of data.events) {
    const related = data.people
      .filter((person) => event.person_ids.includes(person.id))
      .map((person) => person.full_name)
      .join(", ");
    items.push({
      key: event.id,
      sortDate: event.sort_date ?? "",
      date: formatHeritageDate(eventDateOf(event)),
      title: related ? `${event.title} · ${related}` : event.title,
      description: event.description,
      kind: event.event_type,
      location: event.location,
    });
  }
  return items.sort(
    (first, second) =>
      second.sortDate.localeCompare(first.sortDate) || first.title.localeCompare(second.title),
  );
}

type Pair = readonly [string, string];

/**
 * The row each person belongs to: children sit below their parents and partners share a row.
 * Partnerships that contradict the ancestry (someone's partner is also their grandchild's parent)
 * cannot share a row, so then only the parent links decide.
 */
function generationLevels(ids: string[], parentLinks: Pair[], partnerLinks: Pair[]) {
  const settle = (partners: Pair[], deepest: number) => {
    const levels = new Map(ids.map((id) => [id, 0]));
    for (let pass = 0; pass <= ids.length * 2; pass += 1) {
      let changed = false;
      const raise = (id: string, level: number) => {
        const current = levels.get(id);
        const wanted = Math.min(level, deepest);
        if (current === undefined || current >= wanted) return;
        levels.set(id, wanted);
        changed = true;
      };
      for (const [parent, child] of parentLinks) {
        const level = levels.get(parent);
        if (level !== undefined) raise(child, level + 1);
      }
      for (const [first, second] of partners) {
        const shared = Math.max(levels.get(first) ?? 0, levels.get(second) ?? 0);
        raise(first, shared);
        raise(second, shared);
      }
      if (!changed) return { levels, settled: true };
    }
    return { levels, settled: false };
  };
  const together = settle(partnerLinks, Number.POSITIVE_INFINITY);
  return together.settled ? together.levels : settle([], Math.max(ids.length - 1, 0)).levels;
}

/** How many generations lie below the oldest one; partners belong to the same generation. */
export function getGenerationDepth(
  people: { id: string }[],
  relationships: GenealogyLink[],
  unions: Pick<FamilyUnion, "union_partners">[] = [],
) {
  const known = new Set(people.map((person) => person.id));
  const partnerLinks = unions.flatMap(({ union_partners: [first, ...others] }) =>
    first && known.has(first.person_id)
      ? others
          .filter((other) => known.has(other.person_id))
          .map((other): Pair => [first.person_id, other.person_id])
      : [],
  );
  const levels = generationLevels([...known], parentEnds(relationships), partnerLinks);
  return Math.max(0, ...levels.values());
}

export const fullMonthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/**
 * Writes a saved date only as exactly as it is known: "19 Sep 1977", "Sep 1977", "1977", "1970s",
 * "c. 1977", or nothing when it is unknown.
 */
export function formatHeritageDate({ year, month, day, precision }: HeritageDate) {
  if (year === null || precision === "unknown") return "";
  if (precision === "decade") return `${Math.floor(year / 10) * 10}s`;
  if (precision === "circa") return `c. ${year}`;
  if (precision === "year") return String(year);
  return [
    precision === "month" ? "" : day,
    month === null ? "" : fullMonthNames[month - 1]?.slice(0, 3),
    year,
  ]
    .filter(Boolean)
    .join(" ");
}

/** The four answers a family can give when asked for a date. */
export type DateChoice = "exact" | "year" | "decade" | "unknown";

/** A date while it is being filled in: what has been typed so far, finished or not. */
export type DateDraft = {
  choice: DateChoice;
  day: string;
  month: string;
  year: string;
  /** The year is a good guess rather than a certainty. */
  about: boolean;
};

export const noDate: DateDraft = { choice: "unknown", day: "", month: "", year: "", about: false };

/** The picker's starting point for a saved date. */
export function toDateDraft({ year, month, day, precision }: HeritageDate): DateDraft {
  if (year === null) return noDate;
  return {
    choice:
      precision === "decade" ? "decade" : ["year", "circa"].includes(precision) ? "year" : "exact",
    day: day?.toString() ?? "",
    month: month?.toString() ?? "",
    year: String(year),
    about: precision === "circa",
  };
}

/** The first year of the decade a typed year belongs to, or null until it is a whole year. */
export const decadeOf = (year: string) =>
  /^[1-9]\d{3}$/.test(year) ? Math.floor(Number(year) / 10) * 10 : null;

const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The date to save, or a sentence saying what is still missing or cannot be right. */
export function readDateDraft({
  choice,
  day,
  month,
  year,
  about,
}: DateDraft): { date: HeritageDate; problem?: undefined } | { date?: undefined; problem: string } {
  if (choice === "unknown")
    return { date: { year: null, month: null, day: null, precision: "unknown" } };
  const decade = decadeOf(year);
  if (choice === "decade")
    return decade === null
      ? { problem: "choose a decade, or choose “Not sure”." }
      : { date: { year: decade, month: null, day: null, precision: "decade" } };
  if (!year) return { problem: "add the year, or choose “Not sure”." };
  if (decade === null) return { problem: "write the year with four digits, such as 1942." };
  const known = { year: Number(year), month: null, day: null };
  if (choice === "year") return { date: { ...known, precision: about ? "circa" : "year" } };
  if (!month)
    return {
      problem:
        "choose the month, or choose “Year or approximate year” when you only know the year.",
    };
  if (!/^\d{1,2}$/.test(month) || Number(month) < 1 || Number(month) > 12)
    return { problem: "choose a month from January to December." };
  const named = { ...known, month: Number(month) };
  if (!day) return { date: { ...named, precision: "month" } };
  const last = daysInMonth(named.year, named.month);
  if (!/^\d{1,2}$/.test(day) || Number(day) < 1 || Number(day) > last)
    return {
      problem: `${fullMonthNames[named.month - 1]} ${year} has days 1 to ${last}. Check the day.`,
    };
  return { date: { ...named, day: Number(day), precision: "exact" } };
}

/**
 * Whether a living person counts as a minor. A vague birth date counts from the latest day it
 * could mean, and an unknown one counts as a minor, exactly as the database's is_person_minor does.
 */
export function isMinor(birth: HeritageDate, ageOfMajority: number, today = new Date()) {
  if (birth.year === null) return true;
  const { precision } = birth;
  const year =
    precision === "circa"
      ? birth.year + 5
      : precision === "decade"
        ? Math.floor(birth.year / 10) * 10 + 9
        : birth.year;
  const vague = precision === "circa" || precision === "decade" || birth.month === null;
  const month = vague ? 12 : (birth.month ?? 12);
  const day = (vague ? null : birth.day) ?? daysInMonth(year, month);
  const adultYear = year + ageOfMajority;
  const adultOn = [adultYear, month, Math.min(day, daysInMonth(adultYear, month))] as const;
  const now = [today.getFullYear(), today.getMonth() + 1, today.getDate()] as const;
  const order = ([y, m, d]: readonly [number, number, number]) => y * 10_000 + m * 100 + d;
  return order(adultOn) > order(now);
}

type NamedPerson = Pick<Tables["persons"]["Row"], "full_name" | "surname">;

const wordsOf = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];

/** The three-letter pieces the database's name search also compares. */
const trigramsOf = (words: string[]) =>
  new Set(
    words.flatMap((word) =>
      Array.from({ length: word.length + 1 }, (_, at) => `  ${word} `.slice(at, at + 3)),
    ),
  );

/** People already in the family whose name matches or closely resembles the one being added. */
export function findSimilarPeople<T extends NamedPerson>(added: NamedPerson, people: T[]): T[] {
  const nameWords = (person: NamedPerson) => [
    ...new Set([...wordsOf(person.full_name), ...wordsOf(person.surname)]),
  ];
  const addedWords = nameWords(added);
  if (!wordsOf(added.full_name).length) return [];
  return people.filter((person) => {
    const words = nameWords(person);
    const surnames = new Set([...wordsOf(added.surname), ...wordsOf(person.surname)]);
    // Relatives share a surname, so on its own that says nothing about being the same person.
    const given = (own: string[], other: string[]) =>
      own.filter((word) => !(surnames.has(word) && other.includes(word)));
    const [first, second] = [given(addedWords, words), given(words, addedWords)];
    const shared = first.filter((word) => second.includes(word));
    const [shorter, longer] =
      addedWords.length <= words.length ? [addedWords, words] : [words, addedWords];
    if (shorter.every((word) => longer.includes(word)))
      return shared.length > 0 || shorter.length === longer.length;
    const [pieces, others] = [trigramsOf(first), trigramsOf(second)];
    const common = [...pieces].filter((piece) => others.has(piece)).length;
    return common / (pieces.size + others.size - common) > 0.4;
  });
}

/** The line shown for a person's life: both dates, only a birth, only a death, or nothing. */
export function describeLifeDates(person: LifeDates) {
  const born = formatHeritageDate(birthOf(person));
  const died = formatHeritageDate(deathOf(person));
  if (born && died) return `${born} — ${died}`;
  if (born) return `Born ${born}`;
  if (died) return `Died ${died}`;
  return "";
}

/** Whole years between two fully known dates, or null when either is vague, missing or out of order. */
export function yearsBetween(from: HeritageDate, to: HeritageDate) {
  if (
    [from, to].some(
      (date) =>
        date.precision !== "exact" ||
        date.year === null ||
        date.month === null ||
        date.day === null,
    )
  )
    return null;
  let years = Number(to.year) - Number(from.year);
  if (
    Number(to.month) < Number(from.month) ||
    (to.month === from.month && Number(to.day) < Number(from.day))
  )
    years -= 1;
  return years >= 0 ? years : null;
}

export type SiblingKind = "full" | "half" | "shared_parent";
export type RelativeGroup = "parents" | "partners" | "children" | "siblings";
export type Relatives<T> = Record<RelativeGroup, T[]> & {
  siblingKinds: Record<string, SiblingKind>;
};

/** Whether making one person a parent of another would make someone their own ancestor. */
export function wouldCreateAncestryCycle(
  parentId: string,
  childId: string,
  relationships: (GenealogyLink & { id?: string })[],
  editingId?: string,
) {
  const childrenOf = new Map<string, string[]>();
  for (const link of relationships) {
    if (editingId && link.id === editingId) continue;
    for (const [parent, child] of parentEnds([link]))
      childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), child]);
  }
  const pending = [childId];
  const visited = new Set<string>();
  while (pending.length) {
    const id = pending.pop();
    if (!id || visited.has(id)) continue;
    if (id === parentId) return true;
    visited.add(id);
    pending.push(...(childrenOf.get(id) ?? []));
  }
  return false;
}

/**
 * Everyone directly connected to one person. People who share a parent are siblings.
 */
export function getRelatives<T extends { id: string }>(
  personId: string,
  people: T[],
  relationships: GenealogyLink[],
  unions: Pick<FamilyUnion, "union_partners">[] = [],
): Relatives<T> {
  const parentIds = new Set<string>();
  const childIds = new Set<string>();
  const partnerIds = new Set<string>();
  const siblingIds = new Set<string>();
  const parentLinks = parentEnds(relationships).filter(([parent, child]) => parent !== child);
  for (const relation of relationships) {
    if ("parent_person_id" in relation) continue;
    const { person_id: first, related_person_id: second, relationship_type: type } = relation;
    if (first === second) continue;
    if (type !== "spouse") continue;
    if (first === personId) partnerIds.add(second);
    if (second === personId) partnerIds.add(first);
  }
  for (const union of unions)
    if (union.union_partners.some((partner) => partner.person_id === personId))
      for (const partner of union.union_partners)
        if (partner.person_id !== personId) partnerIds.add(partner.person_id);
  for (const [parent, child] of parentLinks) {
    if (child === personId) parentIds.add(parent);
    if (parent === personId) childIds.add(child);
  }
  for (const [parent, child] of parentLinks) {
    if (parentIds.has(parent) && child !== personId) siblingIds.add(child);
  }
  const pick = (ids: Set<string>) => people.filter((person) => ids.has(person.id));
  // Adoptive/step/foster/guardian links establish family, not biological half-sibling evidence.
  const biologicalParents = (id: string) =>
    new Set(
      relationships.flatMap((link) => {
        if (
          !("parent_person_id" in link) ||
          link.parentage_type_code !== "biological" ||
          link.child_person_id !== id
        )
          return [];
        return [link.parent_person_id];
      }),
    );
  const ownBiological = biologicalParents(personId);
  const siblingKinds: Record<string, SiblingKind> = {};
  for (const id of siblingIds) {
    const other = biologicalParents(id);
    const shared = [...ownBiological].filter((parent) => other.has(parent)).length;
    siblingKinds[id] =
      shared >= 2 && shared === ownBiological.size && shared === other.size
        ? "full"
        : shared === 1 && ownBiological.size >= 2 && other.size >= 2
          ? "half"
          : "shared_parent";
  }
  return {
    parents: pick(parentIds),
    partners: pick(partnerIds),
    children: pick(childIds),
    siblings: pick(siblingIds),
    siblingKinds,
  };
}

export const TREE_COLUMN_WIDTH = 300;
export const TREE_ROW_HEIGHT = 320;

/**
 * Places every person on the tree: children sit one row below their parents, and partners
 * share a row and stand next to each other.
 */
export function arrangeFamilyTree(people: { id: string }[], relationships: LinkEnds[]) {
  const known = new Set(people.map((person) => person.id));
  const parentLinks: Pair[] = [];
  const partnerLinks: Pair[] = [];
  for (const relation of relationships) {
    const { person_id: first, related_person_id: second, relationship_type: type } = relation;
    if (first === second || !known.has(first) || !known.has(second)) continue;
    if (type === "parent") parentLinks.push([first, second]);
    else if (type === "spouse") partnerLinks.push([first, second]);
  }

  const levels = generationLevels([...known], parentLinks, partnerLinks);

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

/** A saved day such as "2026-12-25" written out for reading. */
export function formatDate(date: string) {
  const parsed = new Date(`${date}T12:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short", year: "numeric" }).format(
        parsed,
      );
}
