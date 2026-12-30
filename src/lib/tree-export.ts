import { getPersonGivenNames } from "@/lib/heritage-data";
import {
  birthOf,
  clanLabel,
  deathOf,
  foldText,
  type FamilyLink,
  type HeritageDate,
  type Person,
} from "@/lib/heritage-data";
import {
  csvCell,
  culturalColumns,
  extraSpreadsheetColumns,
  guardFormula,
  parseGedcomDate,
  phoneColumn,
  spreadsheetColumns,
} from "@/lib/tree-import";

// Everything written here has a reader in tree-import.ts, so a family's own file comes back whole.
// Tags beginning with "_" are Setlogo's or MyHeritage's additions; other programs skip them.

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const NO_DATE_NOTE = "Marriage recorded, date not given";

const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
const decadeStart = (year: number) => Math.floor(year / 10) * 10;
/** One line of a GEDCOM value; the standard writes a literal @ twice. */
const gedcomValue = (text: string) => tidy(text).replace(/@/g, "@@");

/** Writes a date only as exactly as it is known: "19 SEP 1977", "ABT 1942", "BET 1940 AND 1949". */
export function toGedcomDate({ year, month, day, precision }: HeritageDate) {
  if (year === null || precision === "unknown") return "";
  if (precision === "decade") return `BET ${decadeStart(year)} AND ${decadeStart(year) + 9}`;
  if (precision === "circa") return `ABT ${year}`;
  const named = precision === "year" || month === null ? "" : (MONTHS[month - 1] ?? "");
  return [named && precision === "exact" ? day : "", named, year].filter(Boolean).join(" ");
}

function toSpreadsheetDate({ year, month, day, precision }: HeritageDate) {
  if (year === null || precision === "unknown") return "";
  if (precision === "decade") return `${decadeStart(year)}s`;
  if (precision === "circa") return `c. ${year}`;
  if (precision === "exact" && month !== null && day !== null)
    return [
      String(year).padStart(4, "0"),
      ...[month, day].map((n) => String(n).padStart(2, "0")),
    ].join("-");
  return toGedcomDate({ year, month, day, precision });
}

/**
 * Splits a long line where no space touches the cut, because programs drop spaces at line ends.
 * 120 characters stay under GEDCOM's limit even if every one of them is an @ and written twice.
 */
