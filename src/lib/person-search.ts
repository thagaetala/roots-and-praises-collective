import {
  getPersonDisplayName,
  getPersonSearchText,
  clanNamesOf,
  describeLifeYears,
  duplicatePairKey,
  foldText,
  getRelatives,
  type FamilyUnion,
  type ParentLink,
  type Person,
} from "@/lib/heritage-data";

export type PersonFilter = "likely" | "surname" | "all";

const wordsOf = (text: string) => foldText(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** A detail an imported spreadsheet kept as its own labelled paragraph of the biography. */
const notedDetail = (person: Person, label: string) =>
  person.biography
    .split("\n\n")
    .find((part) => part.startsWith(`${label}: `) && !part.includes("\n"))
    ?.slice(label.length + 2)
    .trim() ?? "";

/** Forms ask for "Birthplace or home village" together; imports note the village on its own. */
export const homeVillageOf = (person: Person) =>
  notedDetail(person, "Home village") || person.birth_place.trim();

const surnamesOf = (person: Person) =>
  [person.surname, person.maiden_surname, person.married_surname ?? ""]
    .map((surname) => wordsOf(surname).join(" "))
    .filter(Boolean);

const sharesSurname = (one: Person, other: Person) => {
  const known = surnamesOf(one);
  return surnamesOf(other).some((surname) => known.includes(surname));
};

const givenNamesOf = (person: Person) => {
  const surnames = new Set(surnamesOf(person).flatMap((surname) => surname.split(" ")));
  return wordsOf(person.full_name).filter((word) => !surnames.has(word));
};

/** How much two records resemble each other: a given name says more than a family's surname. */
function likeness(one: Person, other: Person) {
  const given = givenNamesOf(one);
  const sharesGiven = givenNamesOf(other).some((name) => given.includes(name));
  const closeBirth =
    one.birth_year !== null &&
    other.birth_year !== null &&
    Math.abs(one.birth_year - other.birth_year) <= 2;
  return (sharesGiven ? 4 : 0) + (sharesSurname(one, other) ? 2 : 0) + (closeBirth ? 1 : 0);
}

/** Whether every word typed is somewhere in the person's names, clans, village or years. */
function matchesSearch(person: Person, words: string[]) {
  const text = foldText(
    [
      getPersonSearchText(person),
      person.surname,
      person.maiden_surname,
      person.married_surname,
      clanNamesOf(person),
      ...person.clans.flatMap((clan) => clan.surname_variants),
      notedDetail(person, "Clan"),
      notedDetail(person, "Maternal clan"),
      homeVillageOf(person),
      person.birth_place,
      person.birth_year,
      person.death_year,
      describeLifeYears(person),
    ]
      .filter(Boolean)
      .join("\n"),
  );
  return words.every((word) => text.includes(word));
}

/**
 * The relatives a filter and a search leave to choose from, never the person they are for. The
 * filters compare with `primary`, so without one everybody the search finds is offered.
 */
export function filterPeople({
  people,
  primary,
  filter,
  search = "",
  parentLinks = [],
  unions = [],
  dismissedPairs = [],
}: {
  people: Person[];
  primary?: Person | undefined;
  filter: PersonFilter;
  search?: string;
  parentLinks?: ParentLink[];
  unions?: Pick<FamilyUnion, "union_partners">[];
  dismissedPairs?: { person_a_id: string; person_b_id: string }[];
}): Person[] {
  const words = foldText(search).split(/\s+/).filter(Boolean);
  const byName = people
    .filter((person) => person.id !== primary?.id && matchesSearch(person, words))
    .sort(
      (one, other) =>
        one.full_name.localeCompare(other.full_name) ||
        (one.birth_year ?? 9999) - (other.birth_year ?? 9999),
    );
  if (filter === "all" || !primary) return byName;
  if (filter === "surname") return byName.filter((person) => sharesSurname(primary, person));
  // Someone's own parent, child or partner is never the same person, whatever they are called.
  const close = getRelatives(primary.id, people, parentLinks, unions);
  const ruledOut = new Set(
    [...close.parents, ...close.children, ...close.partners].map((person) => person.id),
  );
  const dismissed = new Set(
    dismissedPairs.map((pair) => duplicatePairKey(pair.person_a_id, pair.person_b_id)),
  );
  return byName
    .filter(
      (person) =>
        !ruledOut.has(person.id) && !dismissed.has(duplicatePairKey(primary.id, person.id)),
    )
    .map((person) => ({ person, score: likeness(primary, person) }))
    .filter(({ score }) => score > 0)
    .sort((one, other) => other.score - one.score)
    .map(({ person }) => person);
}

/** Who someone belongs to, to tell namesakes apart: their parents and partners, or their children. */
export function familyHint(
  personId: string,
  people: Person[],
  parentLinks: ParentLink[],
  unions: Pick<FamilyUnion, "union_partners">[],
) {
  const { parents, partners, children } = getRelatives(personId, people, parentLinks, unions);
  const names = (list: Person[]) =>
    list
      .slice(0, 2)
      .map((person) => getPersonDisplayName(person))
      .join(" and ");
  const known = [
    parents.length ? `Child of ${names(parents)}` : "",
    partners.length ? `Partner of ${names(partners)}` : "",
  ].filter(Boolean);
  return known.length ? known.join(" · ") : children.length ? `Parent of ${names(children)}` : "";
}

/**
 * People an account can still be linked to: living, and nobody else's account. `exceptMemberId`
 * keeps that collaborator's own person among them.
 */
export function unclaimedPeople(
  people: Person[],
  members: { id: string; person_id: string | null }[],
  exceptMemberId?: string,
) {
  const own = members.find((member) => member.id === exceptMemberId)?.person_id;
  const claimed = new Set(members.map((member) => member.person_id));
  return people.filter(
    (person) => person.id === own || (person.is_living && !claimed.has(person.id)),
  );
}
