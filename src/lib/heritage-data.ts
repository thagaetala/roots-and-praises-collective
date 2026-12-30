import type { Database } from "@/integrations/supabase/types";

type FamilySearch = {
  family?: string | undefined;
  section?: string | undefined;
  album?: string | undefined;
  personSearch?: string | undefined;
  person?: string | undefined;
  invite?: string | undefined;
  treeView?: string | undefined;
  focus?: string | undefined;
  treeFilter?: string | undefined;
  clanSearch?: string | undefined;
  gathering?: string | undefined;
  gatheringTab?: string | undefined;
};

export function changeFamilySearch(previous: FamilySearch, family: string, section?: string) {
  const {
    album: _album,
    personSearch: _personSearch,
    person: _person,
    focus: _focus,
    treeFilter: _treeFilter,
    clanSearch: _clanSearch,
    gathering: _gathering,
    gatheringTab: _gatheringTab,
    ...rest
  } = previous;
  return { ...rest, family, ...(section ? { section } : {}) };
}

export type TreeView = "focus" | "canvas";

/** The tree view to show: the one that was chosen, or else the Focus view on a narrow screen. */
export const treeViewFor = (chosen: string | undefined, narrowScreen: boolean): TreeView =>
  chosen === "focus" || chosen === "canvas" ? chosen : narrowScreen ? "focus" : "canvas";

/** Whom the tree shows: the whole family, or only those connected to the signed-in person. */
export type TreeFilter = "everyone" | "related" | "ancestors";

export const treeFilterFor = (chosen: string | undefined): TreeFilter =>
  chosen === "related" || chosen === "ancestors" ? chosen : "everyone";

/** Chooses how the tree is shown, whom it shows, or the person the Focus view centres on. */
export function changeTreeSearch(
  previous: FamilySearch,
  change: { view?: string; focus?: string; filter?: TreeFilter },
) {
  // Going to someone ends the search that found them.
  const { personSearch, treeFilter, ...rest } = previous;
  const filter = change.filter ?? treeFilter;
  return {
    ...rest,
    ...(personSearch && !change.focus ? { personSearch } : {}),
    ...(change.view ? { treeView: change.view } : {}),
    ...(change.focus ? { focus: change.focus } : {}),
    ...(filter && filter !== "everyone" ? { treeFilter: filter } : {}),
  };
}

/**
 * Opens one person's profile, or closes it with an empty id; optionally moves to a section. The
 * Focus view stays on whoever was opened last.
 */
export function changePersonSearch(previous: FamilySearch, person: string, section?: string) {
  const { person: _person, ...rest } = previous;
  return { ...rest, ...(person ? { person, focus: person } : {}), ...(section ? { section } : {}) };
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

/** What a photo, recording or document is called: its caption, or else its file's name. */
export const memoryTitle = (
  item: { caption: string; web_storage_path: string },
  otherwise = "A family memory",
) => item.caption || fileTitle(item.web_storage_path) || otherwise;

/** The language as browsers and screen readers know it, when it is one of the listed ones. */
export const languageTag = (code: string | null) => (code && code !== "other" ? code : undefined);

const stanzasOf = (text: string) =>
  text
    .split(/\n[^\S\n]*\n/)
    .map((stanza) => stanza.replace(/^\n+|\s+$/g, ""))
    .filter(Boolean);

/**
 * A praise verse by verse, each with its translation when there is one. When the two don't have
 * the same number of verses they can't be matched, so the whole translation goes with the whole.
 */
export function pairStanzas(words: string, translation: string) {
  const original = stanzasOf(words);
  const translated = stanzasOf(translation);
  if (translated.length && translated.length !== original.length) return [{ original, translated }];
  return original.map((stanza, index) => ({
    original: [stanza],
    translated: translated.slice(index, index + 1),
  }));
}

/** The people with these ids, in the family's own order. */
export const pickPeople = <P extends { id: string }>(people: P[], ids: (string | null)[]): P[] =>
  people.filter((person) => ids.includes(person.id));

/**
 * The memories someone belongs in: the oral histories they told or are mentioned in, and every
 * other photo, recording or document they are tagged on.
 */
export function memoriesOf<
  M extends { id: string; person_ids: string[] },
  H extends { media_id: string | null; storyteller_person_id: string | null; person_ids: string[] },
>(personId: string, { media, histories }: { media: M[]; histories: H[] }) {
  const theirs = histories.filter(
    (history) =>
      history.storyteller_person_id === personId || history.person_ids.includes(personId),
  );
  const heard = new Set(theirs.map((history) => history.media_id));
  return {
    histories: theirs,
    media: media.filter((item) => item.person_ids.includes(personId) && !heard.has(item.id)),
  };
}

/** One of the family's clans, with every way its surname has been written. */
export type Clan = Tables["clan_profiles"]["Row"] & { surname_variants: string[] };

/** A clan someone belongs to, and through which side when that is known. */
export type PersonClan = Pick<
  Tables["person_clan_affiliations"]["Row"],
  "clan_profile_id" | "affiliation_type_code"
> &
  Pick<Clan, "clan_name" | "clan_branch" | "totem" | "surname_variants">;

/** One cultural identity in the family's own words. */
export type PersonCulture = Pick<
  Tables["person_cultural_affiliations"]["Row"],
  "affiliation_label" | "language_code"
>;

/** A person together with every clan and cultural identity they have, in the order added. */
export type Person = Omit<
  Tables["persons"]["Row"],
  | "clan_name"
  | "clan_description"
  | "ethnic_group"
  | "gedcom_uid"
  | "married_surname"
  | "phone_number"
> & {
  clans: PersonClan[];
  cultures: PersonCulture[];
  gedcom_uid?: string | null;
  married_surname?: string;
  phone_number?: string;
};

/**
 * The WhatsApp chat for a phone number, or null when it is not a full number. A South African
 * number written from its 0 gets the country code; any other country's needs its own.
 */
export function toWhatsAppUrl(phone: string) {
  let digits = phone.trim().replace(/[\s().\-\u2010-\u2015]/g, "");
  if (/^0\d{9}$/.test(digits)) digits = `27${digits.slice(1)}`;
  // "+27 (0)71 000 0000" keeps the local 0 beside the country code.
  digits = digits.replace(/^\+/, "").replace(/^270(?=\d{9}$)/, "27");
  return /^[1-9]\d{9,14}$/.test(digits) ? `https://wa.me/${digits}` : null;
}

/** The link that rings a number, in the same international form as its WhatsApp chat. */
export function toCallUrl(phone: string) {
  const chat = toWhatsAppUrl(phone);
  return chat && chat.replace("https://wa.me/", "tel:+");
}

type NameParts = {
  full_name: string;
  surname?: string | null;
  married_surname?: string | null;
};

/** Remove only a trailing birth or married surname, never a surname inside a given name. */
export function getPersonGivenNames(person: NameParts) {
  let name = person.full_name.trim();
  const surnames = [person.surname, person.married_surname]
    .map((surname) => surname?.trim().toLowerCase() ?? "")
    .filter(Boolean);
  // Each surname comes off once, in whichever order they were written after the given names.
  for (let left = new Set(surnames); left.size;) {
    const ending = [...left].find((surname) => name.toLowerCase().endsWith(` ${surname}`));
    if (!ending) break;
    name = name.slice(0, -ending.length).trimEnd();
    left.delete(ending);
  }
  return name;
}

/** Complete birth name, including legacy records that already hold a surname. */
export function getPersonDisplayName(person: NameParts) {
  const name = person.full_name.trim();
  const surname = person.surname?.trim() ?? "";
  if (!surname) return name;
  const given = getPersonGivenNames(person);
  if (name.toLowerCase().endsWith(` ${surname.toLowerCase()}`))
    return `${given} ${name.slice(-surname.length)}`;
  return given.toLowerCase() === surname.toLowerCase()
    ? given
    : [given, surname].filter(Boolean).join(" ");
}

/** Search either birth or married surname without requiring adjacent words. */
export function getPersonSearchText(person: {
  full_name: string;
  surname?: string | null;
  married_surname?: string | null;
  clan_name?: string | null;
}) {
  return [person.full_name, person.surname, person.married_surname, person.clan_name]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** A clan's name, with its branch to tell apart two that share it. */
export const clanLabel = (clan: Pick<Clan, "clan_name" | "clan_branch">) =>
  clan.clan_branch ? `${clan.clan_name} (${clan.clan_branch})` : clan.clan_name;

/** The names of all of someone's clans on one line, each once. */
export const clanNamesOf = (person: Pick<Person, "clans">) =>
  [...new Set(person.clans.map((clan) => clan.clan_name))].join(" · ");

/** Lower case without accents, so a search finds a name however it is typed. */
export const foldText = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const tidyText = (text: string) => text.trim().replace(/\s+/g, " ");

/** Adds each spelling typed, separated by commas, unless the clan already has it. */
export function addSurnameVariants(variants: string[], typed: string) {
  const result = [...variants];
  for (const spelling of typed.split(/[,;\n]/).map(tidyText))
    if (spelling && !result.some((other) => other.toLowerCase() === spelling.toLowerCase()))
      result.push(spelling);
  return result;
}

/** Adds a cultural identity unless the person already has it. */
export function addCulture(cultures: PersonCulture[], added: PersonCulture): PersonCulture[] {
  const label = tidyText(added.affiliation_label);
  return !label ||
    cultures.some((other) => other.affiliation_label.toLowerCase() === label.toLowerCase())
    ? cultures
    : [...cultures, { ...added, affiliation_label: label }];
}

/** The clans whose name, branch, totem, place or any surname spelling contains what was typed. */
export function findClans(clans: Clan[], search: string): Clan[] {
  const wanted = foldText(search.trim());
  return clans.filter((clan) =>
    [
      clan.clan_name,
      clan.clan_branch,
      clan.totem,
      clan.ancestral_village,
      clan.province,
      ...clan.surname_variants,
    ].some((text) => foldText(text).includes(wanted)),
  );
}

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
  /** The partnership this child was born or raised in, when the family has said. */
  union_id?: string | null;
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
  /** Where the partnership began. */
  location?: string;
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
          location: union.location,
        })),
      );
    }),
  ];
}

