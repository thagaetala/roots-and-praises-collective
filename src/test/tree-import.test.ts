import { describe, expect, it } from "vitest";
import {
  findImportMatches,
  generateCsvTemplate,
  parseCsv,
  parseSpreadsheetRows,
  normaliseSpreadsheetCell,
  parseGedcom,
  parseGedcomDate,
  parseTreeImport,
} from "@/lib/tree-import";

const header = "0 HEAD\n1 SOUR MyHeritage\n1 GEDC\n2 VERS 5.5.1\n1 CHAR UTF-8\n";
const indi = (id: string, text: string) => `0 @${id}@ INDI\n1 NAME ${text}\n`;
const family = `0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 MARR
2 DATE ABT 1960
2 PLAC Marble Hall
1 DIV
2 DATE 1970
1 CHIL @I3@
0 @F2@ FAM
1 HUSB @I1@
1 WIFE @I4@
1 MARR
2 DATE 1975
1 CHIL @I5@
`;
const fixture =
  header +
  indi("I1", "Sipho /Mokoena/") +
  "1 _UID father-stable\n1 SEX M\n" +
  indi("I2", "Thandi /Dube/") +
  "1 _UID first-partner-stable\n1 _MARNM Mokoena\n1 SEX F\n" +
  indi("I3", "Neo /Mokoena/") +
  "1 FAMC @F1@\n2 PEDI adopted\n" +
  indi("I4", "Lerato /Ndlovu/") +
  "1 _UID second-partner-stable\n" +
  indi("I5", "Palesa /Mokoena/") +
  family +
  "0 TRLR\n";

