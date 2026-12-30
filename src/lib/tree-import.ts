import { createClientOnlyFn } from "@tanstack/react-start";
import {
  getPersonGivenNames,
  getPersonDisplayName,
  similarPeopleFinder,
  toWhatsAppUrl,
  type HeritageDate,
  type Person,
} from "@/lib/heritage-data";

export type ImportPerson = {
  ref: string;
  gedcom_uid: string | null;
  existing_person_id?: string;
  full_name: string;
  surname: string;
  maiden_surname: string;
  married_surname: string;
  gender: "male" | "female" | "other" | "unspecified";
  biography: string;
  birth_place: string;
  resting_place: string;
  phone_number: string;
  is_living: boolean;
  birth_year: number | null;
  birth_month: number | null;
  birth_day: number | null;
  birth_precision_code: string;
  death_year: number | null;
  death_month: number | null;
  death_day: number | null;
  death_precision_code: string;
};
export type ImportRelationship = {
  from: string;
  to: string;
  relationship_type: "parent" | "spouse";
  relationship_subtype: string;
  union_group_id: string | null;
  /** Set only when the file states a status the subtype cannot express. */
  status_code?: "separated" | "former" | "widowed";
  /** The kind of marriage, when the file names one Setlogo knows. */
  union_type_code?: string;
  start_year: number | null;
  end_year: number | null;
  location: string;
  certainty: string;
  notes: string;
};
export type TreeImport = {
  persons: ImportPerson[];
  relationships: ImportRelationship[];
  warnings: string[];
  placeholderCount?: number;
};
const emptyDate = (): HeritageDate => ({
  year: null,
  month: null,
  day: null,
  precision: "unknown",
});
const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** Keeps qualified/range dates as approximate years, preserving the original words in a note. */
export function parseGedcomDate(value: string): { date: HeritageDate; note: string } {
  const raw = value.trim();
  if (!raw) return { date: emptyDate(), note: "" };
  const text = raw.toUpperCase();
  const decade = text.match(/^BET (\d{3})0 AND \1[9]$/);
  if (decade)
    return {
      date: { year: Number(decade[1]) * 10, month: null, day: null, precision: "decade" },
      note: "",
    };
  if (/^(ABT|EST|CAL|BEF|AFT|BET|FROM)\b/.test(text)) {
    const year = Number(text.match(/\b(\d{3,4})\b/)?.[1]);
    if (year >= 1 && year <= 9999)
      return { date: { year, month: null, day: null, precision: "circa" }, note: raw };
  }
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const parts = text.match(/^(?:(\d{1,2})\s+)?([A-Z]{3})\s+(\d{1,4})$/);
  const yearOnly = /^\d{1,4}$/.test(text) ? Number(text) : null;
  const year = iso ? Number(iso[1]) : parts ? Number(parts[3]) : yearOnly;
  const month = iso ? Number(iso[2]) : parts ? months.indexOf(parts[2] ?? "") + 1 : null;
  const day = iso ? Number(iso[3]) : parts?.[1] ? Number(parts[1]) : null;
  if (year === null || year < 1 || year > 9999 || (month !== null && (month < 1 || month > 12)))
    return { date: emptyDate(), note: `Unrecognised date: ${raw}` };
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][(month ?? 1) - 1] ?? 0;
  if (day !== null && (day < 1 || day > days))
    return { date: emptyDate(), note: `Invalid date: ${raw}` };
  return {
    date: {
      year,
      month,
      day,
      precision: day !== null ? "exact" : month !== null ? "month" : "year",
    },
    note: "",
  };
}

/** "About 1942" is saved exactly as that; only other uncertain wording needs a note beside it. */
const dateWords = (note: string) => (/^ABT \d{3,4}$/i.test(note) ? "" : note);
const certainties = ["confirmed", "oral_tradition", "uncertain", "disputed"];
const certaintyOf = (code: string) => (certainties.includes(code) ? code : "confirmed");
/** The recorded kind of marriage, from words such as "Customary marriage". */
const marriageType = (words: string) => {
  const kind = words.match(/^\s*(customary|civil|religious)\b/i)?.[1];
  return kind ? { union_type_code: `${kind.toLowerCase()}_marriage` } : {};
};

const dateFields = (kind: "birth" | "death", date: HeritageDate) => ({
  [`${kind}_year`]: date.year,
  [`${kind}_month`]: date.month,
  [`${kind}_day`]: date.day,
  [`${kind}_precision_code`]: date.precision,
});
const person = (ref: string): ImportPerson => ({
  ref,
  gedcom_uid: null,
  full_name: "",
  surname: "",
  maiden_surname: "",
  married_surname: "",
  gender: "unspecified",
  biography: "",
  birth_place: "",
  resting_place: "",
  phone_number: "",
  is_living: true,
  birth_year: null,
  birth_month: null,
  birth_day: null,
  birth_precision_code: "unknown",
  death_year: null,
  death_month: null,
  death_day: null,
  death_precision_code: "unknown",
});
const genderOf = (text: string): ImportPerson["gender"] => {
  const genders: Record<string, ImportPerson["gender"]> = {
    M: "male",
    F: "female",
    X: "other",
    U: "unspecified",
    MALE: "male",
    FEMALE: "female",
    OTHER: "other",
    UNSPECIFIED: "unspecified",
  };
  return genders[text.toUpperCase()] ?? "unspecified";
};

/** Deterministic import-local identity, not an access token. No randomness or browser APIs needed. */
function groupId(value: string) {
  const hashes = [2166136261, 2246822519, 3266489917, 668265263];
  const hex = hashes
    .map((seed) => {
      let hash = seed;
      for (const char of value) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
      return hash.toString(16).padStart(8, "0");
    })
    .join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}
const parentType = (value: string) => {
  const word = value.toLowerCase().trim();
  return word.startsWith("adopt")
    ? "adoptive"
    : word.startsWith("fost")
      ? "foster"
      : word.startsWith("step")
        ? "step"
        : word.startsWith("guard")
          ? "guardian"
          : "biological";
};
const relationship = (
  from: string,
  to: string,
  type: "parent" | "spouse",
  group: string | null = null,
): ImportRelationship => ({
  from,
  to,
  relationship_type: type,
  relationship_subtype: type === "parent" ? "biological" : "spouse",
  union_group_id: group,
  start_year: null,
  end_year: null,
  location: "",
  certainty: "confirmed",
  notes: "",
});

