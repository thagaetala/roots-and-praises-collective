import type { HeritageDate } from "@/lib/heritage-data";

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
      value: match[4] ?? "",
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
  const seen = new Set<string>();
  const persons = records.flatMap((node) => {
    if (!node.xref || seen.has(node.xref)) {
      warnings.push("Skipped a person with a missing or repeated record reference.");
      return [];
    }
    seen.add(node.xref);
    const draft = person(node.xref);
    const name = child(node, "NAME");
    const written = name?.value ?? "";
    const surname = written.match(/\/([^/]*)\//)?.[1]?.trim() ?? val(name, "SURN");
    draft.full_name =
      written.replace(/\//g, " ").replace(/\s+/g, " ").trim() ||
      [val(name, "GIVN"), surname].filter(Boolean).join(" ");
    if (!draft.full_name) {
      draft.full_name = "Name not recorded";
      warnings.push(`${node.xref}: name not recorded; please review.`);
    }
    draft.surname = surname;
    draft.married_surname = val(node, "_MARNM") || val(name, "_MARNM");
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
    const biography = node.children
      .filter((entry) => entry.tag === "NOTE")
      .map((entry) => notes.get(entry.value.trim()) ?? continued(entry));
    if (val(burial, "DATE")) biography.push(`Burial date: ${val(burial, "DATE")}`);
    if (born.note) biography.push(`Birth date: ${born.note}`);
    if (died.note) biography.push(`Passing date: ${died.note}`);
    if (val(death, "PLAC")) biography.push(`Place of passing: ${val(death, "PLAC")}`);
    for (const residence of node.children.filter((entry) => entry.tag === "RESI")) {
      if (val(residence, "PLAC")) biography.push(`Residence: ${val(residence, "PLAC")}`);
    }
    draft.biography = biography.filter(Boolean).join("\n\n");
    return [draft];
  });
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
    const paired = peopleByRef.has(father) && peopleByRef.has(mother) && father !== mother;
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
      if (!marriage) link.relationship_subtype = "unmarried_partner";
      const start = parseGedcomDate(val(marriage, "DATE")),
        end = parseGedcomDate(val(divorce, "DATE"));
      link.start_year = start.date.year;
      link.end_year = end.date.year;
      link.location = val(marriage, "PLAC");
      if (divorce) link.relationship_subtype = "former_spouse";
      link.notes = [
        start.note && `Marriage date: ${start.note}`,
        end.note && `Divorce date: ${end.note}`,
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
      for (const [parent, code] of [
        [father, "_FREL"],
        [mother, "_MREL"],
      ]) {
        if (!parent) continue;
        const link = relationship(parent, entry.value, "parent", group);
        link.relationship_subtype = parentType(
          val(famc, code ?? "") ||
            val(entry, code ?? "") ||
            val(peopleNodes.get(entry.value), code ?? "") ||
            pedigree,
        );
        relationships.push(link);
      }
    }
  }
  return cleanImport({ persons, relationships, warnings });
}