describe("MyHeritage GEDCOM import quality", () => {
  it("strips a UTF-8 BOM, preserves birth surname, married surname and stable UID separately", () => {
    const result = parseGedcom("\uFEFF" + fixture);
    expect(result.persons[0]).toMatchObject({
      ref: "@I1@",
      gedcom_uid: "father-stable",
      gender: "male",
      full_name: "Sipho Mokoena",
      surname: "Mokoena",
    });
    expect(result.persons[1]).toMatchObject({ surname: "Dube", married_surname: "Mokoena" });
  });
  it("supports CONT/CONC and shared note records without losing line breaks", () => {
    const result = parseGedcom(
      header +
        indi("I1", "Gogo /Dube/") +
        "1 NOTE First\n2 CONC  words\n2 CONT Second line\n3 CONC  continued\n1 NOTE @N1@\n0 @N1@ NOTE Shared\n1 CONT Memory\n",
    );
    expect(result.persons[0]?.biography).toBe(
      "First words\nSecond line continued\n\nShared\nMemory",
    );
  });
  it.each([
    ["19 SEP 1977", 1977, 9, 19, "exact"],
    ["SEP 1977", 1977, 9, null, "month"],
    ["1942", 1942, null, null, "year"],
    ["ABT 1938", 1938, null, null, "circa"],
    ["EST 1940", 1940, null, null, "circa"],
    ["CAL 1940", 1940, null, null, "circa"],
    ["BEF 1980", 1980, null, null, "circa"],
    ["AFT 1920", 1920, null, null, "circa"],
    ["BET 1930 AND 1940", 1930, null, null, "circa"],
  ])("parses %s without claiming false precision", (text, year, month, day, precision) => {
    const result = parseGedcomDate(String(text));
    expect(result.date).toEqual({ year, month, day, precision });
    if (precision === "circa") expect(result.note).toBe(text);
  });
  it("rejects impossible dates while keeping the original words for review", () => {
    expect(parseGedcomDate("31 FEB 1942")).toMatchObject({
      date: { year: null, precision: "unknown" },
      note: "Invalid date: 31 FEB 1942",
    });
    expect(parseGedcomDate("29 FEB 2000").date.day).toBe(29);
    expect(parseGedcomDate("29 FEB 1900").date.year).toBeNull();
  });
  it("keeps burial place, passing place, residence and range dates", () => {
    const result = parseGedcom(
      header +
        indi("I1", "Gogo /Dube/") +
        "1 BIRT\n2 DATE BET 1930 AND 1940\n2 PLAC Ga-Mphahlele\n1 DEAT\n2 DATE BEF 2020\n2 PLAC Polokwane\n1 BURI\n2 DATE 2 JAN 2020\n2 PLAC Family cemetery\n1 RESI\n2 PLAC Marble Hall\n",
    );
    expect(result.persons[0]).toMatchObject({
      birth_year: 1930,
      birth_precision_code: "circa",
      death_year: 2020,
      is_living: false,
      birth_place: "Ga-Mphahlele",
      resting_place: "Family cemetery",
    });
    expect(result.persons[0]?.biography).toContain("BET 1930 AND 1940");
    expect(result.persons[0]?.biography).toContain("Place of passing: Polokwane");
    expect(result.persons[0]?.biography).toContain("Residence: Marble Hall");
    expect(result.persons[0]?.biography).toContain("Burial date: 2 JAN 2020");
  });
  it("preserves two marriages, half-sibling parent pairs and adopted parentage", () => {
    const result = parseGedcom(fixture);
    const unions = result.relationships.filter((link) => link.relationship_type === "spouse");
    expect(unions).toHaveLength(2);
    expect(new Set(unions.map((link) => link.union_group_id)).size).toBe(2);
    expect(unions[0]).toMatchObject({
      relationship_subtype: "former_spouse",
      start_year: 1960,
      end_year: 1970,
      location: "Marble Hall",
    });
    const adopted = result.relationships.filter((link) => link.to === "@I3@");
    expect(adopted).toHaveLength(2);
    expect(
      adopted.every(
        (link) =>
          link.relationship_subtype === "adoptive" &&
          link.union_group_id === unions[0]?.union_group_id,
      ),
    ).toBe(true);
    expect(
      result.relationships
        .filter((link) => link.to === "@I5@")
        .map((link) => link.from)
        .sort(),
    ).toEqual(["@I1@", "@I4@"]);
    expect(parseGedcom(fixture).relationships).toEqual(result.relationships);
  });
  it("reads father/mother foster and step overrides independently", () => {
    const result = parseGedcom(fixture.replace("2 PEDI adopted", "2 _FREL foster\n2 _MREL step"));
    expect(
      result.relationships.find((link) => link.from === "@I1@" && link.to === "@I3@")
        ?.relationship_subtype,
    ).toBe("foster");
    expect(
      result.relationships.find((link) => link.from === "@I2@" && link.to === "@I3@")
        ?.relationship_subtype,
    ).toBe("step");
  });
  it("filters self-links and circular ancestry across three generations with warnings", () => {
    const input =
      header +
      ["A", "B", "C"].map((id) => indi(id, `${id} /Test/`)).join("") +
      "0 @F1@ FAM\n1 HUSB @A@\n1 CHIL @B@\n0 @F2@ FAM\n1 HUSB @B@\n1 CHIL @C@\n0 @F3@ FAM\n1 HUSB @C@\n1 CHIL @A@\n1 CHIL @C@\n";
    const result = parseGedcom(input);
    expect(result.relationships.map((link) => [link.from, link.to])).toEqual([
      ["@A@", "@B@"],
      ["@B@", "@C@"],
    ]);
    expect(result.warnings.join(" ")).toContain("circular ancestry");
    expect(result.warnings.join(" ")).toContain("self-link");
  });
  it("warns about missing people and unsupported character encodings", () => {
    const result = parseGedcom(
      (header + indi("A", "Ada /Test/") + "0 @F1@ FAM\n1 HUSB @A@\n1 CHIL @missing@\n").replace(
        "UTF-8",
        "ANSEL",
      ),
    );
    expect(result.warnings.join(" ")).toContain("UTF-8");
    expect(result.warnings.join(" ")).toContain("missing from the file");
  });
  it("does not invent a marriage event for a partnership or death from DEAT N", () => {
    const result = parseGedcom(
      header +
        indi("A", "Ada /Test/") +
        "1 DEAT N\n" +
        indi("B", "Ben /Test/") +
        "0 @F1@ FAM\n1 HUSB @A@\n1 WIFE @B@\n",
    );
    expect(result.persons[0]?.is_living).toBe(true);
    expect(result.relationships[0]?.relationship_subtype).toBe("unmarried_partner");
  });
});