type GedNode = { tag: string; value: string; xref: string; children: GedNode[] };
const child = (node: GedNode | undefined, tag: string) =>
  node?.children.find((entry) => entry.tag === tag);
const val = (node: GedNode | undefined, tag: string) => child(node, tag)?.value ?? "";
function continued(node: GedNode | undefined): string {
  if (!node) return "";
  return (
    node.value +
    node.children
      .filter((entry) => entry.tag === "CONT" || entry.tag === "CONC")
      .map((entry) => (entry.tag === "CONT" ? "\n" : "") + continued(entry))
      .join("")
  );
}

/** MyHeritage exports photos nobody is tagged in as a person whose identifier is its own name. */
function isPhotoFolder(node: GedNode) {
  const uid = val(node, "_UID").trim();
  const name = val(node, "NAME").replace(/\//g, " ").replace(/\s+/g, " ").trim();
  return (
    !!uid &&
    uid === name &&
    !!child(node, "OBJE") &&
    !["FAMC", "FAMS", "SEX", "BIRT", "DEAT"].some((tag) => child(node, tag))
  );
}
/** Partnerships save only years, so a fuller or uncertain date is kept in its own words. */
const dateNote = (label: string, node: GedNode | undefined) => {
  const raw = val(node, "DATE").trim();
  return raw && !/^\d{1,4}$/.test(raw) ? `${label}: ${parseGedcomDate(raw).note || raw}` : "";
};
function eventNote(node: GedNode) {
  const type = val(node, "TYPE").trim() || node.value.trim();
  const relation = type.match(/^MYHERITAGE:REL_(\w+)$/i)?.[1];
  if (relation) return `MyHeritage relationship: ${relation.toLowerCase().replace(/_/g, " ")}`;
  return [type, val(node, "DATE"), val(node, "PLAC")].filter(Boolean).join(", ");
}
const contactTags = ["EMAIL", "PHON", "WWW", "FAX", "ADDR"];
const readTags: Record<string, string[]> = {
  INDI: [
    ...["NAME", "SEX", "BIRT", "DEAT", "BURI", "NOTE", "RESI", "FAMC", "FAMS", "OBJE"],
    ...["_MARNM", "_FREL", "_MREL", "_UID", "_UPD", "RIN", "REFN", "CHAN", ...contactTags],
  ],
  FAM: [
    ...["HUSB", "WIFE", "CHIL", "MARR", "DIV", "EVEN", "NOTE", "OBJE", "_CERT", "_NOUNION"],
    ...["_UID", "_UPD", "RIN", "REFN", "CHAN"],
  ],
};
/** The GIVN tag, with any title or "Jr" that the file keeps apart from it. */
function givenNamesOf(name: GedNode | undefined) {
  const given = val(name, "GIVN").trim();
  if (!given) return "";
  const known = new Set(given.toLowerCase().split(/\s+/));
  const others = (text: string) =>
    text.split(/\s+/).filter((word) => word && !known.has(word.toLowerCase()));
  const afterSurname = name?.value.match(/\/[^/]*\/(.*)$/)?.[1] ?? "";
  return [
    ...others(val(name, "NPFX")),
    given,
    ...others(afterSurname.trim() || val(name, "NSFX")),
  ].join(" ");
}
/** Says plainly what stays behind, so nobody deletes the original believing it was all copied. */
function omittedDetails(root: GedNode): string[] {
  let media = 0,
    contacts = 0,
    other = 0;
  const otherTags = new Set<string>();
  for (const record of root.children) {
    const known = readTags[record.tag];
    if (!known) continue;
    for (const entry of record.children) {
      if (entry.tag === "OBJE") media++;
      if (contactTags.includes(entry.tag)) contacts++;
      if (entry.tag === "RESI")
        contacts += entry.children.filter((node) => contactTags.includes(node.tag)).length;
      if (!known.includes(entry.tag)) {
        other++;
        otherTags.add(entry.tag);
      }
    }
  }
  return [
    media &&
      `Photos and media listed in this file are not imported (${media}). Save them from MyHeritage, then add them under Photos & voices.`,
    contacts && `Contact details such as email addresses are left out for privacy (${contacts}).`,
    other &&
      `Some other recorded details are not imported (${other}: ${[...otherTags].join(", ")}). Keep your original file.`,
  ].filter((text): text is string => !!text);
}

export function parseGedcom(text: string, namespace = crypto.randomUUID()): TreeImport {
  const warnings: string[] = [];
  const root: GedNode = { tag: "ROOT", value: "", xref: "", children: [] };
  const stack: GedNode[] = [root];
  for (const [index, line] of text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .entries()) {
    if (!line.trim()) continue;
    const match = line.match(/^(\d+)\s+(?:(@[^@]+@)\s+)?(\S+)(?:\s(.*))?$/);
    if (!match) {
      warnings.push(`Line ${index + 1} could not be read.`);
      continue;
    }
    const level = Number(match[1]);
    if (level > 50 || level >= stack.length) {
      warnings.push(`Line ${index + 1} has an invalid nesting level.`);
      continue;
    }
    const node: GedNode = {
      tag: (match[3] ?? "").toUpperCase(),
      xref: match[2] ?? "",
      // GEDCOM writes a literal @ twice.
      value: (match[4] ?? "").replace(/@@/g, "@"),
      children: [],
    };
    stack[level]?.children.push(node);
    stack.length = level + 1;
    stack.push(node);
  }
  if (!root.children.some((node) => node.tag === "HEAD"))
    warnings.push("This file has no GEDCOM header.");
  const charset = val(
    root.children.find((node) => node.tag === "HEAD"),
    "CHAR",
  );
  if (charset && !["UTF-8", "UNICODE", "ASCII"].includes(charset.toUpperCase()))
    warnings.push(`The file declares ${charset}. Re-export as UTF-8 to preserve names correctly.`);
  const records = root.children.filter((node) => node.tag === "INDI");
  if (records.length > 1500) throw new Error("Import at most 1,500 people at a time.");
  const notes = new Map(
    root.children.filter((node) => node.tag === "NOTE").map((node) => [node.xref, continued(node)]),
  );
  const notesOf = (node: GedNode | undefined) =>
    (node?.children ?? [])
      .filter((entry) => entry.tag === "NOTE")
      .map((entry) => notes.get(entry.value.trim()) ?? continued(entry));
  const seen = new Set<string>();
  const persons = records.flatMap((node) => {
    if (isPhotoFolder(node)) {
      warnings.push(
        "Skipped MyHeritage’s “Unassociated photos” entry because it is a photo folder, not a relative.",
      );
      return [];
    }
    if (!node.xref || seen.has(node.xref)) {
      warnings.push("Skipped a person with a missing or repeated record reference.");
      return [];
    }
    seen.add(node.xref);
    const draft = person(node.xref);
    const name = child(node, "NAME");
    const written = name?.value ?? "";
    const slashed = written.match(/\/([^/]*)\//)?.[1]?.trim() ?? "";
    const birthSurname = val(name, "SURN").trim();
    draft.married_surname = (val(node, "_MARNM") || val(name, "_MARNM")).trim();
    // MyHeritage can write the married name between the slashes and keep the birth surname in SURN.
    const slashedIsMarried =
      !!slashed && slashed.toLowerCase() === draft.married_surname.toLowerCase();
    const surname = (slashedIsMarried && birthSurname) || slashed || birthSurname;
    draft.full_name =
      val(name, "_FULLNAME").trim() ||
      givenNamesOf(name) ||
      written.replace(/\//g, " ").replace(/\s+/g, " ").trim() ||
      [val(name, "GIVN"), surname].filter(Boolean).join(" ");
    if (!draft.full_name) {
      draft.full_name = "Name not recorded";
      warnings.push(`${node.xref}: name not recorded; please review.`);
    }
    draft.surname = surname;
    draft.maiden_surname =
      node.children
        .find(
          (entry) =>
            entry !== name && entry.tag === "NAME" && /^maiden$/i.test(val(entry, "TYPE").trim()),
        )
        ?.value.match(/\/([^/]*)\//)?.[1]
        ?.trim() ?? "";
    draft.gedcom_uid = val(node, "_UID").trim() || null;
    draft.gender = genderOf(val(node, "SEX"));
    const birth = child(node, "BIRT"),
      death = child(node, "DEAT"),
      burial = child(node, "BURI");
    const born = parseGedcomDate(val(birth, "DATE")),
      died = parseGedcomDate(val(death, "DATE"));
    Object.assign(draft, dateFields("birth", born.date), dateFields("death", died.date));
    draft.birth_place = val(birth, "PLAC");
    draft.resting_place = val(burial, "PLAC");
    draft.is_living =
      (!death ||
        (death.value.toUpperCase() === "N" && !val(death, "DATE") && !val(death, "PLAC"))) &&
      !burial;
    const biography = [node, birth, death, burial].flatMap(notesOf);
    if (val(burial, "DATE")) biography.push(`Burial date: ${val(burial, "DATE")}`);
    if (dateWords(born.note)) biography.push(`Birth date: ${born.note}`);
    if (dateWords(died.note)) biography.push(`Passing date: ${died.note}`);
    if (val(death, "PLAC")) biography.push(`Place of passing: ${val(death, "PLAC")}`);
    const age = val(death, "AGE").trim().toLowerCase();
    if (age) biography.push(`Age at passing: ${age === "0" ? "under 1 year" : age}`);
    if (val(death, "CAUS")) biography.push(`Cause of passing: ${val(death, "CAUS")}`);
    for (const residence of node.children.filter((entry) => entry.tag === "RESI")) {
      if (val(residence, "PLAC")) biography.push(`Residence: ${val(residence, "PLAC")}`);
    }
    draft.biography = biography.filter(Boolean).join("\n\n");
    return [draft];
  });
  warnings.push(...omittedDetails(root));
  separateSharedIds(persons, warnings);
  const peopleNodes = new Map(records.map((node) => [node.xref, node]));
  const peopleByRef = new Map(persons.map((draft) => [draft.ref, draft]));
  if (persons.some((draft) => !draft.gedcom_uid))
    warnings.push(
      "Some people have no stable import identifier. Record references are local to this file; review possible matches instead of merging them automatically.",
    );
  const relationships: ImportRelationship[] = [];
  for (const family of root.children.filter((node) => node.tag === "FAM")) {
    const father = val(family, "HUSB"),
      mother = val(family, "WIFE");
    // Setlogo marks parents whose partnership nobody recorded, so none is invented on the way back.
    const paired =
      peopleByRef.has(father) &&
      peopleByRef.has(mother) &&
      father !== mother &&
      !child(family, "_NOUNION");
    const fatherUid = peopleByRef.get(father)?.gedcom_uid;
    const motherUid = peopleByRef.get(mother)?.gedcom_uid;
    const group = paired
      ? groupId(
          JSON.stringify([
            fatherUid && motherUid ? "stable" : namespace,
            fatherUid && motherUid ? [fatherUid, motherUid].sort() : [father, mother].sort(),
            val(family, "_UID") || family.xref,
          ]),
        )
      : null;
    if (paired) {
      const link = relationship(father, mother, "spouse", group);
      const marriage = child(family, "MARR"),
        divorce = child(family, "DIV");
      const events = family.children.filter((node) => node.tag === "EVEN");
      const eventLike = (words: RegExp) => events.find((node) => words.test(val(node, "TYPE")));
      const separation = eventLike(/^\s*separat/i);
      const widowed = eventLike(/^\s*widow/i);
      const ended = divorce ?? eventLike(/^\s*divorc/i);
      const finish = ended ?? separation ?? widowed;
      // A missing marriage record does not mean the couple never married, so only an explicit
      // statement makes them unmarried; otherwise the partnership type stays unrecorded.
      const unmarried = marriage
        ? undefined
        : eventLike(/REL_PARTNERS|unmarried|not married|common[- ]law/i);
      const begun = marriage ?? unmarried;
      if (unmarried) link.relationship_subtype = "unmarried_partner";
      if (ended && unmarried) link.status_code = "former";
      else if (ended) link.relationship_subtype = "former_spouse";
      else if (separation) link.status_code = "separated";
      else if (widowed) link.status_code = "widowed";
      const type = marriageType(val(marriage, "TYPE"));
      Object.assign(link, type);
      link.start_year = parseGedcomDate(val(begun, "DATE")).date.year;
      link.end_year = parseGedcomDate(val(finish, "DATE")).date.year;
      link.location = val(begun, "PLAC");
      link.certainty = certaintyOf(val(family, "_CERT"));
      // Nothing is left to note about an event that only says "Unmarried" and perhaps a year.
      const plain =
        /^unmarried$/i.test(val(unmarried, "TYPE").trim()) && !dateNote("", unmarried)
          ? unmarried
          : undefined;
      link.notes = [
        marriage &&
          !val(marriage, "DATE") &&
          !type.union_type_code &&
          "Marriage recorded, date not given",
        dateNote("Marriage date", marriage),
        dateNote(ended ? "Divorce date" : separation ? "Separation date" : "Widowed", finish),
        ...events
          .filter((node) => node !== finish && node !== plain)
          .map((node) => eventNote(node)),
        ...[marriage, divorce, ...events, family].flatMap(notesOf),
      ]
        .filter(Boolean)
        .join("\n");
      relationships.push(link);
    }
    for (const entry of family.children.filter((node) => node.tag === "CHIL")) {
      const famc = peopleNodes
        .get(entry.value)
        ?.children.find((node) => node.tag === "FAMC" && node.value === family.xref);
      const pedigree = val(famc, "PEDI") || val(entry, "PEDI");
      for (const [parent, code, side] of [
        [father, "_FREL", "_F"],
        [mother, "_MREL", "_M"],
      ]) {
        if (!parent) continue;
        const link = relationship(parent, entry.value, "parent", group);
        link.relationship_subtype = parentType(
          val(famc, code ?? "") ||
            val(entry, code ?? "") ||
            val(peopleNodes.get(entry.value), code ?? "") ||
            pedigree,
        );
        link.certainty = certaintyOf(val(entry, `${side}CERT`));
        link.notes = continued(child(entry, `${side}NOTE`));
        relationships.push(link);
      }
    }
  }
  return cleanImport({ persons, relationships, warnings });
}

/** Quoted CSV fields may contain separators, escaped quotes and newlines. */
function csvRows(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, "");
  // Count only separators outside quoted cells in the header.
  let quotes = false,
    commas = 0,
    semicolons = 0;
  for (const char of input) {
    if (char === '"') quotes = !quotes;
    if (!quotes && (char === "\n" || char === "\r")) break;
    if (!quotes && char === ",") commas++;
    if (!quotes && char === ";") semicolons++;
  }
  const delimiter = semicolons > commas ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false;
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (char === '"') {
      if (quoted && input[index + 1] === '"') {
        field += '"';
        index++;
      } else if (!field || quoted) quoted = !quoted;
      else throw new Error("A CSV quote is misplaced. Use the template or export as standard CSV.");
    } else if (char === delimiter && !quoted) {
      row.push(field);
      field = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && input[index + 1] === "\n") index++;
      row.push(field);
      if (row.some((item) => item.trim())) rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (quoted) throw new Error("The CSV has an unclosed quoted field.");
  row.push(field);
  if (row.some((item) => item.trim())) rows.push(row);
  return rows;
}
/** Setlogo's own exports add these after the template's columns, for details it has no room for. */
export const extraSpreadsheetColumns = [
  "maiden_surname",
  "birth_place",
  "resting_place",
  "is_living",
  "marriage_type",
  "marriage_date",
  "divorce_date",
  "other_parents",
  "other_parent_types",
  "gedcom_uid",
];
/** Added to an export only when its Owner chooses to include phone numbers. */
export const phoneColumn = "phone_number";
/** Spreadsheet columns kept as labelled notes, because imports never create clan profiles. */
export const culturalColumns = [
  ["clan_name", "Clan"],
  ["maternal_clan_name", "Maternal clan"],
  ["praise_name", "Praise name"],
  ["home_village", "Home village"],
  ["town_city", "Town / city"],
  ["province", "Province"],
] as const;
export const spreadsheetColumns = [
  "row_id",
  "full_name",
  "surname",
  "married_surname",
  "gender",
  "birth_date",
  "death_date",
  "father",
  "mother",
  "parent_type",
  "spouse",
  "spouse_status",
  "clan_name",
  "maternal_clan_name",
  "praise_name",
  "home_village",
  "town_city",
  "province",
  "biography",
];
// Excel runs a cell that starts with one of these as a formula; an apostrophe keeps it as text.
const formulaLike = /^'*[=+\-@\t]/;
export const guardFormula = (value: string) => (formulaLike.test(value) ? `'${value}` : value);
const unguardFormula = (value: string) =>
  value.startsWith("'") && formulaLike.test(value) ? value.slice(1) : value;
export const csvCell = (value: string) =>
  /[",;\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
export function generateCsvTemplate() {
  const examples: Record<string, string>[] = [
    {
      row_id: "G1",
      full_name: "Thandi Mokoena",
      surname: "Mokoena",
      gender: "F",
      birth_date: "1942",
      clan_name: "Mokoena",
      praise_name: "Mohlalefi",
      home_village: "Ga-Mphahlele",
      town_city: "Polokwane",
      province: "Limpopo",
      biography:
        "Fictional grandparent example — replace with your family’s details. Sepedi: ditšo.",
    },
    {
      row_id: "P1",
      full_name: "Lerato Mokoena",
      surname: "Mokoena",
      gender: "F",
      birth_date: "c. 1970",
      mother: "G1",
      parent_type: "biological",
      clan_name: "Mokoena",
      maternal_clan_name: "Dube",
      home_village: "Marble Hall",
      province: "Limpopo",
      biography: "Fictional parent example.",
    },
    {
      row_id: "C1",
      full_name: "Neo Mokoena",
      surname: "Mokoena",
      gender: "M",
      birth_date: "2000-09-19",
      mother: "P1",
      parent_type: "biological",
      clan_name: "Mokoena",
      maternal_clan_name: "Dube",
      town_city: "Pretoria",
      province: "Gauteng",
      biography: "Fictional child example.",
    },
  ];
  return (
    "\uFEFF" +
    [
      spreadsheetColumns.join(","),
      ...examples.map((row) => spreadsheetColumns.map((key) => csvCell(row[key] ?? "")).join(",")),
    ].join("\r\n") +
    "\r\n"
  );
}
export type SpreadsheetCell = string | number | boolean | Date | null | undefined;
export type SpreadsheetOptions = { createMissingPlaceholders?: boolean; namespace?: string };
/** Excel date cells represent a calendar date at UTC midnight, not a local-time instant. */
export function normaliseSpreadsheetCell(value: SpreadsheetCell): string {
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime()))
      throw new Error("The spreadsheet contains an invalid date cell.");
    return `${String(value.getUTCFullYear()).padStart(4, "0")}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
  }
  return value === null || value === undefined ? "" : String(value);
}
function spreadsheetDate(value: string) {
  const decade = value.match(/^(\d{3})0s$/i);
  if (decade)
    return {
      date: { year: Number(decade[1]) * 10, month: null, day: null, precision: "decade" },
      note: "",
    };
  return parseGedcomDate(value.replace(/^(?:circa\s+|c\.?\s*(?=\d))/i, "ABT "));
}
const normaliseHeader = (value: string) =>
  value
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
const normaliseName = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");
/** Several partners share one cell, so "1960; 1975" holds one answer each and "1960" is for all. */
const answerAt = (value: string, position: number) => {
  const answers = value.split(/[;|]/).map((item) => item.trim());
  return (answers.length > 1 ? answers[position] : answers[0]) ?? "";
};
const splitPartners = (value: string) =>
  value
    .split(/[;|]/)
    .map((item) => item.trim())
    .filter(Boolean);

/** The given parent links that lie on a circle once every parent link is followed. */
function circularParents(links: ImportRelationship[], among: Set<ImportRelationship>) {
  const children = new Map<string, string[]>();
  for (const link of links)
    if (link.relationship_type === "parent")
      children.set(link.from, [...(children.get(link.from) ?? []), link.to]);
  return [...among].filter((link) => {
    const below = new Set([link.to]);
    for (const ref of below) for (const next of children.get(ref) ?? []) below.add(next);
    return below.has(link.from);
  });
}

/** One mapping for Excel and CSV; local row ids never become cross-file identifiers. */
export function parseSpreadsheetRows(
  input: SpreadsheetCell[][],
  options: SpreadsheetOptions = {},
): TreeImport {
  const [rawHeader, ...rawRows] = input;
  const header = rawHeader?.map((cell) => normaliseHeader(normaliseSpreadsheetCell(cell))) ?? [];
  if (!header.includes("full_name") || (!header.includes("row_id") && !header.includes("ref")))
    throw new Error(
      "The spreadsheet needs row_id (or ref) and full_name columns. Download the template for the column names.",
    );
  if (new Set(header).size !== header.length)
    throw new Error("The spreadsheet repeats a column name.");
  const rows = rawRows.filter((row) => row.some((cell) => normaliseSpreadsheetCell(cell).trim()));
  if (rows.length > 1500) throw new Error("Import at most 1,500 people at a time.");
  const namespace = options.namespace ?? crypto.randomUUID();
  const warnings: string[] = [],
    relationships: ImportRelationship[] = [];
  const records = rows.map((row, index) => {
    if (
      row.length > header.length &&
      row.slice(header.length).some((cell) => normaliseSpreadsheetCell(cell).trim())
    )
      throw new Error(`Spreadsheet row ${index + 2} has the wrong number of fields.`);
    return Object.fromEntries(
      header.map((key, offset) => [key, normaliseSpreadsheetCell(row[offset])]),
    );
  });
  const read = (row: Record<string, string>, key: string) => row[key]?.trim() ?? "";
  const persons = records.map((row, index) => {
    const draft = person(read(row, "row_id") || read(row, "ref"));
    if (!draft.ref || !read(row, "full_name"))
      throw new Error(`Spreadsheet row ${index + 2} needs a reference and name.`);
    draft.full_name = read(row, "full_name");
    draft.gedcom_uid = read(row, "gedcom_uid") || null;
    draft.surname = read(row, "surname");
    draft.married_surname = read(row, "married_surname");
    draft.maiden_surname = read(row, "maiden_surname");
    draft.gender = genderOf(read(row, "gender"));
    draft.birth_place = read(row, "birth_place");
    draft.resting_place = read(row, "resting_place");
    const birth = spreadsheetDate(read(row, "birth_date")),
      death = spreadsheetDate(read(row, "death_date"));
    Object.assign(draft, dateFields("birth", birth.date), dateFields("death", death.date));
    const living = read(row, "is_living").toLowerCase();
    if (living && !["true", "false", "yes", "no", "1", "0"].includes(living))
      throw new Error(`Spreadsheet row ${index + 2}: is_living must be true or false.`);
    draft.is_living = living
      ? ["true", "yes", "1"].includes(living)
      : !read(row, "death_date") && !draft.resting_place;
    if (draft.is_living && read(row, "death_date"))
      throw new Error(
        `Spreadsheet row ${index + 2} marks someone living but gives a passing date.`,
      );
    const phone = unguardFormula(read(row, phoneColumn));
    // Kept only for someone living, and only when it can be rung.
    if (phone && draft.is_living) {
      if (toWhatsAppUrl(phone)) draft.phone_number = phone;
      else warnings.push(`${draft.full_name}: the phone number could not be read and is left out.`);
    }
    draft.biography = [
      row["biography"] ?? "",
      ...culturalColumns.map(([key, label]) =>
        read(row, key) ? `${label}: ${read(row, key)}` : "",
      ),
      dateWords(birth.note) && `Birth date: ${birth.note}`,
      dateWords(death.note) && `Passing date: ${death.note}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    if (birth.note.startsWith("Unrecognised") || birth.note.startsWith("Invalid"))
      warnings.push(`${draft.full_name}: ${birth.note}`);
    if (death.note.startsWith("Unrecognised") || death.note.startsWith("Invalid"))
      warnings.push(`${draft.full_name}: ${death.note}`);
    return draft;
  });
  if (new Set(persons.map((draft) => draft.ref)).size !== persons.length)
    throw new Error("Each imported person needs a unique reference.");
  separateSharedIds(persons, warnings);
  const byRef = new Map(persons.map((draft) => [draft.ref, draft]));
  const byName = new Map<string, ImportPerson[]>();
  for (const draft of persons) {
    const key = normaliseName(draft.full_name);
    byName.set(key, [...(byName.get(key) ?? []), draft]);
  }
  let placeholders = 0;
  const resolve = (
    value: string,
    owner: ImportPerson,
    kind: string,
    idsOnly: boolean,
  ): ImportPerson | undefined => {
    if (!value) return undefined;
    const exact = byRef.get(value);
    if (exact) return exact;
    // A relative with the owner's own name, or a parent born no earlier than the child, is a
    // namesake rather than the person meant.
    const candidates = idsOnly
      ? []
      : (byName.get(normaliseName(value)) ?? []).filter(
          (candidate) =>
            candidate !== owner &&
            (kind === "spouse" ||
              candidate.birth_year === null ||
              owner.birth_year === null ||
              candidate.birth_year < owner.birth_year),
        );
    if (candidates.length === 1) return candidates[0];
    if (candidates.length > 1) {
      warnings.push(
        `${owner.full_name}: ambiguous ${kind} name “${value}” matches ${candidates.length} rows. Use row_id; no link was created.`,
      );
      return undefined;
    }
    if (idsOnly || options.createMissingPlaceholders === false) {
      warnings.push(
        `${owner.full_name}: ${kind} “${value}” is missing from the file; no link was created.`,
      );
      return undefined;
    }
    if (persons.length >= 1500)
      throw new Error("Import at most 1,500 people including placeholder relatives.");
    let ref = `placeholder-${++placeholders}`;
    while (byRef.has(ref)) ref = `placeholder-${++placeholders}`;
    const draft = person(ref);
    draft.full_name = value;
    draft.biography = "Placeholder relative named in the spreadsheet; details need family review.";
    persons.push(draft);
    byRef.set(ref, draft);
    byName.set(normaliseName(value), [...(byName.get(normaliseName(value)) ?? []), draft]);
    warnings.push(
      `Auto-created placeholder relative “${value}” from a named ${kind}. Please check their details and permission.`,
    );
    return draft;
  };
  const namedParents = new Set<ImportRelationship>();
  for (const [index, row] of records.entries()) {
    const draft = persons[index];
    if (!draft) continue;
    for (const kind of ["father", "mother"] as const) {
      const legacy = !read(row, kind) && !!read(row, `${kind}_ref`);
      const written = read(row, kind) || read(row, `${kind}_ref`);
      const byId = byRef.has(written);
      const parent = resolve(written, draft, kind, legacy);
      if (parent) {
        const link = relationship(parent.ref, draft.ref, "parent");
        link.relationship_subtype = parentType(
          answerAt(
            read(row, "parent_type") || read(row, "parentage_type"),
            kind === "father" ? 0 : 1,
          ),
        );
        relationships.push(link);
        if (!byId) namedParents.add(link);
      }
    }
    for (const [position, written] of splitPartners(read(row, "other_parents")).entries()) {
      const parent = resolve(written, draft, "parent", false);
      if (!parent) continue;
      const link = relationship(parent.ref, draft.ref, "parent");
      link.relationship_subtype = parentType(answerAt(read(row, "other_parent_types"), position));
      relationships.push(link);
      if (!byRef.has(written)) namedParents.add(link);
    }
    const legacy = !read(row, "spouse") && !!read(row, "spouse_ref");
    for (const [position, value] of splitPartners(
      read(row, "spouse") || read(row, "spouse_ref"),
    ).entries()) {
      const partner = resolve(value, draft, "spouse", legacy);
      if (!partner) continue;
      const stable = !!draft.gedcom_uid && !!partner.gedcom_uid;
      const pair = stable
        ? [draft.gedcom_uid, partner.gedcom_uid].sort()
        : [draft.ref, partner.ref].sort();
      const link = relationship(
        draft.ref,
        partner.ref,
        "spouse",
        groupId(JSON.stringify([stable ? "stable" : namespace, pair, read(row, "union_group")])),
      );
      const [startDate = "", endDate = "", type = "", status = ""] = [
        "marriage_date",
        "divorce_date",
        "marriage_type",
        "spouse_status",
      ].map((key) => answerAt(read(row, key), position));
      const start = spreadsheetDate(startDate),
        end = spreadsheetDate(endDate);
      link.start_year = start.date.year;
      link.end_year = end.date.year;
      link.location = read(row, "marriage_place");
      Object.assign(link, marriageType(type));
      const unmarried = /^unmarried/i.test(type) || /^unmarried/i.test(status);
      const said = status.toLowerCase();
      if (unmarried) link.relationship_subtype = "unmarried_partner";
      if (["former", "former_spouse", "divorced"].includes(said) || endDate) {
        if (unmarried) link.status_code = "former";
        else link.relationship_subtype = "former_spouse";
      } else if (said === "separated" || said === "widowed") link.status_code = said;
      else if (said && !unmarried && !["current", "spouse", "married"].includes(said))
        warnings.push(
          `${draft.full_name}: unknown spouse_status “${said}”; partnership retained as current.`,
        );
      link.notes = [start.note, end.note].filter(Boolean).join("\n");
      relationships.push(link);
    }
  }
  // When names alone make a circle, one of them means a different relative, and which is a guess.
  const guessed = circularParents(relationships, namedParents);
  for (const link of guessed) {
    relationships.splice(relationships.indexOf(link), 1);
    const [parent, child] = [byRef.get(link.from)?.full_name, byRef.get(link.to)?.full_name];
    warnings.push(
      `${child}: the parent name “${parent}” would create circular ancestry, because ${parent} is also recorded below ${child}. They may be two relatives with one name. Use row_id; no link was created.`,
    );
  }
  // An explicit partnership can supply the parents' union without inventing another partnership.
  for (const row of records) {
    const childRef = read(row, "row_id") || read(row, "ref");
    const parents = relationships.filter(
      (link) => link.relationship_type === "parent" && link.to === childRef,
    );
    if (parents.length === 2) {
      const first = parents[0],
        second = parents[1];
      const union = relationships.find(
        (link) =>
          link.relationship_type === "spouse" &&
          ((link.from === first?.from && link.to === second?.from) ||
            (link.from === second?.from && link.to === first?.from)),
      );
      if (union) for (const parent of parents) parent.union_group_id = union.union_group_id;
    }
  }
  if (persons.some((draft) => !draft.gedcom_uid))
    warnings.push(
      "Some people have no stable import identifier. Record references are local to this file; review possible matches instead of merging them automatically.",
    );
  const placeholderCount = persons.filter(
    (draft) =>
      draft.biography ===
      "Placeholder relative named in the spreadsheet; details need family review.",
  ).length;
  return cleanImport({ persons, relationships, warnings, placeholderCount });
}
export function parseCsv(
  text: string,
  namespace: string = crypto.randomUUID(),
  options: SpreadsheetOptions = {},
): TreeImport {
  const rows = csvRows(text).map((row) => row.map(unguardFormula));
  return parseSpreadsheetRows(rows, { ...options, namespace });
}