function pieces(line: string) {
  const parts: string[] = [];
  let rest = line;
  while (rest.length > 120) {
    let cut = 120;
    while (
      cut > 1 &&
      (/\s/.test(rest.slice(cut - 1, cut + 1)) || /[\uDC00-\uDFFF]/.test(rest[cut] ?? ""))
    )
      cut--;
    if (cut === 1) cut = 120;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return [...parts, rest];
}

/** Text of any length: CONT starts a new line of it, CONC carries the same line on. */
function longText(level: number, tag: string, text: string) {
  return text
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .split("\n")
    .flatMap((line, lineAt) =>
      pieces(line).map((piece, at) => {
        const start =
          lineAt + at === 0 ? `${level} ${tag}` : `${level + 1} ${at === 0 ? "CONT" : "CONC"}`;
        return piece ? `${start} ${piece.replace(/@/g, "@@")}` : start;
      }),
    );
}

/** Where the surname stands as a whole word in a name, or -1. */
function surnameAt(name: string, surname: string) {
  if (!surname) return -1;
  const at = ` ${name} `.toLowerCase().lastIndexOf(` ${surname.toLowerCase()} `);
  return at;
}

function nameLines(person: Person) {
  const plain = (text: string) => tidy(text.replace(/\//g, " "));
  const surname = plain(person.surname);
  const full = plain(person.full_name) || surname || "Name not recorded";
  const at = surnameAt(full, surname);
  const given = plain(getPersonGivenNames(person));
  const written = !surname
    ? full
    : at < 0
      ? `${full} /${surname}/`
      : tidy(
          `${full.slice(0, at)} /${full.slice(at, at + surname.length)}/ ${full.slice(at + surname.length)}`,
        );
  const maiden = plain(person.maiden_surname);
  const married = plain(person.married_surname ?? "");
  return [
    `1 NAME ${gedcomValue(written)}`,
    given && `2 GIVN ${gedcomValue(given)}`,
    surname && `2 SURN ${gedcomValue(surname)}`,
    married && `2 _MARNM ${gedcomValue(married)}`,
    // The surname is not part of the name this family uses, so remember the name as they wrote it.
    surname && at < 0 && `2 _FULLNAME ${gedcomValue(full)}`,
    ...(maiden ? [`1 NAME ${gedcomValue(`${given} /${maiden}/`)}`, "2 TYPE maiden"] : []),
  ];
}

const maternal = (clan: Person["clans"][number]) => clan.affiliation_type_code === "maternal";
/** Clan names in one cell, saying which came by marriage or adoption. */
const clansText = (clans: Person["clans"]) =>
  clans
    .map((clan) =>
      ["marital", "adopted"].includes(clan.affiliation_type_code ?? "")
        ? `${clanLabel(clan)} (${clan.affiliation_type_code})`
        : clanLabel(clan),
    )
    .join(" · ");

/**
 * A person's clan and home-place details by spreadsheet column, and their story without the notes
 * those details were kept as. A saved detail that differs from its note leaves the note in place.
 */
function culturalDetails(person: Person) {
  const saved: Record<string, string> = {
    clan_name: clansText(person.clans.filter((clan) => !maternal(clan))),
    maternal_clan_name: clansText(person.clans.filter(maternal)),
    praise_name: tidy(person.praise_name),
  };
  const story = person.biography.split("\n\n");
  const details = culturalColumns.map(([column, label]) => {
    const at = story.findIndex((part) => part.startsWith(`${label}: `) && !part.includes("\n"));
    const noted = at < 0 ? "" : (story[at] ?? "").slice(label.length + 2).trim();
    const value = saved[column] || noted;
    if (at >= 0 && value === noted) story.splice(at, 1);
    return { column, label, value };
  });
  return { details, story: story.join("\n\n") };
}

type FamilyRecord = {
  xref: string;
  husband?: string;
  wife?: string;
  /** Left out for parents nobody has recorded as partners. */
  union?: FamilyLink;
  children: { id: string; links: FamilyLink[] }[];
};

/**
 * Groups partners and their children the way GEDCOM needs. Each parent link is used once, and
 * parents stand together only when they are partners or are the same kind of parent to a child.
 */
function familyRecords(people: Person[], relationships: FamilyLink[]): FamilyRecord[] {
  const personOf = new Map(people.map((person) => [person.id, person]));
  const links = relationships.filter(
    (link) =>
      personOf.has(link.person_id) &&
      personOf.has(link.related_person_id) &&
      link.person_id !== link.related_person_id,
  );
  const records: FamilyRecord[] = [];
  const open = (first: string, second?: string, union?: FamilyLink) => {
    const [one, two] = [personOf.get(first)?.gender, second && personOf.get(second)?.gender];
    const swap = second
      ? (one === "female" && two !== "female") || (two === "male" && one !== "male")
      : one === "female";
    const [husband, wife] = swap ? [second, first] : [first, second];
    const record: FamilyRecord = {
      xref: `@F${records.length + 1}@`,
      ...(husband ? { husband } : {}),
      ...(wife ? { wife } : {}),
      ...(union ? { union } : {}),
      children: [],
    };
    records.push(record);
    return record;
  };
  const keyOf = (...ids: string[]) => ids.sort().join(" ");
  const partnerships = new Map<string, FamilyRecord[]>();
  for (const link of links)
    if (link.relationship_type === "spouse") {
      const key = keyOf(link.person_id, link.related_person_id);
      const record = open(link.person_id, link.related_person_id, link);
      partnerships.set(key, [...(partnerships.get(key) ?? []), record]);
    }
  const parentsOf = new Map<string, FamilyLink[]>();
  for (const link of links)
    if (link.relationship_type === "parent")
      parentsOf.set(link.related_person_id, [
        ...(parentsOf.get(link.related_person_id) ?? []),
        link,
      ]);
  const unpartnered = new Map<string, FamilyRecord>();
  for (const { id } of people) {
    let left = parentsOf.get(id) ?? [];
    const place = (record: FamilyRecord, chosen: FamilyLink[]) => {
      record.children.push({ id, links: chosen });
      left = left.filter((link) => !chosen.includes(link));
    };
    const partnersOf = (chosen: FamilyLink[]) =>
      partnerships.get(keyOf(...chosen.map((link) => link.person_id))) ?? [];
    const withoutUnion = (chosen: FamilyLink[]) => {
      const [first = "", second] = chosen.map((link) => link.person_id);
      const key = second ? keyOf(first, second) : first;
      const record = unpartnered.get(key) ?? open(first, second);
      unpartnered.set(key, record);
      return record;
    };
    const placePartners = (choose: (record: FamilyRecord, pair: FamilyLink[]) => boolean) => {
      for (const pair of left.flatMap((one, at) => left.slice(at + 1).map((two) => [one, two]))) {
        if (!pair.every((link) => left.includes(link))) continue;
        const record = partnersOf(pair).find((candidate) => choose(candidate, pair));
        if (record) place(record, pair);
      }
    };
    placePartners((record, pair) => pair.some((link) => link.unionId === record.union?.id));
    for (const type of new Set(left.map((link) => link.subtype))) {
      const alike = left.filter((link) => link.subtype === type);
      if (alike.length === 2) place(partnersOf(alike)[0] ?? withoutUnion(alike), alike);
    }
    placePartners(() => true);
    for (const link of left) place(withoutUnion([link]), [link]);
  }
  return records;
}

function unionLines(union: FamilyLink) {
  const notes = union.notes ? union.notes.split("\n") : [];
  // An import keeps a full date as a note beside the year; it goes back to where it came from.
  const dateFor = (label: string, year: number | null | undefined) => {
    if (!year) return "";
    const at = notes.findIndex(
      (line) =>
        line.startsWith(`${label}: `) &&
        parseGedcomDate(line.slice(label.length + 2)).date.year === year,
    );
    return at < 0 ? String(year) : (notes.splice(at, 1)[0] ?? "").slice(label.length + 2);
  };
  const event = (tag: string, details: [string, string][]) => {
    const known = details.filter(([, value]) => value);
    return [
      known.length ? `1 ${tag}` : `1 ${tag} Y`,
      ...known.map(([name, value]) => `2 ${name} ${gedcomValue(value)}`),
    ];
  };
  const lines: string[] = [];
  const place = union.location ?? "";
  if (union.subtype === "unmarried_partner")
    lines.push(
      ...event("EVEN", [
        ["TYPE", "Unmarried"],
        ["DATE", union.startYear ? String(union.startYear) : ""],
        ["PLAC", place],
      ]),
    );
  else {
    const kind = union.subtype.match(/^(customary|civil|religious)_marriage$/)?.[1] ?? "";
    const undated = notes.indexOf(NO_DATE_NOTE);
    if (kind || union.startYear || place || undated >= 0) {
      if (undated >= 0 && !kind && !union.startYear) notes.splice(undated, 1);
      lines.push(
        ...event("MARR", [
          ["TYPE", kind && `${kind[0]?.toUpperCase()}${kind.slice(1)} marriage`],
          ["DATE", dateFor("Marriage date", union.startYear)],
          ["PLAC", place],
        ]),
      );
    }
  }
  if (union.status === "former")
    lines.push(...event("DIV", [["DATE", dateFor("Divorce date", union.endYear)]]));
  if (union.status === "separated")
    lines.push(
      ...event("EVEN", [
        ["TYPE", "Separation"],
        ["DATE", dateFor("Separation date", union.endYear)],
      ]),
    );
  if (union.status === "widowed")
    lines.push(
      ...event("EVEN", [
        ["TYPE", "Widowed"],
        ["DATE", dateFor("Widowed", union.endYear)],
      ]),
    );
  if (union.certainty !== "confirmed") lines.push(`1 _CERT ${union.certainty}`);
  const rest = notes.join("\n");
  return [...lines, ...(rest.trim() ? longText(1, "NOTE", rest) : []), `1 _UID ${union.id}`];
}

const sexes: Record<string, string> = { male: "M", female: "F", other: "X" };

/**
 * The whole tree as GEDCOM 5.5.1, which other genealogy programs and Setlogo itself can read.
 * Phone numbers stay out, because these files are made to be uploaded to other companies.
 */
export function exportToGedcom(
  family: { surname: string },
  people: Person[],
  relationships: FamilyLink[],
  today = new Date(),
) {
  const records = familyRecords(people, relationships);
  const refs = new Map(people.map((person, index) => [person.id, `@I${index + 1}@`]));
  const asChild = new Map<string, string[]>();
  const asPartner = new Map<string, string[]>();
  const append = (lists: Map<string, string[]>, id: string, ...lines: string[]) =>
    lists.set(id, [...(lists.get(id) ?? []), ...lines]);
  for (const record of records) {
    for (const id of [record.husband, record.wife])
      if (id) append(asPartner, id, `1 FAMS ${record.xref}`);
    for (const { id, links } of record.children) {
      const types = new Set(links.map((link) => link.subtype));
      const pedigree =
        types.size > 1
          ? ""
          : types.has("adoptive")
            ? "adopted"
            : types.has("foster")
              ? "foster"
              : "";
      append(asChild, id, `1 FAMC ${record.xref}`, ...(pedigree ? [`2 PEDI ${pedigree}`] : []));
    }
  }

  const lines: (string | false)[] = [
    "0 HEAD",
    "1 SOUR SETLOGO",
    "2 NAME Setlogo",
    `1 DATE ${toGedcomDate({
      year: today.getFullYear(),
      month: today.getMonth() + 1,
      day: today.getDate(),
      precision: "exact",
    })}`,
    "1 SUBM @SUBM1@",
    "1 GEDC",
    "2 VERS 5.5.1",
    "2 FORM LINEAGE-LINKED",
    "1 CHAR UTF-8",
    "0 @SUBM1@ SUBM",
    `1 NAME ${gedcomValue(family.surname) || "Setlogo family"}`,
  ];
  for (const person of people) {
    const born = toGedcomDate(birthOf(person));
    const died = toGedcomDate(deathOf(person));
    const birthPlace = gedcomValue(person.birth_place);
    const restingPlace = gedcomValue(person.resting_place);
    const known = person.biography.split("\n\n");
    const note = [
      person.biography,
      ...culturalDetails(person)
        .details.filter(({ value }) => value)
        .map(({ label, value }) => `${label}: ${value}`)
        .filter((detail) => !known.includes(detail)),
      // A burial would say this person has passed away.
      person.is_living && restingPlace && `Resting place: ${tidy(person.resting_place)}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    lines.push(
      `0 ${refs.get(person.id)} INDI`,
      ...nameLines(person).map((line) => line || false),
      `1 SEX ${sexes[person.gender] ?? "U"}`,
      !!(born || birthPlace) && "1 BIRT",
      !!born && `2 DATE ${born}`,
      !!birthPlace && `2 PLAC ${birthPlace}`,
      !person.is_living && (died ? "1 DEAT" : "1 DEAT Y"),
      !person.is_living && !!died && `2 DATE ${died}`,
      !person.is_living && !!restingPlace && "1 BURI",
      !person.is_living && !!restingPlace && `2 PLAC ${restingPlace}`,
      ...(asChild.get(person.id) ?? []),
      ...(asPartner.get(person.id) ?? []),
      `1 _UID ${gedcomValue(person.gedcom_uid || person.id)}`,
      ...(note ? longText(1, "NOTE", note) : []),
    );
  }
  for (const { xref, husband, wife, union, children } of records) {
    lines.push(
      `0 ${xref} FAM`,
      !!husband && `1 HUSB ${refs.get(husband)}`,
      !!wife && `1 WIFE ${refs.get(wife)}`,
      ...(union ? unionLines(union) : husband && wife ? ["1 _NOUNION Y"] : []),
    );
    for (const { id, links } of children) {
      lines.push(`1 CHIL ${refs.get(id)}`);
      for (const link of links) {
        const side = link.person_id === husband ? "_F" : "_M";
        lines.push(
          link.subtype !== "biological" &&
            `2 ${side}REL ${link.subtype[0]?.toUpperCase()}${link.subtype.slice(1)}`,
          link.certainty !== "confirmed" && `2 ${side}CERT ${link.certainty}`,
          ...(link.notes.trim() ? longText(2, `${side}NOTE`, link.notes) : []),
        );
      }
    }
  }
  lines.push("0 TRLR");
  return `${lines.filter(Boolean).join("\r\n")}\r\n`;
}

// Excel turns a cell of digits alone into a number and drops its first 0; spaces keep it as text.
const phoneCell = (phone: string) => phone.trim().replace(/^(\d{3})(\d{3})(\d+)$/, "$1 $2 $3");

/**
 * The whole tree as a spreadsheet: the template's columns first, then what those cannot hold.
 * Living relatives' phone numbers are added only when the Owner asks for them.
 */
export function exportToCsv(
  people: Person[],
  relationships: FamilyLink[],
  { phoneNumbers = false }: { phoneNumbers?: boolean } = {},
) {
  const personOf = new Map(people.map((person) => [person.id, person]));
  const rowId = new Map(people.map((person, index) => [person.id, `P${index + 1}`]));
  const parentsOf = new Map<string, FamilyLink[]>();
  const partnersOf = new Map<string, Map<string, FamilyLink>>();
  for (const link of relationships) {
    const { person_id: first, related_person_id: second } = link;
    if (!rowId.has(first) || !rowId.has(second) || first === second) continue;
    if (link.relationship_type === "parent") {
      parentsOf.set(second, [...(parentsOf.get(second) ?? []), link]);
      continue;
    }
    for (const [person, partner] of [
      [first, second],
      [second, first],
    ] as const) {
      const partners = partnersOf.get(person) ?? new Map<string, FamilyLink>();
      // A row can name a partner once, so a couple who came together again show how it is now.
      if (!partners.has(partner) || link.status === "current") partners.set(partner, link);
      partnersOf.set(person, partners);
    }
  }
  const several = (values: string[]) => (values.some(Boolean) ? values.join("; ") : "");
  const columns = [
    ...spreadsheetColumns,
    ...extraSpreadsheetColumns,
    ...(phoneNumbers ? [phoneColumn] : []),
  ];
  const rows = people.map((person) => {
    // Birth parents take the two parent columns first, and only when their gender is recorded.
    const parents = [...(parentsOf.get(person.id) ?? [])].sort(
      (one, two) => Number(two.subtype === "biological") - Number(one.subtype === "biological"),
    );
    const parentWho = (gender: string) =>
      parents.find((link) => personOf.get(link.person_id)?.gender === gender);
    const [father, mother] = [parentWho("male"), parentWho("female")];
    const others = parents.filter((link) => link !== father && link !== mother);
    const parentTypes = [father, mother].flatMap((link) => (link ? [link.subtype] : []));
    const partners = [...(partnersOf.get(person.id) ?? [])];
    const { details, story } = culturalDetails(person);
    const row: Record<string, string> = {
      ...Object.fromEntries(details.map(({ column, value }) => [column, value])),
      row_id: rowId.get(person.id) ?? "",
      full_name: tidy(getPersonGivenNames(person)) || "Name not recorded",
      surname: person.surname,
      married_surname: person.married_surname ?? "",
      gender: { male: "M", female: "F", other: "other" }[person.gender] ?? "",
      birth_date: toSpreadsheetDate(birthOf(person)),
      death_date: person.is_living ? "" : toSpreadsheetDate(deathOf(person)),
      father: (father && rowId.get(father.person_id)) ?? "",
      mother: (mother && rowId.get(mother.person_id)) ?? "",
      parent_type:
        [...new Set(parentTypes)].length > 1 ? parentTypes.join("; ") : (parentTypes[0] ?? ""),
      spouse: partners.map(([id]) => rowId.get(id)).join("; "),
      spouse_status: partners
        .map(([, link]) =>
          link.status === "current" && link.subtype === "unmarried_partner"
            ? "unmarried"
            : link.status,
        )
        .join("; "),
      biography: story,
      maiden_surname: person.maiden_surname,
      birth_place: person.birth_place,
      resting_place: person.resting_place,
      is_living: person.is_living ? "yes" : "no",
      marriage_type: several(
        partners.map(([, link]) => link.subtype.replace(/_(marriage|partner)$/, "")),
      ),
      marriage_date: several(partners.map(([, link]) => String(link.startYear ?? ""))),
      divorce_date: several(
        partners.map(([, link]) => (link.status === "former" ? String(link.endYear ?? "") : "")),
      ),
      other_parents: others.map((link) => rowId.get(link.person_id)).join("; "),
      other_parent_types: others.map((link) => link.subtype).join("; "),
      gedcom_uid: person.gedcom_uid || person.id,
      [phoneColumn]: person.is_living ? phoneCell(person.phone_number ?? "") : "",
    };
    return columns.map((column) => csvCell(guardFormula(row[column] ?? ""))).join(",");
  });
  return `\uFEFF${[columns.join(","), ...rows].join("\r\n")}\r\n`;
}

/** Such as "thobejane-family-tree-2026-12-26.ged". */
export function exportFilename(surname: string, extension: string, today = new Date()) {
  const name = foldText(surname)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const day = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
  return `${name || "setlogo"}-family-tree-${day}.${extension}`;
}