describe("CSV import and non-blocking matching", () => {
  it("generates a parseable template and handles quoted commas, quotes and newlines", () => {
    expect(parseCsv(generateCsvTemplate()).persons[0]).toMatchObject({
      full_name: "Thandi Mokoena",
      birth_year: 1942,
    });
    const result = parseCsv(
      'ref,full_name,surname,biography,birth_date\r\nI1,"Ada, First",Test,"She said ""hello""\nA second line",19 SEP 1977\r\n',
    );
    expect(result.persons[0]?.biography).toBe('She said "hello"\nA second line');
    expect(result.persons[0]?.full_name).toBe("Ada, First");
  });
  it("supports parent references, former partnerships and separate married surnames", () => {
    const result = parseCsv(
      "ref,full_name,surname,married_surname,father_ref,spouse_ref,marriage_date,divorce_date\nA,Ada Dube,Dube,Mokoena,,B,1960,1970\nB,Ben Mokoena,Mokoena,,,,,\nC,Child Mokoena,Mokoena,,B,,,\n",
    );
    expect(result.persons[0]).toMatchObject({ surname: "Dube", married_surname: "Mokoena" });
    expect(result.relationships).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ relationship_type: "parent", from: "B", to: "C" }),
        expect.objectContaining({
          relationship_type: "spouse",
          relationship_subtype: "former_spouse",
          start_year: 1960,
          end_year: 1970,
        }),
      ]),
    );
  });
  it("rejects malformed CSV, repeated refs and contradictory living/death data", () => {
    expect(() => parseCsv("full_name\nAda")).toThrow("row_id (or ref) and full_name");
    expect(() => parseCsv('ref,full_name\nA,"Ada')).toThrow("unclosed");
    expect(() => parseCsv("ref,full_name\nA,Ada\nA,Ben")).toThrow("unique reference");
    expect(() => parseCsv("ref,full_name,is_living,death_date\nA,Ada,true,1980")).toThrow("living");
  });
  it("suggests UID and accent-insensitive name matches without changing incoming records", () => {
    const incoming = parseCsv(
      "ref,gedcom_uid,full_name,birth_date\nA,stable-A,Lérato Dube,1942",
    ).persons;
    const original = JSON.stringify(incoming);
    expect(
      findImportMatches(incoming, [
        { id: "saved", full_name: "Lerato Dube", surname: "Dube", birth_year: 1942 },
      ])[0]?.matches[0]?.id,
    ).toBe("saved");
    expect(
      findImportMatches(incoming, [
        { id: "different", full_name: "Lerato Dube", surname: "Dube", birth_year: 1980 },
      ]),
    ).toEqual([]);
    expect(
      findImportMatches(incoming, [
        {
          id: "uid",
          full_name: "Updated Name",
          surname: "",
          birth_year: null,
          gedcom_uid: "stable-A",
        },
      ])[0]?.exactUid,
    ).toBe(true);
    expect(JSON.stringify(incoming)).toBe(original);
  });
  it("refuses unknown formats and oversized batches", () => {
    expect(() => parseTreeImport("text", "file.txt")).toThrow("GEDCOM");
    expect(() =>
      parseCsv(
        "ref,full_name\n" + Array.from({ length: 1501 }, (_, i) => `${i},Person ${i}`).join("\n"),
      ),
    ).toThrow("1,500");
  });
  it("never treats local CSV references as cross-file identifiers or union identities", () => {
    const first = parseCsv("ref,full_name,spouse_ref\nI1,Ada,I2\nI2,Ben,I1");
    const second = parseCsv("ref,full_name,spouse_ref\nI1,Carol,I2\nI2,David,I1");
    expect(first.persons.every((person) => person.gedcom_uid === null)).toBe(true);
    expect(second.persons.every((person) => person.gedcom_uid === null)).toBe(true);
    expect(first.relationships[0]?.union_group_id).not.toBe(
      second.relationships[0]?.union_group_id,
    );
    expect(
      findImportMatches(
        second.persons,
        first.persons.map((person) => ({ ...person, id: person.ref })),
      ),
    ).toEqual([]);
  });
  it("never merges GEDCOM xrefs from unrelated files without real UIDs", () => {
    const first = parseGedcom(
      header +
        indi("I1", "Ada /Test/") +
        indi("I2", "Ben /Test/") +
        "0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n",
    );
    const second = parseGedcom(
      header +
        indi("I1", "Carol /Other/") +
        indi("I2", "David /Other/") +
        "0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n",
    );
    expect(first.persons[0]?.gedcom_uid).toBeNull();
    expect(first.relationships[0]?.union_group_id).not.toBe(
      second.relationships[0]?.union_group_id,
    );
  });
  it("keeps CSV unions stable when both partners have real identifiers", () => {
    const csv = "ref,gedcom_uid,full_name,spouse_ref\nI1,real-a,Ada,I2\nI2,real-b,Ben,I1";
    expect(parseCsv(csv).relationships).toEqual(parseCsv(csv).relationships);
  });
});