/** An identifier two people share identifies neither, and would save both as one relative. */
function separateSharedIds(persons: ImportPerson[], warnings: string[]) {
  const byUid = new Map<string, ImportPerson[]>();
  for (const draft of persons)
    if (draft.gedcom_uid)
      byUid.set(draft.gedcom_uid, [...(byUid.get(draft.gedcom_uid) ?? []), draft]);
  for (const sharing of byUid.values()) {
    if (sharing.length < 2) continue;
    for (const draft of sharing) draft.gedcom_uid = null;
    warnings.push(
      `${sharing.map((draft) => draft.full_name).join(" and ")} share one import identifier in this file, so it was left out to keep them as separate relatives.`,
    );
  }
}

function cleanImport(result: TreeImport): TreeImport {
  for (const draft of result.persons) draft.full_name = getPersonGivenNames(draft);
  const refs = new Set(result.persons.map((draft) => draft.ref));
  if (refs.size !== result.persons.length)
    throw new Error("Each imported person needs a unique reference.");
  const names = new Map(result.persons.map((draft) => [draft.ref, draft.full_name]));
  const nameOf = (ref: string) => names.get(ref) ?? `someone missing from the file (${ref})`;
  const linkName = (link: ImportRelationship) =>
    link.relationship_type === "parent"
      ? `${nameOf(link.from)} as a parent of ${nameOf(link.to)}`
      : `the partnership of ${nameOf(link.from)} and ${nameOf(link.to)}`;
  const adjacency = new Map<string, string[]>(),
    seen = new Set<string>();
  const clean: ImportRelationship[] = [];
  for (const link of result.relationships) {
    if (!refs.has(link.from) || !refs.has(link.to)) {
      result.warnings.push(`Skipped ${linkName(link)}: a person is missing from the file.`);
      continue;
    }
    if (link.from === link.to) {
      result.warnings.push(`Skipped a self-link for ${nameOf(link.from)}.`);
      continue;
    }
    const key =
      link.relationship_type === "spouse"
        ? `union:${link.union_group_id}`
        : `parent:${link.from}:${link.to}`;
    if (seen.has(key)) continue;
    if (link.relationship_type === "parent") {
      const visited = new Set<string>(),
        queue = [link.to];
      while (queue.length) {
        const next = queue.pop();
        if (!next || visited.has(next)) continue;
        visited.add(next);
        queue.push(...(adjacency.get(next) ?? []));
      }
      if (visited.has(link.from)) {
        result.warnings.push(
          `Skipped ${linkName(link)}: it would create circular ancestry, because ${nameOf(link.to)} is already an ancestor of ${nameOf(link.from)} in this file. Please check these relatives.`,
        );
        continue;
      }
      const children = adjacency.get(link.from) ?? [];
      children.push(link.to);
      adjacency.set(link.from, children);
    }
    seen.add(key);
    clean.push(link);
  }
  if (clean.length > 4000) throw new Error("Import at most 4,000 connections at a time.");
  result.warnings.push(...unlikelyLiving(result.persons, clean));
  return { ...result, relationships: clean };
}
/** Files often leave a passing out, which reads as "living"; dates in the tree can contradict it. */
function unlikelyLiving(persons: ImportPerson[], links: ImportRelationship[]): string[] {
  const children = new Map<string, string[]>();
  for (const link of links)
    if (link.relationship_type === "parent" && link.relationship_subtype === "biological")
      children.set(link.from, [...(children.get(link.from) ?? []), link.to]);
  const people = new Map(persons.map((draft) => [draft.ref, draft]));
  const known = new Map<string, number>();
  // A parent is at least 12 years older than a child; cleanImport already removed ancestry loops.
  const bornBy = (ref: string): number => {
    const saved = known.get(ref);
    if (saved !== undefined) return saved;
    const year =
      people.get(ref)?.birth_year ??
      Math.min(Infinity, ...(children.get(ref) ?? []).map((id) => bornBy(id) - 12));
    known.set(ref, year);
    return year;
  };
  const oldest = new Date().getFullYear() - 110;
  return persons
    .filter((draft) => draft.is_living && bornBy(draft.ref) < oldest)
    .map(
      (draft) =>
        `${draft.full_name} is marked as living because the file records no passing, but family dates suggest they were born by ${bornBy(draft.ref)}. Please check this after importing.`,
    );
}
export function parseTreeImport(
  text: string,
  filename: string,
  options: SpreadsheetOptions = {},
): TreeImport {
  if (text.length > 15_000_000) throw new Error("Choose an import file no larger than 15 MB.");
  if (/\.csv$/i.test(filename)) return parseCsv(text, options.namespace, options);
  if (/\.(ged|gedcom)$/i.test(filename)) return parseGedcom(text);
  throw new Error("Choose a GEDCOM (.ged) or CSV (.csv) file.");
}