/** Quoted CSV fields may contain commas, escaped quotes and newlines. */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (char === '"') {
      if (quoted && input[index + 1] === '"') {
        field += '"';
        index++;
      } else if (!field || quoted) quoted = !quoted;
      else throw new Error("A CSV quote is misplaced. Use the template or export as standard CSV.");
    } else if (char === "," && !quoted) {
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
const csvColumns = [
  "ref",
  "gedcom_uid",
  "full_name",
  "surname",
  "married_surname",
  "gender",
  "birth_date",
  "birth_place",
  "death_date",
  "resting_place",
  "is_living",
  "biography",
  "father_ref",
  "mother_ref",
  "parentage_type",
  "spouse_ref",
  "union_group",
  "marriage_date",
  "divorce_date",
  "marriage_place",
];
export function generateCsvTemplate() {
  return (
    csvColumns.join(",") +
    "\r\n" +
    [
      "I1",
      "",
      "Thandi Mokoena",
      "Mokoena",
      "",
      "F",
      "ABT 1942",
      "",
      "",
      "",
      "true",
      "",
      "",
      "",
      "biological",
      "",
      "",
      "",
      "",
      "",
    ].join(",") +
    "\r\n"
  );
}
export function parseCsv(text: string, namespace = crypto.randomUUID()): TreeImport {
  const [header, ...rows] = csvRows(text);
  if (!header || !header.includes("full_name") || !header.includes("ref"))
    throw new Error(
      "The CSV needs ref and full_name columns. Download the template for the column names.",
    );
  if (new Set(header).size !== header.length) throw new Error("The CSV repeats a column name.");
  if (rows.length > 1500) throw new Error("Import at most 1,500 people at a time.");
  const warnings: string[] = [],
    relationships: ImportRelationship[] = [];
  const explicitUids = new Map(
    rows.map((row) => [
      row[header.indexOf("ref")]?.trim() ?? "",
      row[header.indexOf("gedcom_uid")]?.trim() || null,
    ]),
  );
  const persons = rows.map((row, index) => {
    if (row.length !== header.length)
      throw new Error(`CSV row ${index + 2} has the wrong number of fields.`);
    const data = Object.fromEntries(header.map((key, offset) => [key.trim(), row[offset] ?? ""]));
    const read = (key: string) => data[key]?.trim() ?? "";
    const draft = person(read("ref"));
    if (!draft.ref || !read("full_name"))
      throw new Error(`CSV row ${index + 2} needs a reference and name.`);
    draft.full_name = read("full_name");
    draft.gedcom_uid = read("gedcom_uid") || null;
    draft.surname = read("surname");
    draft.married_surname = read("married_surname");
    draft.maiden_surname = read("maiden_surname");
    draft.gender = genderOf(read("gender"));
    draft.birth_place = read("birth_place");
    draft.resting_place = read("resting_place");
    const birth = parseGedcomDate(read("birth_date")),
      death = parseGedcomDate(read("death_date"));
    Object.assign(draft, dateFields("birth", birth.date), dateFields("death", death.date));
    const living = read("is_living").toLowerCase();
    if (living && !["true", "false", "yes", "no", "1", "0"].includes(living))
      throw new Error(`CSV row ${index + 2}: is_living must be true or false.`);
    draft.is_living = living
      ? ["true", "yes", "1"].includes(living)
      : !read("death_date") && !draft.resting_place;
    if (draft.is_living && read("death_date"))
      throw new Error(`CSV row ${index + 2} marks someone living but gives a passing date.`);
    draft.biography = [
      data["biography"] ?? "",
      birth.note && `Birth date: ${birth.note}`,
      death.note && `Passing date: ${death.note}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    for (const parent of [read("father_ref"), read("mother_ref")].filter(Boolean)) {
      const link = relationship(parent, draft.ref, "parent");
      link.relationship_subtype = parentType(read("parentage_type"));
      relationships.push(link);
    }
    if (read("spouse_ref")) {
      const partnerUid = explicitUids.get(read("spouse_ref"));
      const pair =
        draft.gedcom_uid && partnerUid
          ? [draft.gedcom_uid, partnerUid].sort()
          : [draft.ref, read("spouse_ref")].sort();
      const link = relationship(
        draft.ref,
        read("spouse_ref"),
        "spouse",
        groupId(
          JSON.stringify([
            draft.gedcom_uid && partnerUid ? "stable" : namespace,
            pair,
            read("union_group"),
          ]),
        ),
      );
      const start = parseGedcomDate(read("marriage_date")),
        end = parseGedcomDate(read("divorce_date"));
      link.start_year = start.date.year;
      link.end_year = end.date.year;
      link.location = read("marriage_place");
      if (read("divorce_date")) link.relationship_subtype = "former_spouse";
      link.notes = [start.note, end.note].filter(Boolean).join("\n");
      relationships.push(link);
    }
    return draft;
  });
  if (persons.some((draft) => !draft.gedcom_uid))
    warnings.push(
      "Some people have no stable import identifier. Record references are local to this file; review possible matches instead of merging them automatically.",
    );
  return cleanImport({ persons, relationships, warnings });
}

function cleanImport(result: TreeImport): TreeImport {
  const refs = new Set(result.persons.map((draft) => draft.ref));
  if (refs.size !== result.persons.length)
    throw new Error("Each imported person needs a unique reference.");
  const adjacency = new Map<string, string[]>(),
    seen = new Set<string>();
  const clean: ImportRelationship[] = [];
  for (const link of result.relationships) {
    if (!refs.has(link.from) || !refs.has(link.to)) {
      result.warnings.push(`Skipped ${link.from} → ${link.to}: a person is missing from the file.`);
      continue;
    }
    if (link.from === link.to) {
      result.warnings.push(`Skipped a self-link for ${link.from}.`);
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
          `Skipped ${link.from} → ${link.to}: it would create circular ancestry.`,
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
  return { ...result, relationships: clean };
}
export function parseTreeImport(text: string, filename: string): TreeImport {
  if (text.length > 10_000_000) throw new Error("Choose an import file smaller than 10 MB.");
  if (/\.csv$/i.test(filename)) return parseCsv(text);
  if (/\.(ged|gedcom)$/i.test(filename)) return parseGedcom(text);
  throw new Error("Choose a GEDCOM (.ged) or CSV (.csv) file.");
}

type MatchPerson = {
  id: string;
  full_name: string;
  surname: string;
  birth_year: number | null;
  gedcom_uid?: string | null;
};
/** Suggestions only. Names never silently merge people; the user chooses each existing-person match. */
export function findImportMatches(incoming: ImportPerson[], existing: MatchPerson[]) {
  const normalise = (text: string) =>
    text
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  return incoming.flatMap((draft) => {
    const matches = existing.filter(
      (saved) =>
        (draft.gedcom_uid && saved.gedcom_uid === draft.gedcom_uid) ||
        (normalise(saved.full_name) === normalise(draft.full_name) &&
          (saved.birth_year === null ||
            draft.birth_year === null ||
            saved.birth_year === draft.birth_year)),
    );
    return matches.length
      ? [
          {
            ref: draft.ref,
            matches,
            exactUid: matches.some(
              (saved) => Boolean(draft.gedcom_uid) && saved.gedcom_uid === draft.gedcom_uid,
            ),
          },
        ]
      : [];
  });
}