export type TimelineItem<P = { id: string; full_name: string }> = {
  key: string;
  /** Empty for an event nobody can date; those come last. */
  sortDate: string;
  date: string;
  title: string;
  description: string;
  kind: string;
  location: string;
  /** Relatives tagged on an event. */
  people: P[];
};

export function buildTimeline<P extends PersonRecord>(data: {
  events: EventRecord[];
  people: P[];
}): TimelineItem<P>[] {
  const items: TimelineItem<P>[] = [];
  for (const person of data.people) {
    if (person.birth_sort_date)
      items.push({
        key: `${person.id}-birth`,
        sortDate: person.birth_sort_date,
        date: formatHeritageDate(birthOf(person)),
        title: `${getPersonDisplayName(person)} was born`,
        description: "A new name began its place in the family story.",
        kind: "Birth",
        location: person.birth_place,
        people: [],
      });
    if (person.death_sort_date)
      items.push({
        key: `${person.id}-death`,
        sortDate: person.death_sort_date,
        date: formatHeritageDate(deathOf(person)),
        title: `Remembering ${getPersonDisplayName(person)}`,
        description: "Their place in the family is remembered.",
        kind: "In remembrance",
        location: "",
        people: [],
      });
  }
  for (const event of data.events) {
    items.push({
      key: event.id,
      sortDate: event.sort_date ?? "",
      date: formatHeritageDate(eventDateOf(event)),
      title: event.title,
      description: event.description,
      kind: event.event_type,
      location: event.location,
      people: pickPeople(data.people, event.person_ids),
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
 * cannot share a row, so then only the parent links decide. Every link is read once: partners are
 * gathered into one group, and the groups are ranked from the eldest down.
 */
function generationLevels(ids: string[], parentLinks: Pair[], partnerLinks: Pair[]) {
  const known = new Set(ids);
  const inFamily = ([first, second]: Pair) =>
    first !== second && known.has(first) && known.has(second);
  const ancestry = parentLinks.filter(inFamily);
  const settle = (partners: Pair[]) => {
    const leader = new Map(ids.map((id) => [id, id]));
    const groupOf = (id: string) => {
      let top = id;
      for (let next = leader.get(top); next !== undefined && next !== top; next = leader.get(top))
        top = next;
      leader.set(id, top);
      return top;
    };
    for (const [first, second] of partners) leader.set(groupOf(first), groupOf(second));
    const below = new Map<string, string[]>();
    const waiting = new Map<string, number>();
    for (const [parent, child] of ancestry) {
      const [older, younger] = [groupOf(parent), groupOf(child)];
      if (older === younger) return null;
      const list = below.get(older);
      if (list) list.push(younger);
      else below.set(older, [younger]);
      waiting.set(younger, (waiting.get(younger) ?? 0) + 1);
    }
    const rank = new Map<string, number>();
    const ready: string[] = [];
    for (const id of ids) {
      const group = groupOf(id);
      if (rank.has(group)) continue;
      rank.set(group, 0);
      if (!waiting.get(group)) ready.push(group);
    }
    for (let at = 0; at < ready.length; at += 1) {
      const group = ready[at] ?? "";
      const level = rank.get(group) ?? 0;
      for (const younger of below.get(group) ?? []) {
        rank.set(younger, Math.max(rank.get(younger) ?? 0, level + 1));
        const left = (waiting.get(younger) ?? 1) - 1;
        waiting.set(younger, left);
        if (left === 0) ready.push(younger);
      }
    }
    const settled = ready.length === rank.size;
    if (settled) {
      // Someone who married into the family brings their parents down to the row above them.
      for (const group of [...ready].reverse()) {
        const younger = below.get(group);
        if (!younger) continue;
        const withChildren = younger.filter((other) => below.has(other));
        let nearest = Number.POSITIVE_INFINITY;
        for (const other of withChildren.length ? withChildren : younger)
          nearest = Math.min(nearest, rank.get(other) ?? 0);
        rank.set(group, nearest - 1);
      }
      const lowest = new Map<string, number>();
      for (const [group, younger] of below)
        for (const other of younger)
          if (!below.has(other))
            lowest.set(other, Math.max(lowest.get(other) ?? 0, (rank.get(group) ?? 0) + 1));
      for (const [group, level] of lowest) rank.set(group, level);
    }
    return { levels: new Map(ids.map((id) => [id, rank.get(groupOf(id)) ?? 0])), settled };
  };
  const together = settle(partnerLinks.filter(inFamily));
  if (together?.settled) return together.levels;
  return settle([])?.levels ?? new Map(ids.map((id) => [id, 0]));
}

/** The generation each person belongs to, counted from the eldest as 0. */
export function generationLevelsOf(
  people: { id: string }[],
  relationships: GenealogyLink[],
  unions: Pick<FamilyUnion, "union_partners">[] = [],
) {
  const partnerLinks = unions.flatMap(({ union_partners: [first, ...others] }) =>
    first ? others.map((other): Pair => [first.person_id, other.person_id]) : [],
  );
  return generationLevels(
    [...new Set(people.map((person) => person.id))],
    parentEnds(relationships),
    partnerLinks,
  );
}

/** How many generations lie below the oldest one; partners belong to the same generation. */
export function getGenerationDepth(
  people: { id: string }[],
  relationships: GenealogyLink[],
  unions: Pick<FamilyUnion, "union_partners">[] = [],
) {
  return Math.max(0, ...generationLevelsOf(people, relationships, unions).values());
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

const wordsOf = (text: string) => foldText(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** The three-letter pieces the database's name search also compares. */
const trigramsOf = (word: string) =>
  Array.from({ length: word.length + 1 }, (_, at) => `  ${word} `.slice(at, at + 3));

const surnameAndAll = (person: NamedPerson) => {
  const surnames: string[] = wordsOf(person.surname);
  return { surnames, words: [...new Set([...wordsOf(person.full_name), ...surnames])] };
};

/** Prepares a family's names once, so a whole imported tree can be compared with them quickly. */
export function similarPeopleFinder<T extends NamedPerson>(people: T[]) {
  const known = people.map((person) => ({ person, ...surnameAndAll(person) }));
  const pieceCache = new Map<string, string[]>();
  const piecesOf = (words: string[]) =>
    new Set(
      words.flatMap((word) => {
        const pieces = pieceCache.get(word) ?? trigramsOf(word);
        pieceCache.set(word, pieces);
        return pieces;
      }),
    );
  return (added: NamedPerson, eligible: (person: T) => boolean = () => true): T[] => {
    if (!wordsOf(added.full_name).length) return [];
    const { words: addedWords, surnames: addedSurnames } = surnameAndAll(added);
    let whole: Set<string> | undefined;
    return known
      .filter(({ person, words, surnames }) => {
        if (!eligible(person)) return false;
        // Relatives share a surname, so on its own that says nothing about being the same person.
        const given = (own: string[], other: string[]) =>
          own.filter(
            (word) =>
              !((addedSurnames.includes(word) || surnames.includes(word)) && other.includes(word)),
          );
        const [first, second] = [given(addedWords, words), given(words, addedWords)];
        const [shorter, longer] =
          addedWords.length <= words.length ? [addedWords, words] : [words, addedWords];
        if (shorter.every((word) => longer.includes(word)))
          return first.some((word) => second.includes(word)) || shorter.length === longer.length;
        const pieces =
          first.length === addedWords.length ? (whole ??= piecesOf(addedWords)) : piecesOf(first);
        const others = piecesOf(second);
        let common = 0;
        for (const piece of others) if (pieces.has(piece)) common++;
        return common / (pieces.size + others.size - common) > 0.4;
      })
      .map(({ person }) => person);
  };
}

/** People already in the family whose name matches or closely resembles the one being added. */
export const findSimilarPeople = <T extends NamedPerson>(added: NamedPerson, people: T[]): T[] =>
  similarPeopleFinder(people)(added);

/**
 * How someone is related, for relatives their name and birth year do not identify: names often
 * repeat between grandparents, cousins and grandchildren.
 */
export function relationHints(
  people: (Pick<Person, "id" | "full_name" | "birth_year"> & Partial<Pick<Person, "surname">>)[],
  parentLinks: ParentLink[],
): Map<string, string> {
  const nameKey = (name: string) => foldText(name.trim()).replace(/\s+/g, " ");
  const nameOf = new Map(people.map((person) => [person.id, getPersonDisplayName(person)]));
  const timesUsed = new Map<string, number>();
  for (const person of people) {
    const key = nameKey(getPersonDisplayName(person));
    timesUsed.set(key, (timesUsed.get(key) ?? 0) + 1);
  }
  const parents = new Map<string, string[]>(),
    children = new Map<string, string[]>();
  for (const { parent_person_id: parent, child_person_id: child } of parentLinks) {
    const [parentName, childName] = [nameOf.get(parent), nameOf.get(child)];
    if (!parentName || !childName) continue;
    parents.set(child, [...(parents.get(child) ?? []), parentName]);
    children.set(parent, [...(children.get(parent) ?? []), childName]);
  }
  const hints = new Map<string, string>();
  for (const person of people) {
    const { id, birth_year } = person;
    if (birth_year != null && timesUsed.get(nameKey(getPersonDisplayName(person))) === 1) continue;
    const [above, below] = [parents.get(id), children.get(id)];
    if (above) hints.set(id, `child of ${above.slice(0, 2).join(" and ")}`);
    else if (below) hints.set(id, `parent of ${below.slice(0, 2).join(" and ")}`);
  }
  return hints;
}

/** One line for a list of people to choose from: the name, birth year and any relation hint. */
export function describeChoice(
  person: Pick<Person, "full_name"> &
    Partial<Pick<Person, "birth_year" | "birth_precision_code" | "surname">>,
  hint = "",
) {
  const precision = person.birth_precision_code ?? "year";
  const born = formatHeritageDate({
    year: person.birth_year ?? null,
    month: null,
    day: null,
    precision: precision === "circa" || precision === "decade" ? precision : "year",
  });
  return [getPersonDisplayName(person), born && `born ${born}`, hint].filter(Boolean).join(" · ");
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

/** Concise canvas dates; never turn an approximate year into an exact one. */
export function describeLifeYears(person: LifeDates) {
  const shortYear = (date: HeritageDate) =>
    formatHeritageDate({
      ...date,
      precision: ["circa", "decade", "unknown"].includes(date.precision) ? date.precision : "year",
    });
  const born = shortYear(birthOf(person));
  const died = shortYear(deathOf(person));
  return born && died ? `${born} – ${died}` : born ? `b. ${born}` : died ? `d. ${died}` : "";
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

/** How one relative on a path is connected to the relative before them. */
export type KinshipStep = {
  personId: string;
  relation: "parent" | "child" | "sibling" | "spouse";
  /** What a plain word such as "father" or "wife" would leave out; empty when nothing. */
  kind: "" | "half" | "step" | "foster" | "guardian" | "former" | "unmarried";
};

/** Connections further apart than this say little about how two people are related. */
export const MAX_KINSHIP_STEPS = 12;

const raisedBy = (code: string | undefined): KinshipStep["kind"] =>
  code === "step" || code === "foster" || code === "guardian" ? code : "";

/** Parent links and partnerships between people on the tree, whichever way they were saved. */
function readKinLinks(relationships: GenealogyLink[], known?: Set<string>) {
  const parentsOf = new Map<string, Map<string, KinshipStep["kind"]>>();
  const childrenOf = new Map<string, Map<string, KinshipStep["kind"]>>();
  const partnersOf = new Map<string, Map<string, KinshipStep["kind"]>>();
  const biologicalParentsOf = new Map<string, Set<string>>();
  const note = (
    lists: Map<string, Map<string, KinshipStep["kind"]>>,
    from: string,
    to: string,
    kind: KinshipStep["kind"],
  ) => {
    const list = lists.get(from) ?? new Map<string, KinshipStep["kind"]>();
    // Of two links between the same people, the plain one says most: a couple who married again
    // are husband and wife, not former partners.
    if (list.get(to) !== "") list.set(to, kind);
    lists.set(from, list);
  };
  for (const link of relationships) {
    const isParentLink = "parent_person_id" in link;
    const from = isParentLink ? link.parent_person_id : link.person_id;
    const to = isParentLink ? link.child_person_id : link.related_person_id;
    if (from === to || (known && !(known.has(from) && known.has(to)))) continue;
    if (isParentLink || link.relationship_type === "parent") {
      const code = isParentLink
        ? link.parentage_type_code
        : (link as LinkEnds & Partial<FamilyLink>).subtype;
      note(childrenOf, from, to, raisedBy(code));
      note(parentsOf, to, from, raisedBy(code));
      if (!code || code === "biological")
        biologicalParentsOf.set(to, (biologicalParentsOf.get(to) ?? new Set()).add(from));
    } else if (link.relationship_type === "spouse") {
      const { status, subtype } = link as LinkEnds & Partial<FamilyLink>;
      const kind =
        status === "former" ? "former" : subtype === "unmarried_partner" ? "unmarried" : "";
      note(partnersOf, from, to, kind);
      note(partnersOf, to, from, kind);
    }
  }
  return { parentsOf, childrenOf, partnersOf, biologicalParentsOf };
}
type KinLinks = ReturnType<typeof readKinLinks>;

/** Everyone who shares a parent, called half only when both people's parents show it. */
function siblingsWithKind({ parentsOf, childrenOf, biologicalParentsOf }: KinLinks, id: string) {
  const siblings = new Map<string, KinshipStep["kind"]>();
  for (const [parent, ownKind] of parentsOf.get(id) ?? [])
    for (const [sibling, theirKind] of childrenOf.get(parent) ?? [])
      if (sibling !== id && siblings.get(sibling) !== "")
        siblings.set(sibling, ownKind || theirKind);
  const own = biologicalParentsOf.get(id) ?? new Set<string>();
  for (const [sibling, kind] of siblings) {
    const other = biologicalParentsOf.get(sibling) ?? new Set<string>();
    const shared = [...own].filter((parent) => other.has(parent)).length;
    if (!kind && shared === 1 && own.size >= 2 && other.size >= 2) siblings.set(sibling, "half");
  }
  return siblings;
}

/**
 * The fewest steps from one person to another through parents, children, siblings and partners, or
 * null when there is no way within `MAX_KINSHIP_STEPS`. Between equally short ways it takes the one
 * through blood relatives before one through a marriage. Someone's path to themselves is empty.
 */
export function findRelationshipPath(
  fromPersonId: string,
  toPersonId: string,
  people: { id: string }[],
  relationships: GenealogyLink[],
): KinshipStep[] | null {
  const known = new Set(people.map((person) => person.id));
  if (!known.has(fromPersonId) || !known.has(toPersonId)) return null;
  const links = readKinLinks(relationships, known);
  type Reached = { step: KinshipStep | null; from: string; cost: number };
  const reached = new Map<string, Reached>([[fromPersonId, { step: null, from: "", cost: 0 }]]);
  let edge = [fromPersonId];
  for (let steps = 0; edge.length && !reached.has(toPersonId); steps++) {
    if (steps === MAX_KINSHIP_STEPS) return null;
    const next = new Map<string, Reached>();
    for (const from of edge) {
      const cost = reached.get(from)?.cost ?? 0;
      const cameBy = reached.get(from)?.step?.relation;
      for (const [relation, relatives] of [
        ["parent", links.parentsOf.get(from)],
        ["sibling", siblingsWithKind(links, from)],
        ["child", links.childrenOf.get(from)],
        ["spouse", links.partnersOf.get(from)],
      ] as const)
        for (const [personId, kind] of relatives ?? []) {
          if (reached.has(personId)) continue;
          // Someone's brother's mother or child's sister is only as close as a marriage would say.
          const turnsBack =
            (relation === "parent" && (cameBy === "sibling" || cameBy === "child")) ||
            (relation === "sibling" && (cameBy === "sibling" || cameBy === "child"));
          const total =
            cost +
            (turnsBack ? 4 : relation === "spouse" ? 2 : 0) +
            (kind && kind !== "half" ? 1 : 0);
          if (total < (next.get(personId)?.cost ?? Infinity))
            next.set(personId, { step: { personId, relation, kind }, from, cost: total });
        }
    }
    for (const [personId, way] of next) reached.set(personId, way);
    edge = [...next.keys()];
  }
  const path: KinshipStep[] = [];
  for (let at = reached.get(toPersonId); at?.step; at = reached.get(at.from)) path.unshift(at.step);
  return reached.has(toPersonId) ? path : null;
}

const byGender = (gender: string, male: string, female: string, neutral: string) =>
  gender === "male" ? male : gender === "female" ? female : neutral;

/** The word for one step, such as "father", "stepdaughter", "half-brother" or "former wife". */
export function kinshipStepWord({ relation, kind }: KinshipStep, gender: string) {
  if (relation === "spouse") {
    if (kind === "unmarried") return "partner";
    const word = byGender(gender, "husband", "wife", "partner");
    return kind === "former" ? `former ${word}` : word;
  }
  if (relation === "parent" && kind === "guardian") return "guardian";
  const word = relationWord(
    relation === "parent" ? "parents" : relation === "child" ? "children" : "siblings",
    gender,
  ).toLowerCase();
  if (kind === "step") return `step${word}`;
  if (kind === "foster") return `foster ${word}`;
  if (kind === "guardian") return relation === "child" ? "ward" : `foster ${word}`;
  return kind === "half" ? `half-${word}` : word;
}

/** "great-", "great-great-" and so on; past three, counting is easier to read than repeating. */
const greats = (count: number) => (count > 3 ? `${count}× great-` : "great-".repeat(count));
const ordinal = (count: number) =>
  ["first", "second", "third", "fourth", "fifth", "sixth"][count - 1] ?? `${count}th`;

/** What a blood relative is called, from how far up and then down the family they are. */
function bloodWord(pattern: string, gender: string) {
  const [, up = "", sideways = "", down = ""] = pattern.match(/^(P*)(B?)(C*)$/) ?? [];
  if (!up && !sideways && !down) return "";
  if (!sideways) {
    if (up && down) return "";
    const generations = up.length + down.length;
    const [male, female, neutral] = up
      ? ["father", "mother", "parent"]
      : ["son", "daughter", "child"];
    const word = byGender(gender, male, female, neutral);
    return generations === 1 ? word : `${greats(generations - 2)}grand${word}`;
  }
  if (!up && !down) return byGender(gender, "brother", "sister", "sibling");
  if (!down) return greats(up.length - 1) + byGender(gender, "uncle", "aunt", "uncle or aunt");
  if (!up) return greats(down.length - 1) + byGender(gender, "nephew", "niece", "nephew or niece");
  const removed = Math.abs(up.length - down.length);
  return `${ordinal(Math.min(up.length, down.length))} cousin${
    removed ? ` ${["once", "twice"][removed - 1] ?? `${removed} times`} removed` : ""
  }`;
}

/** Relatives by marriage who have a name of their own; the marriages must be plain ones. */
function marriageWord(pattern: string, gender: string) {
  const inLaw = /^SP{1,2}$/.test(pattern)
    ? bloodWord(pattern.slice(1), gender)
    : pattern === "CS"
      ? byGender(gender, "son", "daughter", "child")
      : /^(SB|BS|SBS)$/.test(pattern)
        ? byGender(gender, "brother", "sister", "sibling")
        : "";
  if (inLaw) return `${inLaw}-in-law`;
  if (pattern === "PBS") return bloodWord("PB", gender);
  return pattern === "SBC" ? bloodWord("BC", gender) : "";
}

type KinshipPerson = { id: string; gender: string };

/**
 * How someone is related to `fromPersonId`, in words addressed to that person, with the relatives
 * who connect them. Null when the tree does not connect them closely enough to say.
 */
export function describeKinship(
  fromPersonId: string,
  toPersonId: string,
  people: KinshipPerson[],
  relationships: GenealogyLink[],
): { label: string; path: KinshipStep[]; distant: boolean } | null {
  const path = findRelationshipPath(fromPersonId, toPersonId, people, relationships);
  if (!path) return null;
  const genders = new Map(people.map((person) => [person.id, person.gender]));
  const genderOf = (step: KinshipStep | undefined) => genders.get(step?.personId ?? "") ?? "";
  const wordOf = (step: KinshipStep) => kinshipStepWord(step, genderOf(step));
  const [first] = path;
  const last = path.at(-1);
  if (!first || !last) return { label: "You", path, distant: false };
  const called = (words: string) => ({ label: `Your ${words}`, path, distant: false });
  if (path.length === 1) return called(wordOf(first));

  const letters = { parent: "P", child: "C", sibling: "B", spouse: "S" };
  const patternOf = (steps: KinshipStep[]) => steps.map((step) => letters[step.relation]).join("");
  const pattern = patternOf(path);
  // A longer relation through a step, foster or guardian link says so instead of claiming blood.
  const through = path.find((step) => ["step", "foster", "guardian"].includes(step.kind))?.kind;
  const note = !through
    ? ""
    : through === "guardian"
      ? " (through a guardian)"
      : ` (${through} family)`;
  const blood = bloodWord(pattern, genderOf(last));
  if (blood) {
    const side =
      pattern === "PP" ? grandparentSide(fromPersonId, toPersonId, relationships, genders) : "";
    return called(side + blood + note);
  }
  const plainMarriages = path.every((step) => step.relation !== "spouse" || !step.kind);
  const byMarriage = plainMarriages ? marriageWord(pattern, genderOf(last)) : "";
  if (byMarriage) return called(byMarriage + note);
  if (path.length === 2) return called(`${wordOf(first)}’s ${wordOf(last)}`);
  // One marriage at either end of a blood relation: "your aunt’s former husband".
  const beforeLast = bloodWord(patternOf(path.slice(0, -1)), genderOf(path.at(-2)));
  if (last.relation === "spouse" && beforeLast) {
    const partner = wordOf(last);
    // "Your first cousin once removed’s wife" is hard to follow.
    return beforeLast.endsWith("removed")
      ? {
          ...called(""),
          label: `${partner[0]?.toUpperCase()}${partner.slice(1)} of your ${beforeLast}${note}`,
        }
      : called(`${beforeLast}’s ${partner}${note}`);
  }
  const afterFirst = bloodWord(patternOf(path.slice(1)), genderOf(last));
  if (first.relation === "spouse" && afterFirst)
    return called(`${wordOf(first)}’s ${afterFirst}${note}`);
  return { label: `Relative (${path.length} steps away)`, path, distant: true };
}

/** "paternal " or "maternal ", unless the grandparent is on both sides or the parent's gender is not known. */
function grandparentSide(
  personId: string,
  grandparentId: string,
  relationships: GenealogyLink[],
  genders: Map<string, string>,
) {
  const { parentsOf, childrenOf } = readKinLinks(relationships);
  const children = childrenOf.get(grandparentId);
  const between = [...(parentsOf.get(personId)?.keys() ?? [])].filter((id) => children?.has(id));
  const sides = new Set(between.map((id) => genders.get(id)));
  if (sides.size !== 1) return "";
  return sides.has("male") ? "paternal " : sides.has("female") ? "maternal " : "";
}

/**
 * Someone's parents, grandparents and so on, with how many generations up each one is. Adoptive
 * parents are family like any other; step, foster and guardian links are not a line of descent.
 */
export function ancestorGenerations(personId: string, relationships: GenealogyLink[]) {
  const { parentsOf } = readKinLinks(relationships);
  const generations = new Map<string, number>();
  let children = [personId];
  for (let generation = 1; children.length; generation++) {
    const parents = new Set<string>();
    for (const child of children)
      for (const [parent, kind] of parentsOf.get(child) ?? [])
        if (!kind && parent !== personId && !generations.has(parent)) parents.add(parent);
    for (const parent of parents) generations.set(parent, generation);
    children = [...parents];
  }
  return generations;
}

/** Everyone someone descends from, without the person themselves. */
export const getAncestorIds = (personId: string, relationships: GenealogyLink[]) =>
  new Set(ancestorGenerations(personId, relationships).keys());

/** Everyone any chain of family links reaches from someone, by blood or marriage, and themselves. */
export function getRelatedComponentIds(personId: string, relationships: GenealogyLink[]) {
  const { parentsOf, childrenOf, partnersOf } = readKinLinks(relationships);
  const related = new Set([personId]);
  // A set visits what is added while it is being read.
  for (const id of related)
    for (const lists of [parentsOf, childrenOf, partnersOf])
      for (const [other] of lists.get(id) ?? []) related.add(other);
  return related;
}

export type Kinship = {
  label: string;
  /** Everyone between the signed-in person and this one, who comes last. */
  path: KinshipStep[];
  fromId: string;
  /** The label alone says little, so the path is shown straight away. */
  distant: boolean;
};

/** How someone is related to the signed-in person; nothing for themselves or before they are linked. */
export function findKinship(
  myPersonId: string | null,
  personId: string,
  people: Person[],
  relationships: FamilyLink[],
): Kinship | undefined {
  if (!myPersonId || myPersonId === personId || !people.some((person) => person.id === myPersonId))
    return undefined;
  const found = describeKinship(myPersonId, personId, people, relationships);
  if (found) return { ...found, fromId: myPersonId };
  const label = getRelatedComponentIds(myPersonId, relationships).has(personId)
    ? "A very distant relative"
    : "Not connected to you on the tree yet";
  return { label, path: [], fromId: myPersonId, distant: false };
}

/** The part of a family that holds only the people given, for a tree that leaves the others out. */
export function familyOf<P extends { id: string }, L extends ParentLink, U extends TreeUnion>(
  ids: ReadonlySet<string>,
  family: { people: P[]; parentLinks: L[]; unions: U[] },
) {
  return {
    people: family.people.filter((person) => ids.has(person.id)),
    parentLinks: family.parentLinks.filter(
      (link) => ids.has(link.parent_person_id) && ids.has(link.child_person_id),
    ),
    // Someone's partnership with a person who is left out would look like an unnamed partner.
    unions: family.unions.filter((union) =>
      union.union_partners.every((partner) => ids.has(partner.person_id)),
    ),
  };
}

export const TREE_COLUMN_WIDTH = 210;
export const TREE_ROW_HEIGHT = 150;
export const TREE_CARD_WIDTH = 168;
export const TREE_CARD_HEIGHT = 84;

type TreeUnion = { id: string; union_partners: { person_id: string }[] };

/** Who is connected to whom, worked out once so nothing has to search the saved links again. */
export type FamilyGraph<U extends TreeUnion = TreeUnion> = {
  known: Set<string>;
  parentsOf: Map<string, string[]>;
  childrenOf: Map<string, string[]>;
  partnersOf: Map<string, string[]>;
  /** The partnerships each person is in, in the order they were saved. */
  unionsOf: Map<string, U[]>;
  /** The partners of each partnership who are in this family. */
  partnersIn: Map<string, string[]>;
  /** The partnership a parent's link to a child belongs to; see `linkKey`. */
  unionOfLink: Map<string, string>;
};

const linkKey = (parentId: string, childId: string) => `${parentId}>${childId}`;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
function addTo<K, T>(lists: Map<K, T[]>, key: K, value: T) {
  const list = lists.get(key);
  if (!list) lists.set(key, [value]);
  else if (!list.includes(value)) list.push(value);
}

/**
 * Reads every parent link and partnership once. A child belongs to a partnership when their parent
 * link names it, or when two of their recorded parents are partners; a missing parent is never
 * filled in.
 */
export function buildFamilyGraph<U extends TreeUnion>(
  people: { id: string }[],
  parentLinks: ParentLink[],
  unions: U[],
): FamilyGraph<U> {
  const known = new Set(people.map((person) => person.id));
  const parentsOf = new Map<string, string[]>();
  const childrenOf = new Map<string, string[]>();
  const partnersOf = new Map<string, string[]>();
  const unionsOf = new Map<string, U[]>();
  const partnersIn = new Map<string, string[]>();
  const unionOfLink = new Map<string, string>();
  const links = parentLinks.filter(
    (link) =>
      link.parent_person_id !== link.child_person_id &&
      known.has(link.parent_person_id) &&
      known.has(link.child_person_id),
  );
  for (const link of links) {
    addTo(parentsOf, link.child_person_id, link.parent_person_id);
    addTo(childrenOf, link.parent_person_id, link.child_person_id);
  }
  for (const union of unions) {
    const partners = [...new Set(union.union_partners.map((partner) => partner.person_id))].filter(
      (id) => known.has(id),
    );
    partnersIn.set(union.id, partners);
    for (const partner of partners) {
      addTo(unionsOf, partner, union);
      for (const other of partners) if (other !== partner) addTo(partnersOf, partner, other);
    }
  }
  for (const link of links) {
    const { parent_person_id: parent, child_person_id: child } = link;
    const named = link.union_id ? partnersIn.get(link.union_id) : undefined;
    const otherParents = parentsOf.get(child) ?? [];
    const union = named?.includes(parent)
      ? link.union_id
      : (unionsOf.get(parent) ?? []).find((candidate) =>
          (partnersIn.get(candidate.id) ?? []).some(
            (partner) => partner !== parent && otherParents.includes(partner),
          ),
        )?.id;
    if (union) unionOfLink.set(linkKey(parent, child), union);
  }
  return { known, parentsOf, childrenOf, partnersOf, unionsOf, partnersIn, unionOfLink };
}

/** Everyone who shares a parent with this person. */
export function siblingsIn(graph: FamilyGraph, personId: string) {
  const siblings = new Set<string>();
  for (const parent of graph.parentsOf.get(personId) ?? [])
    for (const child of graph.childrenOf.get(parent) ?? [])
      if (child !== personId) siblings.add(child);
  return [...siblings];
}

/** A person with their parents, partners and children. */
export const closeFamily = (graph: FamilyGraph, personId: string) => [
  personId,
  ...(graph.parentsOf.get(personId) ?? []),
  ...(graph.partnersOf.get(personId) ?? []),
  ...(graph.childrenOf.get(personId) ?? []),
];

/**
 * One person's family for the Focus view: their parents, each partnership with the children who
 * belong to it, and the children no partnership is recorded for.
 */
export function focusFamily<U extends TreeUnion>(graph: FamilyGraph<U>, personId: string) {
  const childrenIn = new Map<string, string[]>();
  const otherChildren: string[] = [];
  for (const child of graph.childrenOf.get(personId) ?? []) {
    const unionId = graph.unionOfLink.get(linkKey(personId, child));
    if (unionId) addTo(childrenIn, unionId, child);
    else otherChildren.push(child);
  }
  return {
    parents: graph.parentsOf.get(personId) ?? [],
    unions: (graph.unionsOf.get(personId) ?? []).map((union) => ({
      union,
      partners: (graph.partnersIn.get(union.id) ?? []).filter((id) => id !== personId),
      children: childrenIn.get(union.id) ?? [],
    })),
    otherChildren,
  };
}

type Point = { x: number; y: number };

/** The mark a partnership is drawn as; `x` and `y` are its centre. */
export type TreeJunction<U extends TreeUnion = TreeUnion> = Point & {
  id: string;
  /** More than one when the same partners came together again. */
  unions: U[];
  /** The partners it joins, from left to right. */
  partners: string[];
  level: number;
};

/** A line on the tree, drawn through `points`. */
export type TreeLine = {
  id: string;
  /** "apart" joins partners whose generations differ, so they cannot stand side by side. */
  kind: "partner" | "apart" | "child";
  from: string;
  to: string;
  points: Point[];
};

/** Everyone in an order that keeps families joined by marriage next to each other. */
function discoveryOrder(ids: string[], graph: FamilyGraph) {
  const order = new Map<string, number>();
  for (const first of ids) {
    const waiting = [first];
    while (waiting.length) {
      const id = waiting.pop();
      if (id === undefined || order.has(id)) continue;
      order.set(id, order.size);
      const next = [graph.partnersOf, graph.parentsOf, graph.childrenOf].flatMap(
        (lists) => lists.get(id) ?? [],
      );
      waiting.push(...next.reverse());
    }
  }
  return order;
}

/** Moves things that are too close apart, each as near as possible to where it wants to be. */
function spreadOut(items: { wanted: number; width: number; weight: number }[]) {
  const pools: { total: number; weight: number; count: number }[] = [];
  let offset = 0;
  for (const item of items) {
    let pool = { total: (item.wanted - offset) * item.weight, weight: item.weight, count: 1 };
    for (
      let last = pools.at(-1);
      last && last.total / last.weight > pool.total / pool.weight;
      last = pools.at(-1)
    ) {
      pool = {
        total: pool.total + last.total,
        weight: pool.weight + last.weight,
        count: pool.count + last.count,
      };
      pools.pop();
    }
    pools.push(pool);
    offset += item.width;
  }
  const shifts = pools.flatMap((pool) =>
    Array.from({ length: pool.count }, () => pool.total / pool.weight),
  );
  offset = 0;
  return items.map((item, index) => {
    const start = (shifts[index] ?? 0) + offset;
    offset += item.width;
    return start;
  });
}

/** Partners who stand together in one row, from left to right. */
type TreeBlock = {
  line: string[];
  /** Where in the line the person with the most partners stands. */
  hub: number;
  /** The people in the line whose parents are on the tree, and what they hang from. */
  held: { index: number; x: number; key: string }[];
  /** What everyone held hangs from, when that is one and the same. */
  key: string | undefined;
  /** The family they stand with, and on which side of it when they join two families. */
  home: { x: number; key: string } | undefined;
  side: -1 | 0 | 1;
  order: number;
};

/**
 * Places every person and partnership on the tree. Children sit one row below their parents,
 * centred beneath the partnership they belong to. Partners stand side by side with their
 * partnership in the space between them, so each partnership's children branch from it alone.
 */
export function arrangeFamilyTree<U extends TreeUnion>(
  people: { id: string }[],
  parentLinks: ParentLink[],
  unions: U[],
) {
  const graph = buildFamilyGraph(people, parentLinks, unions);
  const ids = [...graph.known];
  const ancestry: Pair[] = [];
  for (const [child, parents] of graph.parentsOf)
    for (const parent of parents) ancestry.push([parent, child]);
  const couples: Pair[] = [];
  for (const [first, ...others] of graph.partnersIn.values())
    if (first) for (const other of others) couples.push([first, other]);
  const levels = generationLevels(ids, ancestry, couples);
  const levelOf = (id: string) => levels.get(id) ?? 0;
  const discovered = discoveryOrder(ids, graph);
  const listed = new Map(ids.map((id, index) => [id, index]));

  const rows: string[][] = [];
  for (const id of ids) (rows[levelOf(id)] ??= []).push(id);
  /** The horizontal centre of every card and partnership placed so far. */
  const centre = new Map<string, number>();
  const centreOf = (id: string) => centre.get(id) ?? 0;
  /** The centres of the cards in each row, from left to right. */
  const rowCentres: number[][] = [];
  const junctions: TreeJunction<U>[] = [];
  const junctionOf = new Map<string, TreeJunction<U>>();
  const lines: TreeLine[] = [];

  // What a child hangs from: the partnership they belong to, or else each parent directly.
  const sourcesOf = (child: string) => {
    const sources: string[] = [];
    for (const parent of graph.parentsOf.get(child) ?? []) {
      const junction = junctionOf.get(graph.unionOfLink.get(linkKey(parent, child)) ?? "");
      const source = junction && junction.level < levelOf(child) ? junction.id : parent;
      if (!sources.includes(source)) sources.push(source);
    }
    return sources;
  };

  rows.forEach((row, level) => {
    const top = level * TREE_ROW_HEIGHT;
    const middle = top + TREE_CARD_HEIGHT / 2;

    // Which partnerships are on this row, and who should stand next to whom.
    const couplesHere = new Map<string, { unions: U[]; partners: string[] }>();
    const beside = new Map<string, string[]>();
    const seen = new Set<string>();
    for (const id of row)
      for (const union of graph.unionsOf.get(id) ?? []) {
        if (seen.has(union.id)) continue;
        seen.add(union.id);
        const partners = (graph.partnersIn.get(union.id) ?? []).filter(
          (partner) => levelOf(partner) === level,
        );
        const [first, ...others] = partners;
        if (!first || !others.length) continue;
        const pair = [...partners].sort().join("+");
        const again = couplesHere.get(pair);
        if (again) again.unions.push(union);
        else couplesHere.set(pair, { unions: [union], partners });
        for (const other of others) {
          addTo(beside, first, other);
          addTo(beside, other, first);
        }
      }

    const familySize = new Map<string, number>();
    for (const id of row) {
      const key = sourcesOf(id).join("+");
      familySize.set(key, (familySize.get(key) ?? 0) + 1);
    }

    const lined = new Set<string>();
    const blocks: TreeBlock[] = [];
    for (const start of row) {
      if (lined.has(start)) continue;
      const members = [start];
      const reached = new Set(members);
      for (let at = 0; at < members.length; at += 1)
        for (const partner of beside.get(members[at] ?? "") ?? [])
          if (!reached.has(partner)) {
            reached.add(partner);
            members.push(partner);
          }
      const hub = members.reduce((most, id) =>
        (beside.get(id)?.length ?? 0) > (beside.get(most)?.length ?? 0) ? id : most,
      );
      // Partners go to the right and left of the hub in turn, taking their own partners along.
      const line = [hub];
      lined.add(hub);
      const extend = (person: string, side: -1 | 0 | 1) => {
        let turn = 0;
        for (const partner of beside.get(person) ?? []) {
          if (lined.has(partner)) continue;
          lined.add(partner);
          const direction = side || (turn % 2 === 0 ? 1 : -1);
          turn += 1;
          if (direction === 1) line.push(partner);
          else line.unshift(partner);
          extend(partner, direction);
        }
      };
      extend(hub, 0);
      const heldBy = () =>
        line.flatMap((id, index) => {
          const sources = sourcesOf(id);
          return sources.length
            ? [{ index, x: mean(sources.map(centreOf)), key: sources.join("+") }]
            : [];
        });
      let held = heldBy();
      // Each partner stands on the side their own parents are on.
      if ((held[0]?.x ?? 0) > (held.at(-1)?.x ?? 0)) {
        line.reverse();
        held = heldBy();
      }
      const [first, last] = [held[0], held.at(-1)];
      const shared = first && held.every((item) => item.key === first.key) ? first : undefined;
      // Partners from two families stand at the end of the larger one, beside the other, so
      // brothers and sisters are never parted by somebody else's children.
      const joinsLast =
        !shared && (familySize.get(last?.key ?? "") ?? 0) > (familySize.get(first?.key ?? "") ?? 0);
      const home = joinsLast ? last : first;
      blocks.push({
        line,
        hub: line.indexOf(hub),
        held,
        key: shared?.key,
        home,
        side: shared || !home ? 0 : joinsLast ? -1 : 1,
        order: home ? (listed.get(line[home.index] ?? "") ?? 0) : (discovered.get(hub) ?? 0),
      });
    }
    const placeOf = ({ home }: TreeBlock) => home?.x ?? Number.MAX_VALUE;
    blocks.sort(
      (a, b) =>
        placeOf(a) - placeOf(b) ||
        (a.home?.key ?? "").localeCompare(b.home?.key ?? "") ||
        a.side - b.side ||
        a.order - b.order,
    );

    // Brothers and sisters are placed as one group, centred beneath the parents they share.
    const groups: { blocks: TreeBlock[]; wanted: number; width: number; weight: number }[] = [];
    for (const block of blocks) {
      const width = block.line.length * TREE_COLUMN_WIDTH;
      const last = groups.at(-1);
      const joins = last && block.key !== undefined && last.blocks[0]?.key === block.key;
      const group = joins ? last : { blocks: [], wanted: 0, width: 0, weight: 0 };
      if (!joins) groups.push(group);
      for (const { index, x } of block.held) {
        const start = x - group.width - index * TREE_COLUMN_WIDTH;
        group.wanted = (group.wanted * group.weight + start) / (group.weight + 1);
        group.weight += 1;
      }
      group.blocks.push(block);
      group.width += width;
    }
    const starts = spreadOut(groups.filter((group) => group.weight > 0));
    let nextFree = 0;
    groups.forEach((group, index) => {
      let x = starts[index] ?? nextFree;
      for (const block of group.blocks)
        for (const id of block.line) {
          centre.set(id, x);
          x += TREE_COLUMN_WIDTH;
        }
      nextFree = x;
    });
    rowCentres[level] = blocks.flatMap((block) => block.line.map(centreOf));

    const spot = new Map<string, { block: TreeBlock; index: number }>();
    for (const block of blocks) block.line.forEach((id, index) => spot.set(id, { block, index }));
    const takenGaps = new Set<string>();
    for (const { unions: joined, partners } of couplesHere.values()) {
      const sorted = [...partners].sort((a, b) => centreOf(a) - centreOf(b));
      const [left, right] = [sorted[0] ?? "", sorted.at(-1) ?? ""];
      const [from, to] = [spot.get(left), spot.get(right)];
      if (!from || !to) continue;
      const { hub } = from.block;
      const leftIsOuter = Math.abs(from.index - hub) > Math.abs(to.index - hub);
      const [outer, inner] = leftIsOuter ? [left, right] : [right, left];
      const towardsInner = leftIsOuter ? 1 : -1;
      // The space beside the outer partner, which no other partnership of theirs needs.
      const gap = leftIsOuter ? left : (from.block.line[to.index - 1] ?? left);
      const inGap = sorted.length === 2 && !takenGaps.has(gap);
      const junction: TreeJunction<U> = {
        id: `union:${joined[0]?.id}`,
        unions: joined,
        partners: sorted,
        level,
        x: centreOf(outer) + (towardsInner * TREE_COLUMN_WIDTH) / 2 + (inGap ? 0 : 24),
        y: inGap ? middle : top + TREE_CARD_HEIGHT + 14,
      };
      const { x, y } = junction;
      junctions.push(junction);
      for (const union of joined) junctionOf.set(union.id, junction);
      centre.set(junction.id, x);
      const join = (partner: string, points: Point[]) =>
        lines.push({
          id: `${junction.id}:${partner}`,
          kind: "partner",
          from: partner,
          to: junction.id,
          points: [...points, { x, y }],
        });
      if (!inGap) {
        for (const partner of sorted)
          join(partner, [
            { x: centreOf(partner), y: top + TREE_CARD_HEIGHT },
            { x: centreOf(partner), y },
          ]);
        continue;
      }
      takenGaps.add(gap);
      join(outer, [{ x: centreOf(outer) + (towardsInner * TREE_CARD_WIDTH) / 2, y }]);
      const edge = centreOf(inner) - (towardsInner * TREE_CARD_WIDTH) / 2;
      const between = to.index - from.index - 1;
      if (!between) join(inner, [{ x: edge, y }]);
      else {
        // Passes over the partners who stand in between, leaving their children's lines clear.
        const step = Math.min(between - 1, 3);
        const riser = edge - towardsInner * (30 - 7 * step);
        const leaves = y - 28 - 14 * step;
        const over = top - 10 - 8 * step;
        join(inner, [
          { x: edge, y: leaves },
          { x: riser, y: leaves },
          { x: riser, y: over },
          { x, y: over },
        ]);
      }
    }
  });

  // A line that passes a row on its way further down goes between the cards there.
  const clearOfCards = (level: number, x: number) => {
    const centres = rowCentres[level] ?? [];
    let [low, high] = [0, centres.length];
    while (low < high) {
      const at = (low + high) >> 1;
      if ((centres[at] ?? 0) < x) low = at + 1;
      else high = at;
    }
    for (const card of [centres[low - 1], centres[low]])
      if (card !== undefined && Math.abs(card - x) < TREE_CARD_WIDTH / 2 + 12)
        return card + (x < card ? -1 : 1) * (TREE_CARD_WIDTH / 2 + 18);
    return x;
  };
  const descend = (start: Point, from: number, to: number) => {
    const points = [start];
    let { x } = start;
    for (let level = from + 1; level < to; level += 1) {
      const clear = clearOfCards(level, x);
      const y = level * TREE_ROW_HEIGHT - 41;
      if (clear !== x) points.push({ x, y }, { x: clear, y });
      x = clear;
    }
    return { x, points };
  };

  // Lines to a row of children turn sideways in the space above it. Where one family's line runs
  // past another family's way down, the other turns higher up, so the two never cross.
  const junctionById = new Map(junctions.map((junction) => [junction.id, junction]));
  rows.forEach((row, level) => {
    const top = level * TREE_ROW_HEIGHT;
    const feeds = new Map<
      string,
      { x: number; path: Point[]; from: number; to: number; children: string[] }
    >();
    for (const child of row)
      for (const source of sourcesOf(child)) {
        let feed = feeds.get(source);
        if (!feed) {
          const junction = junctionById.get(source);
          const sourceLevel = junction?.level ?? levelOf(source);
          const { x, points } = descend(
            {
              x: centreOf(source),
              y: junction?.y ?? sourceLevel * TREE_ROW_HEIGHT + TREE_CARD_HEIGHT,
            },
            sourceLevel,
            level,
          );
          feed = { x, path: points, from: x, to: x, children: [] };
          feeds.set(source, feed);
        }
        feed.from = Math.min(feed.from, centreOf(child));
        feed.to = Math.max(feed.to, centreOf(child));
        feed.children.push(child);
      }
    const ordered = [...feeds].sort((a, b) => a[1].x - b[1].x);
    const lanes = ordered.map(() => 0);
    let [reach, lane] = [Number.NEGATIVE_INFINITY, 0];
    ordered.forEach(([, feed], index) => {
      lane = reach >= feed.x ? lane + 1 : 0;
      lanes[index] = lane;
      reach = Math.max(reach, feed.to);
    });
    [reach, lane] = [Number.POSITIVE_INFINITY, 0];
    for (let index = ordered.length - 1; index >= 0; index -= 1) {
      const feed = ordered[index]?.[1];
      if (!feed) continue;
      lane = reach <= feed.x ? lane + 1 : 0;
      lanes[index] = Math.max(lanes[index] ?? 0, lane);
      reach = Math.min(reach, feed.from);
    }
    // Keep all sideways lanes inside the now-compact gap between generations.
    const laneRoom = TREE_ROW_HEIGHT - TREE_CARD_HEIGHT - 42;
    const spacing = Math.min(6, laneRoom / Math.max(1, ...lanes));
    ordered.forEach(([source, feed], index) => {
      const y = top - 18 - spacing * (lanes[index] ?? 0);
      for (const child of feed.children)
        lines.push({
          id: linkKey(source, child),
          kind: "child",
          from: source,
          to: child,
          points: [
            ...feed.path,
            { x: feed.x, y },
            { x: centreOf(child), y },
            { x: centreOf(child), y: top },
          ],
        });
    });
  });

  for (const union of unions) {
    const partners = graph.partnersIn.get(union.id) ?? [];
    const first = junctionOf.get(union.id)?.partners[0] ?? partners[0];
    if (!first) continue;
    for (const partner of partners) {
      if (levelOf(partner) === levelOf(first)) continue;
      const [from, to] = levelOf(first) < levelOf(partner) ? [first, partner] : [partner, first];
      const end = { x: centreOf(to) + 60, y: levelOf(to) * TREE_ROW_HEIGHT };
      const { x, points } = descend(
        { x: centreOf(from) + 60, y: levelOf(from) * TREE_ROW_HEIGHT + TREE_CARD_HEIGHT },
        levelOf(from),
        levelOf(to),
      );
      lines.push({
        id: `union:${union.id}:${from}:${to}`,
        kind: "apart",
        from,
        to,
        points: [...points, { x, y: end.y - 41 }, { x: end.x, y: end.y - 41 }, end],
      });
    }
  }

  const positions = new Map<string, Point>();
  for (const id of ids)
    positions.set(id, {
      x: centreOf(id) - TREE_CARD_WIDTH / 2,
      y: levelOf(id) * TREE_ROW_HEIGHT,
    });
  return { levels, positions, junctions, lines, graph };
}

type Searched = {
  full_name: string;
  surname?: string | null;
  married_surname?: string | null;
  clan_name?: string | null;
  clans?: Pick<PersonClan, "surname_variants">[];
};

/** The spelling of a clan's surname that a search found someone by, when their name didn't match. */
export function spellingFound(person: Searched, search: string) {
  const wanted = foldText(search.trim());
  if (!wanted || foldText(getPersonSearchText(person)).includes(wanted)) return undefined;
  return person.clans
    ?.flatMap((clan) => clan.surname_variants)
    .find((spelling) => foldText(spelling).includes(wanted));
}

/** Everyone whose name, or a surname spelling of whose clan, contains what was typed. */
export function findByName<T extends Searched>(people: T[], search: string): T[] {
  const wanted = foldText(search.trim());
  return wanted
    ? people.filter(
        (person) =>
          wanted
            .split(/\s+/)
            .every((word) => foldText(getPersonSearchText(person)).includes(word)) ||
          spellingFound(person, search) !== undefined,
      )
    : [];
}

/** Whom the Focus view opens on when nobody was chosen: the person with the most close family. */
export function bestConnected<T extends { id: string }>(people: T[], graph: FamilyGraph) {
  let best = people[0];
  let most = 0;
  for (const person of people) {
    const total = closeFamily(graph, person.id).length;
    if (total > most) [best, most] = [person, total];
  }
  return best;
}

/** What someone calls this relative, such as "Mother", or "Parent" when no gender was given. */
export function relationWord(kind: RelativeGroup, gender: string) {
  const words = {
    parents: { male: "Father", female: "Mother", other: "Parent" },
    partners: { male: "Partner", female: "Partner", other: "Partner" },
    children: { male: "Son", female: "Daughter", other: "Child" },
    siblings: { male: "Brother", female: "Sister", other: "Sibling" },
  }[kind];
  return gender === "male" ? words.male : gender === "female" ? words.female : words.other;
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

/** Suggestions only: family Owners decide whether two records describe the same person. */
export const duplicatePairKey = (a: string, b: string) => [a, b].sort().join(":");

export function findDuplicatePersonPairs(
  people: Person[],
  options: {
    relationships?: {
      person_id: string;
      related_person_id: string;
      relationship_type: "parent" | "child" | "spouse";
    }[];
    dismissedPairs?: { person_a_id: string; person_b_id: string }[];
  } = {},
) {
  const excluded = new Set([
    ...(options.dismissedPairs ?? []).map((pair) =>
      duplicatePairKey(pair.person_a_id, pair.person_b_id),
    ),
    ...(options.relationships ?? [])
      .filter((link) => ["parent", "child", "spouse"].includes(link.relationship_type))
      .map((link) => duplicatePairKey(link.person_id, link.related_person_id)),
  ]);
  const pairs: { first: Person; second: Person; reason: string }[] = [];
  const key = (name: string) => foldText(name).trim().split(/\s+/).sort().join(" ");
  for (let i = 0; i < people.length; i++) {
    const first = people[i];
    if (!first) continue;
    for (const second of people.slice(i + 1)) {
      if (
        first.family_id !== second.family_id ||
        first.id === second.id ||
        excluded.has(duplicatePairKey(first.id, second.id))
      )
        continue;
      const a = first.birth_year,
        b = second.birth_year;
      if (a !== null && b !== null && Math.abs(a - b) > 2) continue;
      const same =
        key(getPersonDisplayName(first)) !== "" &&
        key(getPersonDisplayName(first)) === key(getPersonDisplayName(second));
      const surnames = (person: Person) =>
        [person.surname, person.maiden_surname, person.married_surname ?? ""]
          .map(key)
          .filter(Boolean);
      const sharedSurname = surnames(first).some((surname) => surnames(second).includes(surname));
      const words = (person: Person) =>
        foldText(person.full_name).trim().split(/\s+/).filter(Boolean);
      const sharedGiven = words(first).some(
        (word) =>
          words(second).includes(word) &&
          !surnames(first).includes(word) &&
          !surnames(second).includes(word),
      );
      if (same || (sharedSurname && sharedGiven && a !== null && b !== null))
        pairs.push({
          first,
          second,
          reason: same
            ? a !== null && a === b
              ? "Same name & birth year"
              : "Same name; check family connections"
            : "Shared given name, surname and nearby birth years",
        });
    }
  }
  return pairs;
}