type MatchPerson = {
  id: string;
  full_name: string;
  surname: string;
  married_surname?: string;
  birth_year: number | null;
  gedcom_uid?: string | null;
};
/**
 * Suggestions only. Names never silently merge people; the user chooses each existing-person match.
 * Similar names count in any order and under a birth or married surname, unless birth years disagree.
 */
export function findImportMatches<T extends MatchPerson>(incoming: ImportPerson[], existing: T[]) {
  // Setlogo exports someone who never had an import identifier under their own saved id.
  const byUid = new Map([
    ...existing.map((saved) => [saved.id, saved] as const),
    ...existing.flatMap((saved) => (saved.gedcom_uid ? [[saved.gedcom_uid, saved] as const] : [])),
  ]);
  const findSimilar = similarPeopleFinder(existing);
  const found = incoming.flatMap((draft) => {
    const imported = draft.gedcom_uid ? byUid.get(draft.gedcom_uid) : undefined;
    if (imported) return [{ ref: draft.ref, matches: [imported], exactUid: true }];
    // Same-named relatives a year or two apart are often one person remembered differently.
    const near = (saved: T) =>
      saved.birth_year === null ||
      draft.birth_year === null ||
      Math.abs(saved.birth_year - draft.birth_year) <= 2;
    const matches = new Set(findSimilar(draft, near));
    if (draft.married_surname)
      for (const saved of findSimilar({ ...draft, surname: draft.married_surname }, near))
        matches.add(saved);
    return matches.size ? [{ ref: draft.ref, matches: [...matches], exactUid: false }] : [];
  });
  // Names repeat down a family. Once someone in the file is clearly this saved relative, a
  // namesake with no birth year is far more likely a grandfather or cousin than the same person.
  const birthYear = new Map(incoming.map((draft) => [draft.ref, draft.birth_year]));
  const clear = new Set(
    found.flatMap(({ ref, matches, exactUid }) =>
      matches.filter(
        (saved) =>
          exactUid || (saved.birth_year !== null && saved.birth_year === birthYear.get(ref)),
      ),
    ),
  );
  return found.flatMap((suggestion) => {
    if (suggestion.exactUid || birthYear.get(suggestion.ref) !== null) return [suggestion];
    const matches = suggestion.matches.filter((saved) => !clear.has(saved));
    return matches.length ? [{ ...suggestion, matches }] : [];
  });
}