describe("Excel and enhanced CSV family trees", () => {
  it.each([",", ";"])(
    "reads %s-separated BOM CSV with quoted separators and multiline notes",
    (separator) => {
      const text =
        "\uFEFFRow ID" +
        separator +
        "Full Name" +
        separator +
        "Biography" +
        separator +
        "Clan Name\r\nA" +
        separator +
        '"Mma, Dube; Elder"' +
        separator +
        '"She said ""hello""\nDitšo tša rena"' +
        separator +
        "Bapedi\r\n";
      const result = parseCsv(text);
      expect(result.persons[0]).toMatchObject({
        ref: "A",
        full_name: "Mma, Dube; Elder",
        biography: 'She said "hello"\nDitšo tša rena\n\nClan: Bapedi',
      });
    },
  );
  it("prefers row IDs to names and refuses ambiguous duplicate-name linking", () => {
    const result = parseCsv(
      "row_id,full_name,father,mother\nA,Sipho,,\nB,Sipho,,\nC,Child,A,sipho\nD,A,,\n",
    );
    expect(result.relationships).toEqual([
      expect.objectContaining({ from: "A", to: "C", relationship_type: "parent" }),
    ]);
    expect(result.warnings.join(" ")).toContain("ambiguous mother name “sipho” matches 2 rows");
    expect(result.placeholderCount).toBe(0);
  });
  it("resolves unique case-insensitive full names without placeholders", () => {
    const result = parseCsv("row_id,full_name,father\nA,Sipho Dube,\nC,Neo Dube,  SIPHO DUBE  \n");
    expect(result.relationships[0]).toMatchObject({ from: "A", to: "C" });
    expect(result.placeholderCount).toBe(0);
  });
  it("supports multiple partners, former spouses, adoptive parents and shared named placeholders", () => {
    const result = parseCsv(
      "row_id,full_name,father,parent_type,spouse,spouse_status\nA,Ada,Missing Elder,adoptive,B;Missing Partner,former_spouse;current\nB,Ben,missing elder,foster,,\n",
    );
    expect(result.persons).toHaveLength(4);
    expect(result.placeholderCount).toBe(2);
    expect(result.relationships).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          to: "A",
          relationship_subtype: "adoptive",
          relationship_type: "parent",
        }),
        expect.objectContaining({
          to: "B",
          relationship_subtype: "foster",
          relationship_type: "parent",
        }),
        expect.objectContaining({ from: "A", to: "B", relationship_subtype: "former_spouse" }),
      ]),
    );
    expect(result.relationships.filter((link) => link.relationship_type === "spouse")).toHaveLength(
      2,
    );
    expect(result.warnings.filter((warning) => warning.startsWith("Auto-created"))).toHaveLength(2);
  });
  it("allows placeholders to be disabled without losing rows or guessing links", () => {
    const result = parseCsv(
      "row_id,full_name,father,spouse\nA,Ada,Missing Elder,Missing Partner",
      "test",
      { createMissingPlaceholders: false },
    );
    expect(result.persons).toHaveLength(1);
    expect(result.placeholderCount).toBe(0);
    expect(result.relationships).toEqual([]);
    expect(result.warnings.join(" ")).toContain("no link was created");
  });
  it("never overwrites a real row ID with a generated placeholder", () => {
    const result = parseCsv(
      "row_id,full_name,father\nplaceholder-1,Existing,\nA,Ada,Missing Elder",
    );
    expect(new Set(result.persons.map((person) => person.ref)).size).toBe(3);
    expect(result.placeholderCount).toBe(1);
  });
  it("normalises Date cells with UTC calendar fields even in negative-offset timezones", () => {
    const previous = process.env["TZ"];
    process.env["TZ"] = "America/Los_Angeles";
    try {
      expect(normaliseSpreadsheetCell(new Date("1977-09-19T00:00:00.000Z"))).toBe("1977-09-19");
      const result = parseSpreadsheetRows([
        ["ROW ID", "Full Name", "Birth Date"],
        [1, "Thandi", new Date("1977-09-19T00:00:00.000Z")],
      ]);
      expect(result.persons[0]).toMatchObject({
        ref: "1",
        birth_year: 1977,
        birth_month: 9,
        birth_day: 19,
        birth_precision_code: "exact",
      });
    } finally {
      if (previous === undefined) delete process.env["TZ"];
      else process.env["TZ"] = previous;
    }
  });
  it.each([
    ["1977-09-19", 1977, "exact"],
    ["1942", 1942, "year"],
    ["c. 1938", 1938, "circa"],
    ["1940s", 1940, "decade"],
    ["CAL 1940", 1940, "circa"],
  ])("keeps flexible date %s", (date, year, precision) => {
    const result = parseCsv(`row_id,full_name,birth_date\nA,Ada,${date}`);
    expect(result.persons[0]).toMatchObject({ birth_year: year, birth_precision_code: precision });
  });
  it("retains all cultural and place columns as labelled notes without claiming birthplace", () => {
    const result = parseSpreadsheetRows([
      [
        "row_id",
        "full_name",
        "clan_name",
        "maternal_clan_name",
        "praise_name",
        "home_village",
        "town_city",
        "province",
        "biography",
      ],
      [
        "A",
        "Ada",
        "Dube",
        "Mokoena",
        "Ditšo",
        "Ga-Mphahlele",
        "Polokwane",
        "Limpopo",
        "Family memory",
      ],
    ]);
    expect(result.persons[0]?.biography).toBe(
      "Family memory\n\nClan: Dube\n\nMaternal clan: Mokoena\n\nPraise name: Ditšo\n\nHome village: Ga-Mphahlele\n\nTown / city: Polokwane\n\nProvince: Limpopo",
    );
    expect(result.persons[0]?.birth_place).toBe("");
  });
  it("generates an Excel-ready BOM template with three connected fictional generations", () => {
    const template = generateCsvTemplate();
    expect(template.charCodeAt(0)).toBe(0xfeff);
    expect(template).toContain("ditšo");
    const result = parseCsv(template);
    expect(result.persons).toHaveLength(3);
    expect(result.relationships.map((link) => [link.from, link.to])).toEqual([
      ["G1", "P1"],
      ["P1", "C1"],
    ]);
    expect(result.placeholderCount).toBe(0);
  });
  it("filters self-links and circular spreadsheet ancestry before saving", () => {
    const result = parseCsv("row_id,full_name,father,spouse\nA,Ada,C,A\nB,Ben,A,\nC,Carol,B,");
    expect(result.warnings.join(" ")).toContain("self-link");
    expect(result.warnings.join(" ")).toContain("circular ancestry");
    expect(result.relationships).toHaveLength(2);
  });
  it("limits total relatives including placeholders and rejects duplicate normalised headers", () => {
    expect(() => parseCsv("row_id,Full Name,full_name\nA,Ada,Ada")).toThrow("repeats a column");
    const input = [
      ["row_id", "full_name", "father"],
      ...Array.from({ length: 1500 }, (_, i) => [String(i), `Person ${i}`, `Missing ${i}`]),
    ];
    expect(() => parseSpreadsheetRows(input)).toThrow("1,500 people including placeholder");
  });
});