/**
 * The people in the file whose links to saved relatives would together make someone their own
 * ancestor, which the database refuses. `links` maps a person in the file to a saved relative.
 */
export function findCircularMatches(
  relationships: TreeImport["relationships"],
  links: Record<string, string>,
  savedParentLinks: { parent_person_id: string; child_person_id: string }[],
): string[] {
  const children = new Map<string, string[]>();
  const add = (parent: string, child: string) =>
    children.set(parent, [...(children.get(parent) ?? []), child]);
  const inFile = (ref: string) => (links[ref] ? `saved:${links[ref]}` : `file:${ref}`);
  for (const link of relationships)
    if (link.relationship_type === "parent") add(inFile(link.from), inFile(link.to));
  for (const link of savedParentLinks)
    add(`saved:${link.parent_person_id}`, `saved:${link.child_person_id}`);
  // The file and the saved tree are each free of circles, so any circle passes a linked person.
  for (const start of new Set(
    Object.values(links)
      .filter(Boolean)
      .map((id) => `saved:${id}`),
  )) {
    const cameFrom = new Map<string, string>();
    const queue = [start];
    for (const current of queue)
      for (const child of children.get(current) ?? []) {
        if (cameFrom.has(child)) continue;
        cameFrom.set(child, current);
        queue.push(child);
      }
    if (!cameFrom.has(start)) continue;
    const circle = new Set([start]);
    for (let at = cameFrom.get(start); at && at !== start; at = cameFrom.get(at)) circle.add(at);
    return Object.keys(links).filter((ref) => links[ref] && circle.has(inFile(ref)));
  }
  return [];
}

export type ReplacementBlocker = { label: string; names: string[] };

/** The people whose saved links a tree replacement would lose, matching what the database refuses. */
export function findReplacementBlockers(family: {
  people: (Pick<Person, "id" | "full_name" | "clans" | "cultures" | "avatar_storage_path"> &
    Partial<Pick<Person, "surname">>)[];
  media: { person_ids: string[] }[];
  histories: { person_ids: string[]; storyteller_person_id: string | null }[];
  events: { person_ids: string[] }[];
  poetry: { reciter_person_id: string | null }[];
}): ReplacementBlocker[] {
  const { people, media, histories, events, poetry } = family;
  const tagged = (ids: (string | null)[]) => (person: { id: string }) => ids.includes(person.id);
  const groups: [string, (person: (typeof people)[number]) => boolean][] = [
    ["Clan or cultural details", (person) => person.clans.length > 0 || person.cultures.length > 0],
    ["Profile photo", (person) => !!person.avatar_storage_path],
    ["Tagged in photos or files", tagged(media.flatMap((item) => item.person_ids))],
    [
      "Told or mentioned in recordings",
      tagged(histories.flatMap((item) => [...item.person_ids, item.storyteller_person_id])),
    ],
    ["Tagged in timeline events", tagged(events.flatMap((item) => item.person_ids))],
    ["Recited a praise", tagged(poetry.map((item) => item.reciter_person_id))],
  ];
  return groups.flatMap(([label, linked]) => {
    const names = people.filter(linked).map((person) => getPersonDisplayName(person));
    return names.length ? [{ label, names }] : [];
  });
}

const readExcelRows = createClientOnlyFn(async (file: File) => {
  const { readSheet } = await import("read-excel-file/browser");
  return readSheet(file, 1);
});

/** Loaded only after a file selection; never evaluate the Excel reader during SSR. */
export async function parseTreeImportFile(
  file: File,
  options: SpreadsheetOptions = {},
): Promise<TreeImport> {
  if (file.size > 15_000_000) throw new Error("Choose an import file no larger than 15 MB.");
  if (/\.xlsx$/i.test(file.name)) {
    const rows = await readExcelRows(file);
    return parseSpreadsheetRows(rows, options);
  }
  return parseTreeImport(await file.text(), file.name, options);
}
