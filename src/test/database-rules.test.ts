// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseCsv, parseGedcom } from "@/lib/tree-import";

// Runs the project's real migrations in an in-memory Postgres, so these tests
// exercise the same access rules and triggers as the live database.

const migrationsDir = path.resolve(__dirname, "../../drizzle/migrations");
const familyA = "aaaaaaaa-0000-4000-8000-000000000001";
const familyB = "bbbbbbbb-0000-4000-8000-000000000002";
const owner = "11111111-0000-4000-8000-000000000001";
const editor = "22222222-0000-4000-8000-000000000002";
const viewer = "33333333-0000-4000-8000-000000000003";
const outsider = "44444444-0000-4000-8000-000000000004";

// The parts of the hosted platform that the migrations refer to.
const platform = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA auth; CREATE SCHEMA storage; CREATE SCHEMA extensions;
  CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}');
  CREATE TABLE storage.objects (id uuid, bucket_id text, name text, owner uuid, metadata jsonb);
  CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
    AS $$ SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
    AS $$ SELECT (auth.jwt() ->> 'sub')::uuid $$;
  CREATE FUNCTION storage.operation() RETURNS text LANGUAGE sql STABLE
    AS $$ SELECT current_setting('storage.operation', true) $$;
  CREATE FUNCTION storage.allow_any_operation(text[]) RETURNS boolean LANGUAGE sql STABLE
    AS $$ SELECT storage.operation() = ANY ($1) $$;
  GRANT USAGE ON SCHEMA auth, storage, public TO anon, authenticated, service_role;
`;

type FamilyRecord = {
  table: string;
  author?: "created_by" | "uploaded_by";
  /** Text column an Editor changes, when the table has one. */
  text?: string;
  columns: string;
  /** Values after family_id and, when credited, the author. `person()` etc. read earlier rows. */
  values: string;
};

const firstOf = (table: string) =>
  `(SELECT id FROM public.${table} WHERE family_id = $1 ORDER BY created_at, id LIMIT 1)`;
const lastPerson = "(SELECT id FROM public.persons WHERE family_id = $1 AND full_name = 'Child')";
const firstPerson = "(SELECT id FROM public.persons WHERE family_id = $1 AND full_name = 'Parent')";

const records: FamilyRecord[] = [
  { table: "clan_profiles", text: "clan_name", columns: "clan_name", values: "'Test'" },
  {
    table: "clan_surname_variants",
    text: "surname_variant",
    columns: "clan_profile_id, surname_variant",
    values: `${firstOf("clan_profiles")}, 'Test'`,
  },
  {
    table: "person_clan_affiliations",
    columns: "person_id, clan_profile_id, affiliation_type_code",
    values: `${firstPerson}, ${firstOf("clan_profiles")}, 'paternal'`,
  },
  {
    table: "person_cultural_affiliations",
    columns: "person_id, affiliation_label, language_code",
    values: `${firstPerson}, 'Pedi / Sepedi', 'nso'`,
  },
  { table: "unions", text: "notes", columns: "union_type_code", values: "'customary_marriage'" },
  {
    table: "parent_child_links",
    text: "source_notes",
    columns: "parent_person_id, child_person_id",
    values: `${firstPerson}, ${lastPerson}`,
  },
  { table: "albums", author: "created_by", text: "title", columns: "title", values: "'Test'" },
  {
    table: "media",
    author: "uploaded_by",
    text: "caption",
    columns: "media_type, web_storage_path",
    values: "'photo', 'a.jpg'",
  },
  {
    table: "praise_poetry",
    author: "created_by",
    text: "title",
    columns: "title, poetry_type, vernacular_text",
    values: "'Test', 'dithoko', 'Test'",
  },
  {
    table: "oral_histories",
    author: "created_by",
    text: "title",
    columns: "title",
    values: "'Test'",
  },
  {
    table: "timeline_events",
    author: "created_by",
    text: "title",
    columns: "title, event_type, event_year",
    values: "'Test', 'milestone', 2000",
  },
  {
    table: "family_stories",
    author: "created_by",
    text: "title",
    columns: "title, story_content",
    values: "'Test', 'Test'",
  },
];

let db: PGlite;
const recordIds: Record<string, string> = {};

async function signInAs(userId: string) {
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('request.jwt.claims', $1, false)", [
    JSON.stringify({ sub: userId }),
  ]);
  await db.exec("SET ROLE authenticated");
}

async function addPeople(familyId: string, ...names: string[]) {
  const { rows } = await db.query<{ id: string }>(
    "INSERT INTO persons (family_id, full_name) SELECT $1, unnest($2::text[]) RETURNING id",
    [familyId, names],
  );
  return rows.map((row) => row.id);
}

const linkParent = (parent: string, child: string, familyId = familyA) =>
  db.query<{ id: string }>(
    "INSERT INTO parent_child_links (family_id, parent_person_id, child_person_id) VALUES ($1, $2, $3) RETURNING id",
    [familyId, parent, child],
  );

const count = async (sql: string, values: unknown[] = []) =>
  Number((await db.query<{ n: number }>(`SELECT count(*) AS n FROM ${sql}`, values)).rows[0]?.n);

beforeAll(async () => {
  db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(platform);
  for (const file of readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    await db.exec(readFileSync(path.join(migrationsDir, file), "utf8"));
  }
  await db.query(
    "INSERT INTO auth.users (id, email) VALUES ($1, 'o@test'), ($2, 'e@test'), ($3, 'v@test'), ($4, 'x@test')",
    [owner, editor, viewer, outsider],
  );
  for (const familyId of [familyA, familyB]) {
    await db.query("INSERT INTO families (id, created_by, surname) VALUES ($1, $2, 'Original')", [
      familyId,
      owner,
    ]);
    await db.query(
      `INSERT INTO family_roles (family_id, user_id, role)
       VALUES ($1, $2, 'owner'), ($1, $3, 'editor'), ($1, $4, 'viewer')`,
      [familyId, owner, editor, viewer],
    );
  }
  await signInAs(owner);
  recordIds["persons"] = (await addPeople(familyA, "Parent", "Child"))[0] ?? "";
  for (const { table, author, columns, values } of records) {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO public.${table} (family_id, ${author ? `${author}, ` : ""}${columns})
       VALUES ($1, ${author ? "$2, " : ""}${values}) RETURNING id`,
      author ? [familyA, owner] : [familyA],
    );
    recordIds[table] = rows[0]?.id ?? "";
  }
}, 60_000);

afterAll(() => db.close());

describe("family record rules in the database", () => {
  it.each([{ table: "persons" }, ...records])(
    "stops an Editor of two families moving $table between them",
    async ({ table }) => {
      await signInAs(editor);
      await expect(
        db.query(`UPDATE public.${table} SET family_id = $1 WHERE id = $2`, [
          familyB,
          recordIds[table],
        ]),
      ).rejects.toThrow("A record cannot be moved to another family");
    },
  );

  it.each(records.filter((record) => record.author))(
    "keeps the original contributor when an Editor updates $table",
    async ({ table, author, text }) => {
      await signInAs(editor);
      const { rows } = await db.query(
        `UPDATE public.${table} SET ${text} = 'Edited', family_id = $1, ${author} = $2 WHERE id = $3
         RETURNING ${text} AS text, ${author} AS author`,
        [familyA, editor, recordIds[table]],
      );
      expect(rows).toEqual([{ text: "Edited", author: owner }]);
    },
  );

  it.each([{ table: "persons" }, ...records])(
    "hides $table from people outside the family and stops a Viewer removing it",
    async ({ table }) => {
      await signInAs(outsider);
      expect(await count(`public.${table}`)).toBe(0);
      await signInAs(viewer);
      expect(await count(`public.${table} WHERE id = $1`, [recordIds[table]])).toBe(1);
      await db.query(`DELETE FROM public.${table} WHERE id = $1`, [recordIds[table]]);
      expect(await count(`public.${table} WHERE id = $1`, [recordIds[table]])).toBe(1);
    },
  );

  it("lets only the Owner change the family's name, motto, note and cover", async () => {
    const change = (surname: string) =>
      db.query(
        `UPDATE families SET surname = $1, motto = $1, description = $1, cover_storage_path = $1
         WHERE id = $2 RETURNING surname`,
        [surname, familyA],
      );
    await signInAs(editor);
    expect((await change("By Editor")).rows).toEqual([]);
    const { rows } = await db.query("SELECT surname FROM families WHERE id = $1", [familyA]);
    expect(rows).toEqual([{ surname: "Original" }]);

    await signInAs(owner);
    expect((await change("By Owner")).rows).toEqual([{ surname: "By Owner" }]);
  });

  it.each([
    "not-a-uuid/photo.jpg",
    "",
    "/photo.jpg",
    "aaaaaaaa-0000-4000-8000-00000000000/photo.jpg",
    `${familyA}\n/photo.jpg`,
  ])("reads no family from the malformed file path %j", async (filePath) => {
    await signInAs(editor);
    const { rows } = await db.query("SELECT storage_path_family_id($1) AS family", [filePath]);
    expect(rows).toEqual([{ family: null }]);
  });

  it("reads the family from a well-formed file path", async () => {
    await signInAs(editor);
    const { rows } = await db.query("SELECT storage_path_family_id($1) AS family", [
      `${familyA}/photo.jpg`,
    ]);
    expect(rows).toEqual([{ family: familyA }]);
  });

  it("rejects circular ancestry on insert and update", async () => {
    await signInAs(editor);
    const [grandparent = "", parent = "", child = ""] = await addPeople(familyA, "G", "P", "C");
    await linkParent(grandparent, parent);
    const { rows } = await linkParent(parent, child);
    await expect(linkParent(child, grandparent)).rejects.toThrow("circular ancestry");
    await expect(
      db.query(
        "UPDATE parent_child_links SET parent_person_id = $1, child_person_id = $2 WHERE id = $3",
        [parent, grandparent, rows[0]?.id],
      ),
    ).rejects.toThrow("circular ancestry");
  });

  it("links a parent and child once, keeps parentage details, and refuses self-links", async () => {
    await signInAs(editor);
    const [birth = "", adoptive = "", child = ""] = await addPeople(familyA, "B", "A", "C");
    await linkParent(birth, child);
    const { rows } = await db.query(
      `INSERT INTO parent_child_links
         (family_id, parent_person_id, child_person_id, parentage_type_code, certainty_code, source_notes)
       VALUES ($1, $2, $3, 'adoptive', 'disputed', 'Remembered')
       RETURNING parentage_type_code, certainty_code, source_notes`,
      [familyA, adoptive, child],
    );
    expect(rows).toEqual([
      { parentage_type_code: "adoptive", certainty_code: "disputed", source_notes: "Remembered" },
    ]);
    await expect(linkParent(birth, child)).rejects.toThrow("duplicate key");
    await expect(linkParent(child, child)).rejects.toThrow("their own ancestor");
  });

  it("refuses links to people of another family", async () => {
    await signInAs(editor);
    const [here = ""] = await addPeople(familyA, "Here");
    const [there = ""] = await addPeople(familyB, "There");
    await expect(linkParent(here, there)).rejects.toThrow("foreign key");
    await expect(
      db.query("SELECT create_union($1, $2, $3)", [familyA, here, there]),
    ).rejects.toThrow("foreign key");
  });

  it("places a child only in a union its parent belongs to", async () => {
    await signInAs(editor);
    const [mother = "", father = "", child = "", other = ""] = await addPeople(familyA, ..."MFCO");
    const { rows } = await db.query<{ id: string }>("SELECT create_union($1, $2, $3) AS id", [
      familyA,
      mother,
      father,
    ]);
    const union = rows[0]?.id;
    const place = (parent: string) =>
      db.query(
        "INSERT INTO parent_child_links (family_id, parent_person_id, child_person_id, union_id) VALUES ($1, $2, $3, $4)",
        [familyA, parent, child, union],
      );
    await place(mother);
    await expect(place(other)).rejects.toThrow("parent_in_union");

    // Removing the union keeps the people and the parent link.
    await db.query("DELETE FROM unions WHERE id = $1", [union]);
    const { rows: links } = await db.query(
      "SELECT union_id FROM parent_child_links WHERE child_person_id = $1",
      [child],
    );
    expect(links).toEqual([{ union_id: null }]);
  });

  it("saves and edits dated unions atomically without changing partners", async () => {
    await signInAs(editor);
    const [first = "", second = ""] = await addPeople(familyA, "Dated first", "Dated second");
    const { rows } = await db.query<{ id: string }>(
      "SELECT save_union($1, $2, $3, NULL, 'civil_marriage', 'former', 'confirmed', 'Source', 1980::smallint, 1990::smallint) AS id",
      [familyA, first, second],
    );
    const id = rows[0]?.id;
    expect(await count("union_partners WHERE union_id = $1", [id])).toBe(2);
    await db.query(
      "SELECT save_union($1, $2, $3, $4, 'unmarried_partner', 'separated', 'uncertain', '', 1981::smallint, NULL)",
      [familyA, first, second, id],
    );
    expect(
      (await db.query("SELECT start_year, end_year, status_code FROM unions WHERE id = $1", [id]))
        .rows,
    ).toEqual([{ start_year: 1981, end_year: null, status_code: "separated" }]);
    await signInAs(viewer);
    await expect(
      db.query("SELECT save_union($1, $2, $3, $4)", [familyA, first, second, id]),
    ).rejects.toThrow("not saved");
    await signInAs(editor);
    const before = await count("unions");
    await expect(
      db.query(
        "SELECT save_union($1, $2, $3, NULL, NULL, 'current', 'confirmed', '', 1990::smallint, 1980::smallint)",
        [familyA, first, second],
      ),
    ).rejects.toThrow("end year");
    const [outside = ""] = await addPeople(familyB, "Outside union");
    await expect(
      db.query("SELECT save_union($1, $2, $3)", [familyA, first, outside]),
    ).rejects.toThrow("foreign key");
    expect(await count("unions")).toBe(before);
    expect(await count("union_partners WHERE union_id = $1", [id])).toBe(2);
  });

  it("lets Editors remove a link but only Owners delete a person", async () => {
    await signInAs(editor);
    const [first = "", second = "", child = ""] = await addPeople(familyA, "1", "2", "3");
    const { rows } = await linkParent(first, child);
    await db.query("SELECT create_union($1, $2, $3)", [familyA, first, second]);
    const remove = (table: string, id: string | undefined) =>
      db.query(`DELETE FROM ${table} WHERE id = $1 RETURNING id`, [id]);
    await signInAs(viewer);
    expect((await remove("parent_child_links", rows[0]?.id)).rows).toEqual([]);
    await signInAs(editor);
    expect((await remove("parent_child_links", rows[0]?.id)).rows).toHaveLength(1);
    expect(await count("persons WHERE id = ANY($1)", [[first, child]])).toBe(2);
    expect((await remove("persons", first)).rows).toEqual([]);

    await signInAs(owner);
    expect((await remove("persons", first)).rows).toHaveLength(1);
    // Their partnership goes with them; the partner stays.
    expect(await count("union_partners WHERE person_id = $1", [second])).toBe(0);
    expect(await count("persons WHERE id = $1", [second])).toBe(1);
  });

  it("refuses a death date for someone marked as living", async () => {
    await signInAs(editor);
    await expect(
      db.query(
        "INSERT INTO persons (family_id, full_name, is_living, death_year) VALUES ($1, 'X', true, 1990)",
        [familyA],
      ),
    ).rejects.toThrow("living_has_no_death_date");
  });

  it("saves a partly known event together with its person tag", async () => {
    await signInAs(editor);
    const { rows: saved } = await db.query<{ id: string }>(
      "SELECT save_timeline_event($1, 'Approximate event', 'milestone', p_person_id => $2, p_event_year => 1942::smallint, p_date_precision => 'circa') AS id",
      [familyA, recordIds["persons"]],
    );
    const { rows } = await db.query(
      "SELECT e.event_year, e.event_month, e.event_day, e.date_precision_code, e.sort_date::text, t.person_id FROM timeline_events e JOIN timeline_event_persons t ON t.timeline_event_id=e.id WHERE e.id=$1",
      [saved[0]?.id],
    );
    expect(rows).toEqual([
      {
        event_year: 1942,
        event_month: null,
        event_day: null,
        date_precision_code: "circa",
        sort_date: "1942-01-01",
        person_id: recordIds["persons"],
      },
    ]);
  });

  it("saves a decade for a recording and its oral history together", async () => {
    await signInAs(editor);
    const { rows: saved } = await db.query<{ id: string }>(
      "SELECT save_memory($1, 'audio', 'a.mp3', 'Gogo', 'audio/mpeg', 10, p_event_year => 1930::smallint, p_date_precision => 'decade') AS id",
      [familyA],
    );
    const { rows } = await db.query(
      "SELECT m.event_year, m.date_precision_code, m.sort_date::text, h.era_year, h.date_precision_code AS history_precision FROM media m JOIN oral_histories h ON h.media_id=m.id WHERE m.id=$1",
      [saved[0]?.id],
    );
    expect(rows).toEqual([
      {
        event_year: 1930,
        date_precision_code: "decade",
        sort_date: "1930-01-01",
        era_year: 1930,
        history_precision: "decade",
      },
    ]);
  });

  it("creates a new family with a partly known birth date in one step", async () => {
    await signInAs(editor);
    const { rows: saved } = await db.query<{ id: string }>(
      "SELECT create_family_space(p_surname => 'Approximate family', p_self_name => 'Dineo', p_birth_year => 1942::smallint, p_birth_precision => 'circa') AS id",
    );
    const { rows } = await db.query(
      "SELECT p.birth_year, p.birth_month, p.birth_day, p.birth_precision_code, r.role FROM persons p JOIN family_roles r ON r.family_id=p.family_id WHERE p.family_id=$1",
      [saved[0]?.id],
    );
    expect(rows).toEqual([
      {
        birth_year: 1942,
        birth_month: null,
        birth_day: null,
        birth_precision_code: "circa",
        role: "owner",
      },
    ]);
    await db.exec("RESET ROLE");
    await db.query("SELECT finish_family_deletion($1,$2,$3)", [
      saved[0]?.id,
      editor,
      "Approximate family",
    ]);
  });

  it("works out how exact a date is and where it sorts", async () => {
    await signInAs(editor);
    const { rows } = await db.query(
      `INSERT INTO timeline_events (family_id, created_by, title, event_type, event_year, event_month, event_day, date_precision_code)
       VALUES ($1, $2, 'a', 'milestone', 1977, 9, 19, 'unknown'), ($1, $2, 'b', 'milestone', 1977, 9, NULL, 'unknown'),
              ($1, $2, 'c', 'milestone', 1970, NULL, NULL, 'decade'), ($1, $2, 'd', 'milestone', NULL, NULL, NULL, 'exact')
       RETURNING date_precision_code AS precision, sort_date::text AS sort`,
      [familyA, editor],
    );
    expect(rows).toEqual([
      { precision: "exact", sort: "1977-09-19" },
      { precision: "month", sort: "1977-09-01" },
      { precision: "decade", sort: "1970-01-01" },
      { precision: "unknown", sort: null },
    ]);
  });

  it.each([
    ["turned 18 yesterday", "is_living, birth_year, birth_month, birth_day", -1, false],
    ["turns 18 tomorrow", "is_living, birth_year, birth_month, birth_day", 1, true],
  ])("counts someone who %s correctly", async (_name, columns, offset, minor) => {
    await signInAs(editor);
    const { rows } = await db.query<{ id: string }>(
      `WITH b AS (SELECT (CURRENT_DATE + $2::int - interval '18 years')::date AS d)
       INSERT INTO persons (family_id, full_name, ${columns})
       SELECT $1, 'X', true, extract(year FROM d), extract(month FROM d), extract(day FROM d) FROM b RETURNING id`,
      [familyA, offset],
    );
    const { rows: answer } = await db.query("SELECT is_person_minor($1) AS minor", [rows[0]?.id]);
    expect(answer).toEqual([{ minor }]);
  });

  it.each([
    ["only this year minus 18 is known", "is_living, birth_year", "true, year - 18", "if-dec-31"],
    ["the birth year is unknown", "is_living", "true", true],
    ["an adult is overridden as a minor", "birth_year, minor_override", "1950, true", true],
    ["a child is overridden as an adult", "birth_year, minor_override", "year - 5, false", false],
    ["a child has died", "is_living, birth_year", "false, year - 5", false],
    ["the decade is long ago", "birth_year, birth_precision_code", "1950, 'decade'", false],
  ])("answers cautiously when %s", async (_name, columns, values, expected) => {
    await signInAs(editor);
    const { rows } = await db.query<{ minor: boolean; last_day: boolean }>(
      `WITH now_year AS (SELECT extract(year FROM CURRENT_DATE)::int AS year),
       added AS (INSERT INTO persons (family_id, full_name, ${columns}) SELECT $1, 'X', ${values} FROM now_year RETURNING id)
       SELECT id FROM added`,
      [familyA],
    );
    const id = (rows[0] as unknown as { id: string }).id;
    const { rows: answer } = await db.query<{ minor: boolean; year_over: boolean }>(
      "SELECT is_person_minor($1) AS minor, to_char(CURRENT_DATE, 'MMDD') = '1231' AS year_over",
      [id],
    );
    expect(answer[0]?.minor).toBe(expected === "if-dec-31" ? !answer[0]?.year_over : expected);
  });

  it("creates a family, its Owner and the creator's person together", async () => {
    // An account whose profile went missing still gets one.
    await db.exec("RESET ROLE");
    await db.query("DELETE FROM profiles WHERE id = $1", [outsider]);
    await signInAs(outsider);
    await expect(
      db.query("INSERT INTO families (created_by, surname) VALUES ($1, 'Direct')", [outsider]),
    ).rejects.toThrow("permission denied");
    const { rows } = await db.query<{ id: string }>(
      "SELECT create_family_space(p_surname => 'Molefe', p_self_name => 'Neo', p_country_code => 'BW', p_birth_date => '1990-02-03') AS id",
    );
    const id = rows[0]?.id;
    const { rows: family } = await db.query(
      `SELECT f.country_code, r.role, p.full_name, p.birth_sort_date::text AS born
         FROM families f JOIN family_roles r ON r.family_id = f.id JOIN persons p ON p.family_id = f.id WHERE f.id = $1`,
      [id],
    );
    expect(family).toEqual([
      { country_code: "BW", role: "owner", full_name: "Neo", born: "1990-02-03" },
    ]);
    expect(await count("profiles WHERE id = $1", [outsider])).toBe(1);

    // Access comes from the role alone: without it, having created the family shows nothing.
    await db.exec("RESET ROLE");
    await db.query("INSERT INTO family_roles(family_id,user_id,role) VALUES($1,$2,'owner')", [
      id,
      owner,
    ]);
    await db.query("DELETE FROM family_roles WHERE family_id=$1 AND user_id=$2", [id, outsider]);
    await signInAs(outsider);
    expect(await count("families WHERE id = $1", [id])).toBe(0);
    await db.exec("RESET ROLE");
    await db.query("SELECT finish_family_deletion($1,$2,$3)", [id, owner, "Molefe"]);
  });

  it("accepts an invitation once", async () => {
    await signInAs(owner);
    const { rows } = await db.query<{ token: string }>(
      "INSERT INTO family_invites (family_id, created_by, role) VALUES ($1, $2, 'editor') RETURNING token",
      [familyA, owner],
    );
    await signInAs(outsider);
    const accept = () =>
      db.query("SELECT family_id, role FROM accept_family_invite($1)", [rows[0]?.token]);
    expect((await accept()).rows).toEqual([{ family_id: familyA, role: "editor" }]);
    await expect(accept()).rejects.toThrow("already used");
    await db.exec("RESET ROLE");
    await db.query("DELETE FROM family_roles WHERE user_id = $1", [outsider]);
  });

  it("saves a person with a shared clan, and changes only the fields given", async () => {
    await signInAs(editor);
    const save = async (person: object, id: string | null, clan: string) =>
      (
        await db.query<{ id: string }>(
          "SELECT save_person($1, $2, $3, $4, 'maternal', 'Zulu', 'zu') AS id",
          [familyA, person, id, clan],
        )
      ).rows[0]?.id;
    const first = await save({ full_name: "Lerato", birth_year: 1950 }, null, "Bakoena");
    await save({ full_name: "Thabo" }, null, " bakoena ");
    expect(await count("clan_profiles WHERE lower(clan_name) = 'bakoena'")).toBe(1);
    await save({ full_name: "Lerato M" }, first ?? "", "");
    const { rows } = await db.query(
      `SELECT full_name, birth_year, (SELECT count(*)::int FROM person_clan_affiliations a WHERE a.person_id = p.id) AS clans
         FROM persons p WHERE id = $1`,
      [first],
    );
    expect(rows).toEqual([{ full_name: "Lerato M", birth_year: 1950, clans: 0 }]);
    await signInAs(viewer);
    await expect(save({ full_name: "No" }, first ?? "", "")).rejects.toThrow("not saved");
  });

  it("saves clans with separate surname spellings, and keeps what an edit leaves out", async () => {
    await signInAs(editor);
    const save = async (clan: object, id: string | null, variants: string[] | null) =>
      (
        await db.query<{ id: string }>("SELECT save_clan($1, $2, $3, $4) AS id", [
          familyA,
          clan,
          id,
          variants,
        ])
      ).rows[0]?.id ?? "";
    const spellings = async (id: string) =>
      (
        await db.query<{ surname_variant: string }>(
          "SELECT surname_variant FROM clan_surname_variants WHERE clan_profile_id = $1 ORDER BY created_at",
          [id],
        )
      ).rows.map((row) => row.surname_variant);
    const mokoena = await save(
      { clan_name: "Mokoena", totem: "Kwena", province: "Free State" },
      null,
      ["Mokoena", " Mokwena ", "mokoena", "", "Kwena"],
    );
    expect(await spellings(mokoena)).toEqual(["Mokoena", "Mokwena", "Kwena"]);

    await save({ clan_branch: "Mopeli", language_code: "st" }, mokoena, null);
    expect(await spellings(mokoena)).toHaveLength(3);
    await save({}, mokoena, ["Mokwena", "Mokoana"]);
    expect(await spellings(mokoena)).toEqual(["Mokwena", "Mokoana"]);
    const { rows } = await db.query(
      "SELECT clan_name, clan_branch, totem, province, language_code FROM clan_profiles WHERE id = $1",
      [mokoena],
    );
    expect(rows).toEqual([
      {
        clan_name: "Mokoena",
        clan_branch: "Mopeli",
        totem: "Kwena",
        province: "Free State",
        language_code: "st",
      },
    ]);
    await expect(save({ clan_name: " " }, null, [])).rejects.toThrow("needs a name");

    await signInAs(viewer);
    expect(await spellings(mokoena)).toEqual(["Mokwena", "Mokoana"]);
    await expect(save({ totem: "No" }, mokoena, [])).rejects.toThrow("not saved");
    await expect(save({ clan_name: "No" }, null, [])).rejects.toThrow("row-level security");
    await signInAs(outsider);
    expect(await spellings(mokoena)).toEqual([]);
  });

  it("gives a person any number of clans and cultural identities", async () => {
    await signInAs(editor);
    const save = async (person: object, id: string | null, clans: unknown, cultures: unknown) =>
      (
        await db.query<{ id: string }>(
          "SELECT save_person($1, $2, $3, p_clans => $4::jsonb, p_cultures => $5::jsonb) AS id",
          [familyA, person, id, clans, cultures],
        )
      ).rows[0]?.id ?? "";
    const seen = async (id: string) => {
      const { rows: clans } = await db.query<{ clan: string }>(
        `SELECT concat_ws(' ', c.clan_name, a.affiliation_type_code) AS clan
           FROM person_clan_affiliations a JOIN clan_profiles c ON c.id = a.clan_profile_id
          WHERE a.person_id = $1 ORDER BY a.created_at`,
        [id],
      );
      const { rows: cultures } = await db.query<{ culture: string }>(
        `SELECT concat_ws(' ', affiliation_label, language_code) AS culture
           FROM person_cultural_affiliations WHERE person_id = $1 ORDER BY created_at`,
        [id],
      );
      return [clans.map((row) => row.clan), cultures.map((row) => row.culture)];
    };
    const { rows } = await db.query<{ id: string }>(
      'SELECT save_clan($1, \'{"clan_name":"Batlokwa"}\') AS id',
      [familyA],
    );
    const batlokwa = rows[0]?.id;
    const maternal = { clan_profile_id: batlokwa, affiliation_type_code: "maternal" };
    const paternal = { clan_name: "Bafokeng", affiliation_type_code: "paternal" };
    const palesa = await save(
      { full_name: "Palesa" },
      null,
      [paternal, maternal, { ...maternal, affiliation_type_code: "marital" }, maternal],
      [
        { affiliation_label: "Sotho", language_code: "st" },
        { affiliation_label: "Our mixed Kimberley family" },
        { affiliation_label: "sotho", language_code: "st" },
      ],
    );
    expect(await seen(palesa)).toEqual([
      ["Bafokeng paternal", "Batlokwa maternal", "Batlokwa marital"],
      ["sotho st", "Our mixed Kimberley family"],
    ]);

    // Clans and identities left out of a call stay; an empty list clears them.
    await save({ surname: "Moloi" }, palesa, [maternal], null);
    expect(await seen(palesa)).toEqual([
      ["Batlokwa maternal"],
      ["sotho st", "Our mixed Kimberley family"],
    ]);
    await save({}, palesa, null, []);
    expect(await seen(palesa)).toEqual([["Batlokwa maternal"], []]);
    expect(await count("clan_profiles WHERE clan_name = 'Bafokeng'")).toBe(1);

    await signInAs(viewer);
    expect(await seen(palesa)).toEqual([["Batlokwa maternal"], []]);
    await expect(save({}, palesa, [], [])).rejects.toThrow("not saved");
    // Going around the save function removes nothing and adds nothing either.
    await db.query("DELETE FROM person_clan_affiliations WHERE person_id = $1", [palesa]);
    expect(await seen(palesa)).toEqual([["Batlokwa maternal"], []]);
    await signInAs(owner);
    await save({}, palesa, [paternal, maternal], null);
    expect((await seen(palesa))[0]?.sort()).toEqual(["Bafokeng paternal", "Batlokwa maternal"]);
  });

  it("never links a person to another family's clan", async () => {
    await db.exec("RESET ROLE");
    const { rows } = await db.query<{ id: string }>(
      "INSERT INTO clan_profiles (family_id, clan_name) VALUES ($1, 'Theirs') RETURNING id",
      [familyB],
    );
    await signInAs(editor);
    await expect(
      db.query("SELECT save_person($1, $2, p_clans => $3::jsonb)", [
        familyA,
        { full_name: "Mixed up" },
        [{ clan_profile_id: rows[0]?.id }],
      ]),
    ).rejects.toThrow("foreign key");
    expect(await count("persons WHERE full_name = 'Mixed up'")).toBe(0);
  });

  it("saves praises with translations, sources, clans and a new recitation, and keeps attribution on edit", async () => {
    await signInAs(editor);
    const [reciter = ""] = await addPeople(familyA, "Praise elder");
    const clan = (
      await db.query<{ id: string }>(
        "INSERT INTO clan_profiles(family_id, clan_name) VALUES ($1, 'Praises clan') RETURNING id",
        [familyA],
      )
    ).rows[0]?.id;
    const { rows } = await db.query<{ id: string }>(
      "SELECT save_praise($1, $2, p_recitation => $3) AS id",
      [
        familyA,
        {
          title: "Dithoko",
          poetry_type: "dithoko",
          vernacular_text: "Original verse",
          translation_text: "Translation",
          language_code: "st",
          source_type_code: "oral_tradition",
          clan_profile_id: clan,
          reciter_person_id: reciter,
        },
        { storage_path: `${familyA}/recitation.mp3`, mime_type: "audio/mpeg", file_size_bytes: 10 },
      ],
    );
    const id = rows[0]?.id;
    const read = async () =>
      (
        await db.query<Record<string, unknown>>(
          "SELECT title, translation_text, language_code, source_type_code, clan_profile_id, reciter_person_id, reciter_label, created_by, audio_media_id FROM praise_poetry WHERE id = $1",
          [id],
        )
      ).rows[0];
    const added = await read();
    expect(added).toMatchObject({
      title: "Dithoko",
      translation_text: "Translation",
      language_code: "st",
      source_type_code: "oral_tradition",
      clan_profile_id: clan,
      reciter_person_id: reciter,
      reciter_label: null,
      created_by: editor,
    });
    expect(
      await count("media WHERE id = $1 AND media_type = 'audio'", [added?.["audio_media_id"]]),
    ).toBe(1);
    expect(await count("oral_histories WHERE media_id = $1", [added?.["audio_media_id"]])).toBe(0);
    await signInAs(owner);
    await db.query("SELECT save_praise($1, $2, $3)", [
      familyA,
      { title: "Edited Dithoko", reciter_person_id: null, reciter_label: "External elder" },
      id,
    ]);
    expect(await read()).toEqual({
      ...added,
      title: "Edited Dithoko",
      reciter_person_id: null,
      reciter_label: "External elder",
    });
    // A Viewer may neither add nor change a praise, not even with a stored recording attached.
    await signInAs(viewer);
    await expect(
      db.query("SELECT save_praise($1, $2, $3)", [familyA, { title: "Viewer edit" }, id]),
    ).rejects.toThrow("not saved");
    await expect(
      db.query("SELECT save_praise($1, $2)", [
        familyA,
        { title: "Viewer praise", vernacular_text: "Words" },
      ]),
    ).rejects.toThrow("row-level security");
    expect(await read()).toEqual({
      ...added,
      title: "Edited Dithoko",
      reciter_person_id: null,
      reciter_label: "External elder",
    });
  });

  it("refuses another family's reciter, clan or recording and rolls back a new recitation if a praise is refused", async () => {
    await signInAs(editor);
    const [other = ""] = await addPeople(familyB, "Other elder");
    const clan = (
      await db.query<{ id: string }>(
        "INSERT INTO clan_profiles(family_id, clan_name) VALUES ($1, 'Other praises clan') RETURNING id",
        [familyB],
      )
    ).rows[0]?.id;
    const media = (
      await db.query<{ id: string }>(
        "INSERT INTO media(family_id, media_type, web_storage_path, uploaded_by) VALUES ($1, 'audio', 'other.mp3', $2) RETURNING id",
        [familyB, editor],
      )
    ).rows[0]?.id;
    const base = { title: "Refused praise", vernacular_text: "Words" };
    for (const extra of [
      { reciter_person_id: other },
      { clan_profile_id: clan },
      { audio_media_id: media },
    ]) {
      await expect(
        db.query("SELECT save_praise($1, $2)", [familyA, { ...base, ...extra }]),
      ).rejects.toThrow("foreign key");
    }
    await expect(
      db.query("SELECT save_praise($1, $2, p_recitation => $3)", [
        familyA,
        { ...base, reciter_person_id: other },
        { storage_path: "refused.mp3", mime_type: "audio/mpeg", file_size_bytes: 10 },
      ]),
    ).rejects.toThrow("foreign key");
    expect(await count("media WHERE web_storage_path = 'refused.mp3'")).toBe(0);
    expect(await count("praise_poetry WHERE title = 'Refused praise'")).toBe(0);
    const [elder = ""] = await addPeople(familyA, "Two reciters");
    await expect(
      db.query("SELECT save_praise($1, $2)", [
        familyA,
        { ...base, reciter_person_id: elder, reciter_label: "An external elder" },
      ]),
    ).rejects.toThrow("praise_poetry_one_reciter");
  });

  it("saves recording details separately from the caption and lets Editors, but not Viewers, edit them", async () => {
    await signInAs(editor);
    const [elder = "", mentioned = ""] = await addPeople(
      familyA,
      "Recorded elder",
      "Mentioned relative",
    );
    const { rows } = await db.query<{ id: string }>(
      "SELECT save_memory($1, 'audio', 'with-details.mp3', 'Our move', 'audio/mpeg', 10, p_caption => 'File caption', p_storyteller_person_id => $2, p_person_ids => $3, p_history => $4) AS id",
      [
        familyA,
        elder,
        [mentioned],
        {
          summary: "The story summary",
          transcript: "Words as spoken",
          language_code: "nso",
          source_type_code: "oral_tradition",
          recorded_location: "Polokwane",
        },
      ],
    );
    const id = rows[0]?.id;
    const read = async () =>
      (
        await db.query<Record<string, unknown>>(
          "SELECT h.title, h.summary, h.transcript, h.language_code, h.source_type_code, h.recorded_location, h.storyteller_person_id, h.created_by, m.caption FROM oral_histories h JOIN media m ON m.id = h.media_id WHERE m.id = $1",
          [id],
        )
      ).rows[0];
    const added = await read();
    expect(added).toEqual({
      title: "Our move",
      summary: "The story summary",
      transcript: "Words as spoken",
      language_code: "nso",
      source_type_code: "oral_tradition",
      recorded_location: "Polokwane",
      storyteller_person_id: elder,
      created_by: editor,
      caption: "File caption",
    });
    await signInAs(owner);
    await db.query(
      "UPDATE oral_histories SET summary = 'Updated summary', transcript = 'Updated transcript' WHERE media_id = $1",
      [id],
    );
    expect(await read()).toEqual({
      ...added,
      summary: "Updated summary",
      transcript: "Updated transcript",
    });
    expect(
      await count(
        "oral_history_persons WHERE oral_history_id = (SELECT id FROM oral_histories WHERE media_id = $1) AND person_id = $2",
        [id, mentioned],
      ),
    ).toBe(1);
    expect(
      await count(
        "oral_history_persons WHERE oral_history_id = (SELECT id FROM oral_histories WHERE media_id = $1) AND person_id = $2",
        [id, elder],
      ),
    ).toBe(0);
    await signInAs(viewer);
    await db.query("UPDATE oral_histories SET summary = 'Viewer edit' WHERE media_id = $1", [id]);
    expect((await read())?.["summary"]).toBe("Updated summary");
  });

  it("saves a recording with its oral history, or neither", async () => {
    await signInAs(editor);
    const [person = ""] = await addPeople(familyA, "Gogo");
    const save = (tagged: string) =>
      db.query(
        "SELECT save_memory($1, 'audio', $2, 'Gogo speaks', 'audio/mpeg', 10, '', $3, NULL, '1999-05-01')",
        [familyA, `${familyA}/${tagged}.mp3`, tagged],
      );
    await save(person);
    expect(await count("oral_history_persons WHERE person_id = $1", [person])).toBe(1);
    expect(await count("media_person_tags WHERE person_id = $1", [person])).toBe(1);
    const [stranger = ""] = await addPeople(familyB, "Stranger");
    await expect(save(stranger)).rejects.toThrow("foreign key");
    expect(await count("media WHERE web_storage_path LIKE $1", [`%${stranger}%`])).toBe(0);
  });

  it("tags everyone chosen on a photo, once each, and refuses another family's relative", async () => {
    await signInAs(editor);
    const four = await addPeople(familyA, "Tag 1", "Tag 2", "Tag 3", "Tag 4");
    const [stranger = ""] = await addPeople(familyB, "Tag stranger");
    const save = (path: string, people: string[]) =>
      db.query<{ id: string }>(
        "SELECT save_memory($1, 'photo', $2, 'Reunion', 'image/webp', 10, p_person_ids => $3) AS id",
        [familyA, path, people],
      );
    const { rows } = await save("reunion.webp", [...four, four[0] ?? ""]);
    expect(await count("media_person_tags WHERE media_id = $1", [rows[0]?.id])).toBe(4);
    await expect(save("mixed.webp", [...four, stranger])).rejects.toThrow("foreign key");
    expect(await count("media WHERE web_storage_path = 'mixed.webp'")).toBe(0);
    await signInAs(viewer);
    await expect(save("viewer.webp", four)).rejects.toThrow("row-level security");
  });

  it("keeps who told a recording apart from who it mentions", async () => {
    await signInAs(editor);
    const [teller = "", first = "", second = ""] = await addPeople(familyA, "Teller", "A", "B");
    const [stranger = ""] = await addPeople(familyB, "Teller stranger");
    const save = (path: string, storyteller: string) =>
      db.query<{ id: string }>(
        "SELECT save_memory($1, 'audio', $2, 'Story', 'audio/mpeg', 10, p_person_ids => $3, p_storyteller_person_id => $4) AS id",
        [familyA, path, [first, second], storyteller],
      );
    const { rows } = await save("told.mp3", teller);
    const { rows: told } = await db.query(
      `SELECT h.storyteller_person_id AS teller,
              array(SELECT person_id FROM oral_history_persons WHERE oral_history_id = h.id ORDER BY 1) AS mentioned
         FROM oral_histories h WHERE h.media_id = $1`,
      [rows[0]?.id],
    );
    expect(told).toEqual([{ teller, mentioned: [first, second].sort() }]);
    expect(await count("media_person_tags WHERE person_id = $1", [teller])).toBe(0);
    await expect(save("stranger.mp3", stranger)).rejects.toThrow("foreign key");
    expect(await count("media WHERE web_storage_path = 'stranger.mp3'")).toBe(0);
  });

  it("tags everyone who was part of a timeline event", async () => {
    await signInAs(editor);
    const three = await addPeople(familyA, "Event 1", "Event 2", "Event 3");
    const { rows } = await db.query<{ id: string }>(
      "SELECT save_timeline_event($1, 'Reunion', 'milestone', p_person_ids => $2) AS id",
      [familyA, three],
    );
    expect(await count("timeline_event_persons WHERE timeline_event_id = $1", [rows[0]?.id])).toBe(
      3,
    );
  });

  it("saves a photo with its preview", async () => {
    await signInAs(editor);
    await db.query(
      "SELECT save_memory($1, 'photo', $2, 'Gogo', 'image/webp', 10, p_thumb_storage_path => $3)",
      [familyA, `${familyA}/gogo.webp`, `${familyA}/gogo.thumb.webp`],
    );
    expect(
      await count("media WHERE web_storage_path = $1 AND thumb_storage_path = $2", [
        `${familyA}/gogo.webp`,
        `${familyA}/gogo.thumb.webp`,
      ]),
    ).toBe(1);
  });

  it("carries saves made by the previously published app into the new shape", async () => {
    await signInAs(outsider);
    const { rows } = await db.query<{ id: string }>(
      "SELECT create_family_space(p_surname => 'Old', p_motto => '', p_description => '', p_self_name => 'Me', p_home_village => 'Matlala') AS id",
    );
    const family = rows[0]?.id;
    const { rows: added } = await db.query<{ id: string }>(
      `INSERT INTO persons (family_id, full_name, death_date, clan_name, ethnic_group, town_city)
       VALUES ($1, 'Gogo', '2001-04-05', 'Bakone', 'pedi', 'Marble Hall') RETURNING id`,
      [family],
    );
    const gogo = added[0]?.id;
    await db.query(
      `INSERT INTO relationships (family_id, person_id, related_person_id, relationship_type)
       SELECT $1, id, $2, 'child' FROM persons WHERE full_name = 'Me' AND family_id = $1`,
      [family, gogo],
    );
    await db.query("SELECT save_audio_memory($1, 'a.mp3', 'Voice', '', $2, NULL, '1999-05-01')", [
      family,
      gogo,
    ]);
    await db.query(
      "INSERT INTO praise_poetry (family_id, created_by, title, content) VALUES ($1, $2, 'T', 'Words')",
      [family, outsider],
    );
    const { rows: seen } = await db.query(
      `SELECT p.is_living, p.death_sort_date::text AS died, p.birth_place,
         (SELECT c.clan_name FROM person_clan_affiliations a JOIN clan_profiles c ON c.id = a.clan_profile_id WHERE a.person_id = p.id) AS clan,
         (SELECT language_code FROM person_cultural_affiliations WHERE person_id = p.id) AS language,
         (SELECT x.full_name FROM parent_child_links l JOIN persons x ON x.id = l.child_person_id WHERE l.parent_person_id = p.id) AS child,
         (SELECT m.web_storage_path FROM media_person_tags t JOIN media m ON m.id = t.media_id WHERE t.person_id = p.id) AS file,
         (SELECT h.created_by FROM oral_history_persons t JOIN oral_histories h ON h.id = t.oral_history_id WHERE t.person_id = p.id) AS author,
         (SELECT vernacular_text FROM praise_poetry WHERE family_id = p.family_id) AS words,
         (SELECT birth_place FROM persons WHERE full_name = 'Me' AND family_id = p.family_id) AS home
       FROM persons p WHERE id = $1`,
      [gogo],
    );
    expect(seen).toEqual([
      {
        is_living: false,
        died: "2001-04-05",
        birth_place: "Marble Hall",
        clan: "Bakone",
        language: "nso",
        child: "Me",
        file: "a.mp3",
        author: outsider,
        words: "Words",
        home: "Matlala",
      },
    ]);
  });

  it("logs changes for the Owner only, and nobody can write the log", async () => {
    await signInAs(editor);
    const [person = ""] = await addPeople(familyA, "Naledi");
    expect(await count("audit_logs")).toBe(0);
    await expect(
      db.query(
        "INSERT INTO audit_logs (family_id, table_name, record_id, action) VALUES ($1, 'persons', $2, 'delete')",
        [familyA, person],
      ),
    ).rejects.toThrow("permission denied");
    await signInAs(owner);
    const { rows } = await db.query(
      "SELECT actor_user_id AS actor, action, summary FROM audit_logs WHERE record_id = $1",
      [person],
    );
    expect(rows).toEqual([{ actor: editor, action: "insert", summary: "Added relative" }]);
  });

  describe("saved story editing permissions", () => {
    it("lets Owners and Editors refine a story and keeps the contributor", async () => {
      for (const user of [owner, editor]) {
        await signInAs(user);
        const { rows } = await db.query(
          `UPDATE family_stories SET story_content='Family refined words', story_origin_code='ai_edited' WHERE id=$1 RETURNING story_content, story_origin_code, created_by`,
          [recordIds["family_stories"]],
        );
        expect(rows).toEqual([
          {
            story_content: "Family refined words",
            story_origin_code: "ai_edited",
            created_by: owner,
          },
        ]);
      }
    });
    it("lets a Viewer read but not edit a saved story", async () => {
      await signInAs(viewer);
      const before = await db.query(`SELECT story_content FROM family_stories WHERE id=$1`, [
        recordIds["family_stories"],
      ]);
      expect(before.rows).toHaveLength(1);
      const changed = await db.query(
        `UPDATE family_stories SET story_content='Viewer overwrite' WHERE id=$1 RETURNING id`,
        [recordIds["family_stories"]],
      );
      expect(changed.rows).toHaveLength(0);
      expect(
        (
          await db.query(`SELECT story_content FROM family_stories WHERE id=$1`, [
            recordIds["family_stories"],
          ])
        ).rows,
      ).toEqual(before.rows);
    });
  });

  describe("access that ends with a role", () => {
    const space = "cccccccc-0000-4000-8000-000000000003";
    const asPlatform = async (sql: string, values: unknown[] = []) => {
      await db.exec("RESET ROLE");
      return db.query<{ id: string }>(sql, values);
    };
    const invite = async (sender: string) => {
      await signInAs(sender);
      const { rows } = await db.query<{ id: string; token: string }>(
        "INSERT INTO family_invites (family_id, created_by, role) VALUES ($1, $2, 'viewer') RETURNING id, token",
        [space, sender],
      );
      return rows[0] ?? { id: "", token: "" };
    };
    const accept = async (token: string) => {
      await signInAs(outsider);
      return db.query("SELECT role FROM accept_family_invite($1)", [token]);
    };

    beforeAll(async () => {
      await asPlatform("INSERT INTO families (id, created_by, surname) VALUES ($1, $2, 'Ends')", [
        space,
        owner,
      ]);
      await asPlatform(
        "INSERT INTO family_roles (family_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'editor'), ($1, $4, 'owner')",
        [space, owner, editor, viewer],
      );
      await db.exec(`ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
        GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;`);
    });
    afterAll(async () => {
      await asPlatform("DELETE FROM storage.objects WHERE name LIKE $1", [`${space}/%`]);
      await db.exec("ALTER TABLE storage.objects DISABLE ROW LEVEL SECURITY");
      await db.query("SELECT finish_family_deletion($1, $2, 'Ends')", [space, viewer]);
    });

    it("lets an Editor delete only an unused upload, and never swap a memory's file", async () => {
      const used = `${space}/used.webp`;
      const unused = `${space}/unused.webp`;
      await asPlatform(
        "INSERT INTO storage.objects (bucket_id, name, owner) SELECT 'heritage-media', unnest($1::text[]), $2",
        [[used, unused], editor],
      );
      await signInAs(editor);
      await db.query(
        "INSERT INTO media (family_id, uploaded_by, media_type, web_storage_path) VALUES ($1, $2, 'photo', $3)",
        [space, editor, used],
      );
      const { rows } = await db.query(
        "UPDATE media SET web_storage_path = $1, storage_path = $1 WHERE family_id = $2 RETURNING web_storage_path",
        [unused, space],
      );
      expect(rows).toEqual([{ web_storage_path: used }]);
      await db.query("UPDATE storage.objects SET name = $1 WHERE name = $2", [
        `${space}/moved.webp`,
        used,
      ]);
      await db.query("DELETE FROM storage.objects WHERE name = ANY ($1)", [[used, unused]]);
      const kept = await db.query("SELECT name FROM storage.objects WHERE name LIKE $1", [
        `${space}/%`,
      ]);
      expect(kept.rows).toEqual([{ name: used }]);
    });

    it("never hands out a shareable file link, even to an Owner", async () => {
      await signInAs(owner);
      const visible = () => count("storage.objects WHERE name LIKE $1", [`${space}/%`]);
      expect(await visible()).toBe(1);
      for (const operation of ["storage.object.sign", "storage.object.sign_many"]) {
        await db.query("SELECT set_config('storage.operation', $1, false)", [operation]);
        expect(await visible()).toBe(0);
      }
      await db.query("SELECT set_config('storage.operation', '', false)");
    });

    it("lets only the invited relative mark an invitation accepted", async () => {
      const { id } = await invite(owner);
      await expect(
        db.query("UPDATE family_invites SET accepted_at = now(), accepted_by = $1 WHERE id = $2", [
          outsider,
          id,
        ]),
      ).rejects.toThrow("Only the invited relative");
      await expect(
        db.query(
          "INSERT INTO family_invites (family_id, created_by, role, accepted_at) VALUES ($1, $2, 'viewer', now())",
          [space, owner],
        ),
      ).rejects.toThrow("Only the invited relative");
    });

    it("keeps the time a story was added out of an Editor's hands", async () => {
      await signInAs(editor);
      const isRecent = "created_at > now() - interval '1 minute' AS recent";
      const added = await db.query<{ id: string; recent: boolean }>(
        `INSERT INTO family_stories (family_id, created_by, title, story_content, created_at)
         VALUES ($1, $2, 'Old', 'Old', '2001-01-01') RETURNING id, ${isRecent}`,
        [space, editor],
      );
      expect(added.rows[0]?.recent).toBe(true);
      const changed = await db.query(
        `UPDATE family_stories SET created_at = '2001-01-01' WHERE id = $1 RETURNING ${isRecent}`,
        [added.rows[0]?.id],
      );
      expect(changed.rows).toEqual([{ recent: true }]);
    });

    it("ends a removed creator's access and the invitations they made", async () => {
      const old = await invite(owner);
      const current = await invite(viewer);
      await db.query("DELETE FROM family_roles WHERE family_id = $1 AND user_id = $2", [
        space,
        owner,
      ]);
      await signInAs(owner);
      for (const table of ["family_stories", "media", "storage.objects"])
        expect(
          await count(
            table === "storage.objects"
              ? "storage.objects WHERE split_part(name, '/', 1) = $1"
              : `${table} WHERE family_id::text = $1`,
            [space],
          ),
        ).toBe(0);
      expect(await count("families WHERE id = $1", [space])).toBe(0);
      await expect(accept(old.token)).rejects.toThrow("sender is not an Owner");
      expect((await accept(current.token)).rows).toEqual([{ role: "viewer" }]);
    });
  });

  describe("atomic normalised tree import", () => {
    let serial = 0;
    async function space() {
      await signInAs(owner);
      await db.exec("RESET ROLE");
      const id = `cccccccc-0000-4000-8000-${String(++serial).padStart(12, "0")}`;
      await db.query("INSERT INTO families(id,created_by,surname) VALUES($1,$2,'Import Test')", [
        id,
        owner,
      ]);
      await db.query(
        "INSERT INTO family_roles(family_id,user_id,role) VALUES($1,$2,'owner'),($1,$3,'editor'),($1,$4,'viewer')",
        [id, owner, editor, viewer],
      );
      await signInAs(owner);
      return id;
    }
    const incoming = () => [
      {
        ref: "p",
        gedcom_uid: "P",
        full_name: "Parent",
        birth_year: 1942,
        birth_precision_code: "circa",
      },
      { ref: "m", gedcom_uid: "M", full_name: "Mother", married_surname: "Test" },
      { ref: "c", gedcom_uid: "C", full_name: "Child" },
    ];
    const group = "aaaaaaaa-aaaa-5aaa-aaaa-aaaaaaaaaaaa";
    const connections = () => [
      {
        from: "p",
        to: "m",
        relationship_type: "spouse",
        union_group_id: group,
        relationship_subtype: "former_spouse",
        start_year: 1960,
        end_year: 1970,
      },
      {
        from: "p",
        to: "c",
        relationship_type: "parent",
        union_group_id: group,
        relationship_subtype: "adoptive",
      },
      {
        from: "m",
        to: "c",
        relationship_type: "parent",
        union_group_id: group,
        relationship_subtype: "adoptive",
      },
    ];
    const run = (
      id: string,
      people: unknown = incoming(),
      links: unknown = connections(),
      replace = false,
    ) =>
      db.query<{ result: { added: number; reused: number; parent_links: number; unions: number } }>(
        "SELECT import_family_tree($1,$2::jsonb,$3::jsonb,$4) AS result",
        [id, JSON.stringify(people), JSON.stringify(links), replace],
      );
    it("saves the kind of marriage and status a Setlogo export brings back", async () => {
      const id = await space();
      const partnership = (kind: string, status: string) =>
        `ref,full_name,spouse,marriage_type,spouse_status\nA,A ${kind},B,${kind},${status}\nB,B ${kind},,,`;
      for (const [kind, status] of [
        ["customary", "widowed"],
        ["civil", "former"],
        ["unmarried", "former"],
      ] as const) {
        const parsed = parseCsv(partnership(kind, status));
        await run(id, parsed.persons, parsed.relationships);
      }
      const saved = await db.query(
        "SELECT union_type_code AS kind, status_code AS status FROM unions WHERE family_id=$1 ORDER BY created_at, union_type_code",
        [id],
      );
      expect(saved.rows).toHaveLength(3);
      expect(saved.rows).toEqual(
        expect.arrayContaining([
          { kind: "customary_marriage", status: "widowed" },
          { kind: "civil_marriage", status: "former" },
          { kind: "unmarried_partner", status: "former" },
        ]),
      );
    });
    it("does not merge unrelated files that reuse local CSV references", async () => {
      const id = await space();
      for (const text of [
        "ref,full_name,spouse_ref\nI1,Ada,I2\nI2,Ben,I1",
        "ref,full_name,spouse_ref\nI1,Carol,I2\nI2,David,I1",
      ]) {
        const parsed = parseCsv(text);
        expect((await run(id, parsed.persons, parsed.relationships)).rows[0]?.result.added).toBe(2);
      }
      expect(await count("persons WHERE family_id=$1", [id])).toBe(4);
      expect(await count("unions WHERE family_id=$1", [id])).toBe(2);
    });
    it("saves a separation as Separated without inventing a partnership type", async () => {
      const id = await space();
      const parsed = parseGedcom(
        "0 HEAD\n0 @A@ INDI\n1 NAME Ada /Test/\n0 @B@ INDI\n1 NAME Ben /Test/\n0 @F@ FAM\n1 HUSB @B@\n1 WIFE @A@\n1 EVEN\n2 TYPE Separation\n",
      );
      await run(id, parsed.persons, parsed.relationships);
      expect(
        (await db.query("SELECT status_code, union_type_code FROM unions WHERE family_id=$1", [id]))
          .rows,
      ).toEqual([{ status_code: "separated", union_type_code: null }]);
    });
    it("imports as an Editor with grouped parent links and one neutral import summary, then reuses stable IDs", async () => {
      const id = await space();
      await signInAs(editor);
      expect((await run(id)).rows[0]?.result).toEqual({
        added: 3,
        reused: 0,
        parent_links: 2,
        unions: 1,
      });
      expect((await run(id)).rows[0]?.result).toEqual({
        added: 0,
        reused: 3,
        parent_links: 0,
        unions: 0,
      });
      expect(await count("persons WHERE family_id=$1", [id])).toBe(3);
      expect(
        await count(
          "parent_child_links WHERE family_id=$1 AND union_id IS NOT NULL AND parentage_type_code='adoptive'",
          [id],
        ),
      ).toBe(2);
      expect(
        (
          await db.query(
            "SELECT birth_precision_code,married_surname FROM persons WHERE family_id=$1 AND gedcom_uid='M'",
            [id],
          )
        ).rows[0],
      ).toMatchObject({ married_surname: "Test" });
      await signInAs(owner);
      expect(
        await count("audit_logs WHERE family_id=$1 AND summary LIKE 'Imported family tree:%'", [
          id,
        ]),
      ).toBe(2);
    });
    it("rejects Viewer, outsider and unauthenticated imports", async () => {
      const id = await space();
      for (const actor of [viewer, outsider]) {
        await signInAs(actor);
        await expect(run(id)).rejects.toThrow("Only Owners and Editors");
      }
      await db.exec("RESET ROLE");
      await db.query("SELECT set_config('request.jwt.claims','{}',false)");
      await expect(run(id)).rejects.toThrow("Sign in");
      expect(await count("persons WHERE family_id=$1", [id])).toBe(0);
    });
    it("allows only Owners to replace a clean tree, preserving unrelated records and collaborator roles", async () => {
      const id = await space();
      await run(id);
      await db.query("INSERT INTO clan_profiles(family_id,clan_name) VALUES($1,'Keep clan')", [id]);
      await db.query(
        "INSERT INTO praise_poetry(family_id,title,poetry_type,vernacular_text,created_by) VALUES($1,'Keep praise','dithoko','Words',$2)",
        [id, owner],
      );
      await db.query(
        "INSERT INTO media(family_id,media_type,web_storage_path,uploaded_by) VALUES($1,'photo','keep.jpg',$2)",
        [id, owner],
      );
      await signInAs(editor);
      await expect(run(id, undefined, undefined, true)).rejects.toThrow("Only Owners");
      await signInAs(viewer);
      await expect(run(id, undefined, undefined, true)).rejects.toThrow("Only Owners and Editors");
      await signInAs(owner);
      expect(
        (await run(id, [{ ref: "new", gedcom_uid: "new", full_name: "New Tree" }], [], true))
          .rows[0]?.result.added,
      ).toBe(1);
      expect(await count("persons WHERE family_id=$1", [id])).toBe(1);
      for (const table of ["clan_profiles", "praise_poetry", "media"])
        expect(await count(`${table} WHERE family_id=$1`, [id])).toBe(1);
      expect(await count("family_roles WHERE family_id=$1", [id])).toBe(3);
    });
    it("blocks replacement of tagged people without deleting either the tree or memory", async () => {
      const id = await space();
      await run(id);
      const media = (
        await db.query<{ id: string }>(
          "INSERT INTO media(family_id,media_type,web_storage_path,uploaded_by) VALUES($1,'photo','keep.jpg',$2) RETURNING id",
          [id, owner],
        )
      ).rows[0]?.id;
      await db.query(
        "INSERT INTO media_person_tags(family_id,media_id,person_id) SELECT $1,$2,id FROM persons WHERE family_id=$1 AND gedcom_uid='P'",
        [id, media],
      );
      await expect(run(id, undefined, undefined, true)).rejects.toThrow("linked memories");
      expect(await count("persons WHERE family_id=$1", [id])).toBe(3);
      expect(await count("media_person_tags WHERE family_id=$1", [id])).toBe(1);
    });
    it("rolls back all people, connections and audit entries on a circular ancestry failure", async () => {
      const id = await space();
      const before = await count("audit_logs WHERE family_id=$1", [id]);
      await expect(
        run(id, incoming(), [
          { from: "p", to: "m", relationship_type: "parent" },
          { from: "m", to: "c", relationship_type: "parent" },
          { from: "c", to: "p", relationship_type: "parent" },
        ]),
      ).rejects.toThrow("circular ancestry");
      expect(await count("persons WHERE family_id=$1", [id])).toBe(0);
      expect(await count("audit_logs WHERE family_id=$1", [id])).toBe(before);
    });
    it("refuses to save two people from the file as one relative, naming them", async () => {
      const id = await space();
      await run(id, [{ ref: "piet", gedcom_uid: "piet", full_name: "Piet" }], []);
      const { rows } = await db.query<{ id: string }>("SELECT id FROM persons WHERE family_id=$1", [
        id,
      ]);
      const existing_person_id = rows[0]?.id;
      await expect(
        run(
          id,
          [
            { ref: "a", full_name: "Piet Motsake", existing_person_id },
            { ref: "b", full_name: "Motsake", existing_person_id },
          ],
          [],
        ),
      ).rejects.toThrow("Piet Motsake and Motsake are linked to the same relative");
      expect(await count("persons WHERE family_id=$1", [id])).toBe(1);
    });
    it("names a circular pair to collaborators only", async () => {
      const id = await space();
      await expect(
        run(id, incoming(), [
          { from: "p", to: "c", relationship_type: "parent" },
          { from: "c", to: "p", relationship_type: "parent" },
        ]),
      ).rejects.toThrow("Parent is already an ancestor of Child");
      await run(id);
      const { rows } = await db.query<{ p: string; c: string }>(
        "SELECT parent_person_id p, child_person_id c FROM parent_child_links WHERE family_id=$1 LIMIT 1",
        [id],
      );
      await signInAs(outsider);
      const refused = await db
        .query(
          "INSERT INTO parent_child_links(family_id,parent_person_id,child_person_id) VALUES($1,$2,$3)",
          [id, rows[0]?.c, rows[0]?.p],
        )
        .then(() => "", String);
      expect(refused).not.toBe("");
      expect(refused).not.toMatch(/Parent|Mother|Child/);
    });
    it("restores the old tree when a replacement fails after deletion", async () => {
      const id = await space();
      await run(id, [{ ref: "old", gedcom_uid: "old", full_name: "Old Tree" }], []);
      await expect(
        run(
          id,
          [
            { ref: "ok", full_name: "OK" },
            { ref: "bad", full_name: "Bad", is_living: true, death_year: 2000 },
          ],
          [],
          true,
        ),
      ).rejects.toThrow();
      expect(
        (await db.query("SELECT full_name FROM persons WHERE family_id=$1", [id])).rows,
      ).toEqual([{ full_name: "Old Tree" }]);
    });
    it("rejects cross-family existing-person matches and malformed references", async () => {
      const id = await space(),
        other = await space();
      await run(other);
      const person = (
        await db.query<{ id: string }>("SELECT id FROM persons WHERE family_id=$1 LIMIT 1", [other])
      ).rows[0]?.id;
      await expect(run(id, [{ ref: "foreign", existing_person_id: person }], [])).rejects.toThrow(
        "does not belong",
      );
      await expect(
        run(
          id,
          [
            { ref: "same", full_name: "One" },
            { ref: "same", full_name: "Two" },
          ],
          [],
        ),
      ).rejects.toThrow("distinct reference");
      expect(await count("persons WHERE family_id=$1", [id])).toBe(0);
    });
    it("enforces batch caps and partnership years on the server", async () => {
      const id = await space();
      await expect(
        run(
          id,
          Array.from({ length: 1501 }, (_, i) => ({ ref: String(i), full_name: "Person" })),
          [],
        ),
      ).rejects.toThrow("1500");
      await expect(
        run(
          id,
          incoming(),
          Array.from({ length: 4001 }, () => ({})),
        ),
      ).rejects.toThrow("4000");
      const links = connections();
      links[0]!.end_year = 1950;
      await expect(run(id, incoming(), links)).rejects.toThrow("valid and ordered");
      expect(await count("persons WHERE family_id=$1", [id])).toBe(0);
    });
    it("keeps one partnership when a matched couple is already joined, but saves a different marriage", async () => {
      const id = await space();
      const [p, m, c] = await addPeople(id, "Father Here", "Mother Here", "Child Here");
      const union = (
        await db.query<{ id: string }>(
          "INSERT INTO unions(family_id,notes) VALUES($1,'Our words') RETURNING id",
          [id],
        )
      ).rows[0]?.id;
      await db.query(
        "INSERT INTO union_partners(family_id,union_id,person_id) VALUES($1,$2,$3),($1,$2,$4)",
        [id, union, p, m],
      );
      await db.query(
        "INSERT INTO parent_child_links(family_id,parent_person_id,child_person_id,source_notes) VALUES($1,$2,$3,'Saved note')",
        [id, p, c],
      );
      const matched = [
        { ref: "p", existing_person_id: p },
        { ref: "m", existing_person_id: m },
        { ref: "c", existing_person_id: c },
      ];
      const first = (await run(id, matched)).rows[0]?.result;
      expect(first).toEqual({ added: 0, reused: 3, parent_links: 1, unions: 0 });
      expect((await db.query("SELECT id,notes FROM unions WHERE family_id=$1", [id])).rows).toEqual(
        [{ id: union, notes: "Our words" }],
      );
      expect(
        await count("parent_child_links WHERE family_id=$1 AND union_id=$2", [id, union ?? ""]),
      ).toBe(2);
      expect(
        await count("parent_child_links WHERE family_id=$1 AND source_notes='Saved note'", [id]),
      ).toBe(1);
      const marriage = (start_year: number, union_group_id: string) => ({
        from: "p",
        to: "m",
        relationship_type: "spouse",
        union_group_id,
        start_year,
      });
      await db.query("UPDATE unions SET start_year=1960 WHERE id=$1", [union]);
      await run(id, matched, [
        marriage(1960, "aaaaaaaa-aaaa-5aaa-aaaa-aaaaaaaaaaa1"),
        marriage(1980, "aaaaaaaa-aaaa-5aaa-aaaa-aaaaaaaaaaa2"),
      ]);
      expect(await count("unions WHERE family_id=$1", [id])).toBe(2);
    });
    it("reuses a selected person without overwriting their biography and never assigns civil marriage by default", async () => {
      const id = await space();
      const [existing] = await addPeople(id, "Already Here");
      await db.query("UPDATE persons SET biography='Keep these words' WHERE id=$1", [existing]);
      await run(
        id,
        [
          { ref: "p", existing_person_id: existing },
          { ref: "m", full_name: "Other" },
        ],
        [
          {
            from: "p",
            to: "m",
            relationship_type: "spouse",
            union_group_id: group,
            relationship_subtype: "unmarried_partner",
          },
        ],
      );
      expect(
        (await db.query("SELECT biography FROM persons WHERE id=$1", [existing])).rows[0],
      ).toEqual({ biography: "Keep these words" });
      expect(
        (await db.query("SELECT union_type_code FROM unions WHERE family_id=$1", [id])).rows[0],
      ).toEqual({ union_type_code: "unmarried_partner" });
    });
  });

  describe("family privacy and deletion", () => {
    it("logs person and connection changes without personal summaries", async () => {
      await signInAs(editor);
      const [p = "", c = ""] = await addPeople(familyA, "Secret parent", "Secret child");
      await db.query("UPDATE persons SET biography='Changed' WHERE id=$1", [p]);
      const connection = (await linkParent(p, c)).rows[0]?.id;
      await db.query("DELETE FROM parent_child_links WHERE id=$1", [connection]);
      await signInAs(owner);
      await db.query("DELETE FROM persons WHERE id=$1", [c]);
      const entries = await db.query<{ summary: string; action: string }>(
        "SELECT summary,action FROM audit_logs WHERE record_id IN($1,$2,$3)",
        [p, c, connection],
      );
      expect(entries.rows.map((r) => r.summary)).toEqual(
        expect.arrayContaining([
          "Added relative",
          "Changed relative",
          "Removed relative",
          "Added connection",
          "Removed connection",
        ]),
      );
      expect(entries.rows.some((r) => r.summary.includes("Secret"))).toBe(false);
      for (const user of [editor, viewer]) {
        await signInAs(user);
        expect(await count("audit_logs WHERE family_id=$1", [familyA])).toBe(0);
      }
    });
    it("blocks direct deletion and removal of the last Owner", async () => {
      await signInAs(owner);
      await expect(db.query("DELETE FROM families WHERE id=$1", [familyA])).rejects.toThrow(
        "permission denied",
      );
      await db.exec("RESET ROLE");
      await expect(
        db.query("DELETE FROM family_roles WHERE family_id=$1 AND user_id=$2", [familyA, owner]),
      ).rejects.toThrow("Give another collaborator ownership");
      for (const user of [editor, viewer]) {
        await signInAs(user);
        await expect(
          db.query("SELECT finish_family_deletion($1,$2,'Original')", [familyA, user]),
        ).rejects.toThrow("permission denied");
        await expect(
          db.query("SELECT give_family_ownership($1,$2)", [familyA, recordIds["persons"]]),
        ).rejects.toThrow("Only an Owner");
      }
    });
    it("requires exact confirmation and finishes only after all private files are gone", async () => {
      await db.exec("RESET ROLE");
      const f = "dddddddd-0000-4000-8000-000000000004";
      await db.query("INSERT INTO families(id,created_by,surname) VALUES($1,$2,'Cleanup')", [
        f,
        owner,
      ]);
      await db.query("INSERT INTO family_roles(family_id,user_id,role) VALUES($1,$2,'owner')", [
        f,
        owner,
      ]);
      await expect(
        db.query("SELECT begin_family_deletion($1,$2,'Wrong')", [f, owner]),
      ).rejects.toThrow("exact family name");
      await db.query("INSERT INTO storage.objects(bucket_id,name) VALUES('heritage-media',$1)", [
        f + "/photo.webp",
      ]);
      await db.query("SELECT begin_family_deletion($1,$2,'Cleanup')", [f, owner]);
      await expect(
        db.query("SELECT finish_family_deletion($1,$2,'Cleanup')", [f, owner]),
      ).rejects.toThrow("files still need");
      await signInAs(owner);
      await expect(addPeople(f, "Late change")).rejects.toThrow("being deleted");
      await expect(
        db.query("UPDATE families SET deletion_started_at=NULL WHERE id=$1", [f]),
      ).rejects.toThrow("deletion is in progress");
      await db.exec("RESET ROLE");
      await db.query("DELETE FROM storage.objects WHERE name=$1", [f + "/photo.webp"]);
      await db.query("SELECT finish_family_deletion($1,$2,'Cleanup')", [f, owner]);
      expect(await count("families WHERE id=$1", [f])).toBe(0);
    });
    it("blocks sole-Owner account deletion; handover allows anonymised shared contributions", async () => {
      await db.exec("RESET ROLE");
      const u = "55555555-0000-4000-8000-000000000005",
        f = "eeeeeeee-0000-4000-8000-000000000005";
      await db.query("INSERT INTO auth.users(id,email) VALUES($1,'delete@test')", [u]);
      await db.query("INSERT INTO families(id,created_by,surname) VALUES($1,$2,'Keep')", [f, u]);
      await db.query(
        "INSERT INTO family_roles(family_id,user_id,role) VALUES($1,$2,'owner'),($1,$3,'editor')",
        [f, u, owner],
      );
      await expect(db.query("SELECT delete_user_account($1)", [u])).rejects.toThrow("only Owner");
      await signInAs(u);
      const member = (
        await db.query<{ id: string }>(
          "SELECT id FROM family_roles WHERE family_id=$1 AND user_id=$2",
          [f, owner],
        )
      ).rows[0]?.id;
      await db.query("SELECT give_family_ownership($1,$2)", [f, member]);
      await db.query(
        "INSERT INTO family_stories(family_id,created_by,title,story_content) VALUES($1,$2,'Shared','Kept')",
        [f, u],
      );
      await db.exec("RESET ROLE");
      await db.query("SELECT delete_user_account($1)", [u]);
      expect(await count("auth.users WHERE id=$1", [u])).toBe(0);
      expect(await count("families WHERE id=$1", [f])).toBe(1);
      expect(await count("family_stories WHERE family_id=$1 AND created_by=$2", [f, u])).toBe(1);
      expect(
        (
          await db.query(
            "SELECT display_name,auth_user_id,avatar_storage_path FROM profiles WHERE id=$1",
            [u],
          )
        ).rows,
      ).toEqual([
        { display_name: "Deleted account", auth_user_id: null, avatar_storage_path: null },
      ]);
      await signInAs(u);
      expect(
        (
          await db.query("UPDATE profiles SET display_name='Restored' WHERE id=$1 RETURNING id", [
            u,
          ])
        ).rows,
      ).toEqual([]);
      expect(
        (
          await db.query("SELECT heritage_file_accepts_write($1) AS allowed", [
            "profiles/" + u + "/late.webp",
          ])
        ).rows,
      ).toEqual([{ allowed: false }]);
      await signInAs(owner);
      const gone = (
        await db.query<{ id: string }>(
          "INSERT INTO family_roles(family_id,user_id,role) VALUES($1,$2,'editor') RETURNING id",
          [f, u],
        )
      ).rows[0]?.id;
      await expect(db.query("SELECT give_family_ownership($1,$2)", [f, gone])).rejects.toThrow(
        "active account",
      );
      await db.exec("RESET ROLE");
      await db.query("SELECT finish_family_deletion($1,$2,'Keep')", [f, owner]);
    });
  });

  it("deletes a whole family with everything in it", async () => {
    await signInAs(owner);
    await db.exec("RESET ROLE");
    await db.query("SELECT finish_family_deletion($1,$2,$3)", [familyA, owner, "By Owner"]);
    await db.exec("RESET ROLE");
    for (const { table } of records)
      expect(await count(`public.${table} WHERE family_id = $1`, [familyA])).toBe(0);
    expect(await count("audit_logs WHERE family_id = $1", [familyA])).toBe(0);
  });

  it("keeps lookup lists readable but not changeable", async () => {
    await signInAs(viewer);
    expect(await count("jurisdictions WHERE minor_age_threshold = 18")).toBe(10);
    await expect(db.query("DELETE FROM languages")).rejects.toThrow("permission denied");
  });

  it.each([
    ["parentage_types", "code", ["biological", "adoptive", "step", "foster", "guardian"]],
    [
      "union_types",
      "code",
      ["customary_marriage", "civil_marriage", "religious_marriage", "unmarried_partner"],
    ],
    ["union_statuses", "code", ["current", "former", "widowed", "separated"]],
    ["certainty_levels", "code", ["confirmed", "oral_tradition", "uncertain", "disputed"]],
    ["clan_affiliation_types", "code", ["paternal", "maternal", "marital", "adopted"]],
    [
      "languages",
      "code",
      ["en", "zu", "xh", "st", "tn", "nso", "ts", "ve", "ss", "nr", "af", "other"],
    ],
    [
      "jurisdictions",
      "country_code",
      ["ZA", "BW", "NA", "ZW", "NG", "KE", "GH", "GB", "US", "OTHER"],
    ],
  ])("offers exactly the choices saved in %s", async (table, column, offered) => {
    await signInAs(viewer);
    const { rows } = await db.query<{ code: string }>(`SELECT ${column} AS code FROM ${table}`);
    expect(rows.map((row) => row.code).sort()).toEqual([...offered].sort());
  });

  it("protects every table with access rules and pins every privileged function", async () => {
    await db.exec("RESET ROLE");
    const { rows: open } = await db.query(
      `SELECT c.relname FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
         AND (NOT c.relrowsecurity OR NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid)
              OR has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE'))`,
    );
    expect(open).toEqual([]);
    const { rows: loose } = await db.query(
      `SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prosecdef
         AND NOT EXISTS (SELECT 1 FROM unnest(proconfig) c WHERE c LIKE 'search_path=%')`,
    );
    expect(loose).toEqual([]);
  });
});

describe("Owner-only duplicate merge", () => {
  const mergeFamily = "eaf9e728-608d-48c2-a57d-000000000009";
  const otherFamily = "eaf9e728-608d-48c2-a57d-000000000010";
  beforeAll(async () => {
    await db.exec("RESET ROLE");
    for (const id of [mergeFamily, otherFamily]) {
      await db.query("INSERT INTO families(id,created_by,surname) VALUES($1,$2,'Merge Test')", [
        id,
        owner,
      ]);
      await db.query(
        "INSERT INTO family_roles(family_id,user_id,role) VALUES($1,$2,'owner'),($1,$3,'editor'),($1,$4,'viewer')",
        [id, owner, editor, viewer],
      );
    }
  });

  const merge = (keep: string, remove: string, fields: unknown = {}) =>
    db.query("SELECT merge_duplicate_person($1,$2,$3,$4::jsonb) AS id", [
      mergeFamily,
      keep,
      remove,
      JSON.stringify(fields),
    ]);
  it("preserves normalized links, tags, reciters, storytellers and cultural details", async () => {
    await signInAs(owner);
    const [keep, remove, parent, child, partner] = await addPeople(
      mergeFamily,
      "Merge Keep",
      "Merge Duplicate",
      "Merge Parent",
      "Merge Child",
      "Merge Partner",
    );
    if (!keep || !remove || !parent || !child || !partner) throw new Error("Missing fixture");
    await linkParent(parent, keep, mergeFamily);
    await linkParent(parent, remove, mergeFamily);
    await linkParent(remove, child, mergeFamily);
    await db.query(
      "SELECT save_union($1,$2,$3,NULL,NULL,'current','confirmed','Merge partnership',NULL,NULL)",
      [mergeFamily, remove, partner],
    );
    await db.query(
      "INSERT INTO person_cultural_affiliations(family_id,person_id,affiliation_label) VALUES($1,$2,'Merge culture')",
      [mergeFamily, remove],
    );
    for (const [table, fk, base, columns, values] of [
      [
        "media_person_tags",
        "media_id",
        "media",
        "media_type,web_storage_path,uploaded_by",
        "'photo','merge-photo.jpg',$2",
      ],
      [
        "oral_history_persons",
        "oral_history_id",
        "oral_histories",
        "title,created_by,storyteller_person_id",
        "'Merge history',$2,$3",
      ],
      [
        "timeline_event_persons",
        "timeline_event_id",
        "timeline_events",
        "title,event_type,created_by",
        "'Merge event','milestone',$2",
      ],
    ]) {
      const { rows } = await db.query<{ id: string }>(
        `INSERT INTO ${base}(family_id,${columns}) VALUES($1,${values}) RETURNING id`,
        base === "oral_histories" ? [mergeFamily, owner, remove] : [mergeFamily, owner],
      );
      const id = rows[0]?.id;
      if (!id) throw new Error("Missing record");
      await db.query(
        `INSERT INTO ${table}(family_id,${fk},person_id) VALUES($1,$2,$3),($1,$2,$4)`,
        [mergeFamily, id, keep, remove],
      );
    }
    await db.query(
      "INSERT INTO praise_poetry(family_id,title,poetry_type,created_by,reciter_person_id) VALUES($1,'Merge praise','dithoko',$2,$3)",
      [mergeFamily, owner, remove],
    );
    await merge(keep, remove, {
      full_name: "Merged relative",
      biography: "Both stories",
      birth_year: 1977,
      birth_precision_code: "circa",
    });
    expect(await count("persons WHERE id=$1", [remove])).toBe(0);
    expect(
      await count(
        "parent_child_links WHERE family_id=$1 AND (parent_person_id=$2 OR child_person_id=$2)",
        [mergeFamily, keep],
      ),
    ).toBe(2);
    expect(await count("union_partners WHERE person_id=$1", [keep])).toBe(1);
    for (const table of ["media_person_tags", "oral_history_persons", "timeline_event_persons"])
      expect(await count(`${table} WHERE person_id=$1`, [keep])).toBe(1);
    expect(await count("oral_histories WHERE storyteller_person_id=$1", [keep])).toBe(1);
    expect(await count("praise_poetry WHERE reciter_person_id=$1", [keep])).toBe(1);
    expect(await count("person_cultural_affiliations WHERE person_id=$1", [keep])).toBe(1);
    const { rows } = await db.query<{
      biography: string;
      birth_year: number;
      birth_precision_code: string;
    }>("SELECT biography,birth_year,birth_precision_code FROM persons WHERE id=$1", [keep]);
    expect(rows[0]).toEqual({
      biography: "Both stories",
      birth_year: 1977,
      birth_precision_code: "circa",
    });
  });
  it("rejects Editors, Viewers and outsiders even when called directly", async () => {
    await signInAs(owner);
    const [a, b] = await addPeople(mergeFamily, "Protected A", "Protected B");
    if (!a || !b) throw new Error("Missing fixture");
    for (const user of [editor, viewer, outsider]) {
      await signInAs(user);
      await expect(merge(a, b)).rejects.toThrow("Only a family Owner");
    }
    await signInAs(owner);
    expect(await count("persons WHERE id IN ($1,$2)", [a, b])).toBe(2);
  });
  it("rejects ancestors and cross-family merges without changing any record", async () => {
    await signInAs(owner);
    const [a, b, c] = await addPeople(
      mergeFamily,
      "Merge ancestor",
      "Merge middle",
      "Merge descendant",
    );
    const [other] = await addPeople(otherFamily, "Other family");
    if (!a || !b || !c || !other) throw new Error("Missing fixture");
    await linkParent(a, b, mergeFamily);
    await linkParent(b, c, mergeFamily);
    await expect(merge(a, c, { full_name: "Wrong" })).rejects.toThrow("ancestor");
    await expect(merge(a, other)).rejects.toThrow("Both relatives must belong");
    expect(await count("persons WHERE id IN ($1,$2,$3)", [a, b, c])).toBe(3);
    await expect(merge(a, a)).rejects.toThrow("two different");
  });
  it("rolls back all rewiring when selected fields violate a date rule", async () => {
    await signInAs(owner);
    const [a, b, c] = await addPeople(
      mergeFamily,
      "Rollback Keep",
      "Rollback Remove",
      "Rollback Child",
    );
    if (!a || !b || !c) throw new Error("Missing fixture");
    await linkParent(b, c, mergeFamily);
    await expect(merge(a, b, { is_living: true, death_year: 2000 })).rejects.toThrow();
    expect(await count("persons WHERE id=$1", [b])).toBe(1);
    expect(await count("parent_child_links WHERE parent_person_id=$1", [b])).toBe(1);
  });
});

// Additional preservation cases share the isolated merge test family.
describe("duplicate merge preservation edge cases", () => {
  const space = "eaf9e728-608d-48c2-a57d-000000000009";
  it("keeps both private portraits, the selected import identifier and all clan affiliations", async () => {
    await signInAs(owner);
    const [a, b] = await addPeople(space, "Portrait A", "Portrait B");
    if (!a || !b) throw new Error("Missing fixture");
    await db.query("UPDATE persons SET avatar_storage_path=$2,gedcom_uid=$3 WHERE id=$1", [
      a,
      space + "/people/first.png",
      "merge-first",
    ]);
    await db.query("UPDATE persons SET avatar_storage_path=$2,gedcom_uid=$3 WHERE id=$1", [
      b,
      space + "/people/second.png",
      "merge-second",
    ]);
    const { rows } = await db.query<{ id: string }>(
      "INSERT INTO clan_profiles(family_id,clan_name) VALUES($1,'Merge clan') RETURNING id",
      [space],
    );
    await db.query(
      "INSERT INTO person_clan_affiliations(family_id,person_id,clan_profile_id,affiliation_type_code) VALUES($1,$2,$4,'paternal'),($1,$3,$4,'maternal')",
      [space, a, b, rows[0]?.id],
    );
    await db.query("SELECT merge_duplicate_person($1,$2,$3,$4)", [
      space,
      a,
      b,
      JSON.stringify({
        avatar_storage_path: space + "/people/second.png",
        gedcom_uid: "merge-second",
      }),
    ]);
    expect(await count("media_person_tags WHERE person_id=$1", [a])).toBe(2);
    expect(await count("person_clan_affiliations WHERE person_id=$1", [a])).toBe(2);
    expect(
      (await db.query("SELECT avatar_storage_path,gedcom_uid FROM persons WHERE id=$1", [a]))
        .rows[0],
    ).toEqual({ avatar_storage_path: space + "/people/second.png", gedcom_uid: "merge-second" });
  });
  it("combines an identical partnership without losing its children or notes", async () => {
    await signInAs(owner);
    const [a, b, partner, child] = await addPeople(
      space,
      "Couple A",
      "Couple B",
      "Couple Partner",
      "Couple Child",
    );
    if (!a || !b || !partner || !child) throw new Error("Missing fixture");
    const first = (
      await db.query<{ id: string }>(
        "SELECT save_union($1,$2,$3,NULL,NULL,'current','confirmed','First note',1977::smallint,NULL) AS id",
        [space, a, partner],
      )
    ).rows[0]?.id;
    const second = (
      await db.query<{ id: string }>(
        "SELECT save_union($1,$2,$3,NULL,NULL,'current','confirmed','Second note',1977::smallint,NULL) AS id",
        [space, b, partner],
      )
    ).rows[0]?.id;
    await db.query(
      "INSERT INTO parent_child_links(family_id,parent_person_id,child_person_id,union_id) VALUES($1,$2,$4,$5),($1,$3,$4,$6)",
      [space, a, b, child, first, second],
    );
    await db.query("SELECT merge_duplicate_person($1,$2,$3,'{}')", [space, a, b]);
    expect(await count("union_partners WHERE person_id=$1", [a])).toBe(1);
    expect(await count("parent_child_links WHERE parent_person_id=$1", [a])).toBe(1);
    expect(
      (await db.query<{ notes: string }>("SELECT notes FROM unions WHERE id=$1", [first])).rows[0]
        ?.notes,
    ).toBe("First note\n\nSecond note");
  });
});

describe("merged connections inherited from the previous app", () => {
  it("keeps normalized parents, children and partners after legacy rows cascade away", async () => {
    const space = "eaf9e728-608d-48c2-a57d-000000000009";
    await signInAs(owner);
    const [a, b, parent, child, partner] = await addPeople(
      space,
      "Legacy Keep",
      "Legacy Remove",
      "Legacy Parent",
      "Legacy Child",
      "Legacy Partner",
    );
    if (!a || !b || !parent || !child || !partner) throw new Error("Missing fixture");
    // Only this regression fixture writes retired rows, simulating records from the previous app.
    await db.query(
      "INSERT INTO relationships(family_id,person_id,related_person_id,relationship_type) VALUES($1,$2,$3,'parent'),($1,$3,$4,'parent'),($1,$3,$5,'spouse')",
      [space, parent, b, child, partner],
    );
    await db.query("SELECT merge_duplicate_person($1,$2,$3,'{}')", [space, a, b]);
    expect(
      await count(
        "parent_child_links WHERE family_id=$1 AND (parent_person_id=$2 OR child_person_id=$2)",
        [space, a],
      ),
    ).toBe(2);
    expect(await count("union_partners WHERE family_id=$1 AND person_id=$2", [space, a])).toBe(1);
  });
});

describe("duplicate merge boundary validation", () => {
  it("refuses signed-out callers and rejects protected field changes or unrelated portraits", async () => {
    const space = "eaf9e728-608d-48c2-a57d-000000000009";
    await signInAs(owner);
    const [a, b] = await addPeople(space, "Boundary A", "Boundary B");
    if (!a || !b) throw new Error("Missing fixture");
    await db.query("SELECT set_config('request.jwt.claims','{}',false)");
    await expect(
      db.query("SELECT merge_duplicate_person($1,$2,$3,'{}')", [space, a, b]),
    ).rejects.toThrow("Only a family Owner");
    await signInAs(owner);
    for (const fields of [
      { family_id: familyB },
      { avatar_storage_path: space + "/unrelated.jpg" },
    ])
      await expect(
        db.query("SELECT merge_duplicate_person($1,$2,$3,$4)", [
          space,
          a,
          b,
          JSON.stringify(fields),
        ]),
      ).rejects.toThrow();
    expect(await count("persons WHERE id IN ($1,$2)", [a, b])).toBe(2);
  });
});

describe("family duplicate dismissal access", () => {
  let serial = 0;
  async function space() {
    await db.exec("RESET ROLE");
    const id = `dddddddd-0000-4000-8000-${String(++serial).padStart(12, "0")}`;
    await db.query("INSERT INTO families(id,created_by,surname) VALUES($1,$2,'Dismiss Test')", [
      id,
      owner,
    ]);
    await db.query(
      "INSERT INTO family_roles(family_id,user_id,role) VALUES($1,$2,'owner'),($1,$3,'editor'),($1,$4,'viewer')",
      [id, owner, editor, viewer],
    );
    await signInAs(owner);
    return id;
  }
  it("lets only Owners save and undo; collaborators read, outsiders cannot", async () => {
    const familyA = await space();
    const ids = (await addPeople(familyA, "Dismiss A", "Dismiss B")).sort();
    const values = [familyA, ids[0], ids[1], owner];
    const insert = () =>
      db.query<{ id: string }>(
        "INSERT INTO person_duplicate_dismissals (family_id, person_a_id, person_b_id, dismissed_by) VALUES ($1,$2,$3,$4) RETURNING id",
        values,
      );
    for (const user of [editor, viewer, outsider]) {
      await signInAs(user);
      await expect(insert()).rejects.toThrow(/row-level security/);
    }
    await signInAs(owner);
    const { rows } = await insert();
    const id = rows[0]?.id;
    for (const user of [editor, viewer]) {
      await signInAs(user);
      expect(await count("person_duplicate_dismissals WHERE id=$1", [id])).toBe(1);
      expect(
        (await db.query("DELETE FROM person_duplicate_dismissals WHERE id=$1 RETURNING id", [id]))
          .rows,
      ).toEqual([]);
    }
    await signInAs(outsider);
    expect(await count("person_duplicate_dismissals WHERE id=$1", [id])).toBe(0);
    await signInAs(owner);
    await expect(
      db.query("UPDATE person_duplicate_dismissals SET created_at=now() WHERE id=$1", [id]),
    ).rejects.toThrow(/permission denied/);
    expect(
      (await db.query("DELETE FROM person_duplicate_dismissals WHERE id=$1 RETURNING id", [id]))
        .rows,
    ).toHaveLength(1);
  });
  it("refuses another family's person, reversed pairs and forged attribution", async () => {
    const familyA = await space();
    const familyB = await space();
    const local = await addPeople(familyA, "Local A", "Local B");
    const remote = await addPeople(familyB, "Other family");
    const insert = (ids: string[], actor = owner) =>
      db.query(
        "INSERT INTO person_duplicate_dismissals (family_id,person_a_id,person_b_id,dismissed_by) VALUES ($1,$2,$3,$4)",
        [familyA, ids[0], ids[1], actor],
      );
    await expect(insert([local[0]!, remote[0]!].sort())).rejects.toThrow(/foreign key/);
    await expect(insert([...local].sort().reverse())).rejects.toThrow(/check constraint/);
    await expect(insert([...local].sort(), editor)).rejects.toThrow(/row-level security/);
  });
});

describe("separate person name persistence", () => {
  it("saves married surnames on create and edit and keeps them when an older edit omits the field", async () => {
    await signInAs(owner);
    const family = await db.query<{ id: string }>(
      "SELECT create_family_space(p_surname=>'Name Test',p_self_name=>'Owner',p_country_code=>'ZA') AS id",
    );
    const nameFamily = family.rows[0]?.id;
    expect(nameFamily).toBeTruthy();
    const created = await db.query<{ id: string }>(
      "SELECT save_person($1,$2::jsonb,p_clans=>'[]'::jsonb,p_cultures=>'[]'::jsonb) AS id",
      [
        nameFamily,
        JSON.stringify({
          full_name: "Jane Meja",
          surname: "Mabulana",
          married_surname: "Thobejane",
          birth_precision_code: "unknown",
          death_precision_code: "unknown",
        }),
      ],
    );
    const id = created.rows[0]?.id;
    expect(id).toBeTruthy();
    expect(
      (await db.query("SELECT full_name,surname,married_surname FROM persons WHERE id=$1", [id]))
        .rows,
    ).toEqual([{ full_name: "Jane Meja", surname: "Mabulana", married_surname: "Thobejane" }]);
    await db.query(
      "SELECT save_person($1,$2::jsonb,$3,p_clans=>'[]'::jsonb,p_cultures=>'[]'::jsonb)",
      [nameFamily, JSON.stringify({ married_surname: "Dube" }), id],
    );
    await db.query(
      "SELECT save_person($1,$2::jsonb,$3,p_clans=>'[]'::jsonb,p_cultures=>'[]'::jsonb)",
      [nameFamily, JSON.stringify({ full_name: "Jane Meja Updated" }), id],
    );
    expect(
      (await db.query("SELECT full_name,surname,married_surname FROM persons WHERE id=$1", [id]))
        .rows,
    ).toEqual([{ full_name: "Jane Meja Updated", surname: "Mabulana", married_surname: "Dube" }]);
  });
});

describe("a relative's private phone number", () => {
  it("is saved, kept by an edit that leaves it out, imported and merged, and read only by the family", async () => {
    await signInAs(owner);
    const space = (
      await db.query<{ id: string }>(
        "SELECT create_family_space(p_surname=>'Phone Test',p_self_name=>'Owner',p_country_code=>'ZA') AS id",
      )
    ).rows[0]?.id;
    const save = async (details: object, id: string | null = null) =>
      (
        await db.query<{ id: string }>(
          "SELECT save_person($1,$2::jsonb,$3,p_clans=>'[]'::jsonb,p_cultures=>'[]'::jsonb) AS id",
          [space, JSON.stringify(details), id],
        )
      ).rows[0]?.id ?? "";
    const phoneOf = async (id: string) =>
      (await db.query("SELECT phone_number FROM persons WHERE id=$1", [id])).rows;
    const unknown = { birth_precision_code: "unknown", death_precision_code: "unknown" };
    const first = await save({ full_name: "Lerato", phone_number: "071 000 0000", ...unknown });
    await save({ full_name: "Lerato Updated" }, first);
    expect(await phoneOf(first)).toEqual([{ phone_number: "071 000 0000" }]);
    // Setlogo's earlier version saves people without naming the number at all.
    const second = await save({ full_name: "Lerato Again", ...unknown });
    expect(await phoneOf(second)).toEqual([{ phone_number: "" }]);
    await db.query("SELECT import_family_tree($1,$2::jsonb,'[]'::jsonb,false)", [
      space,
      JSON.stringify([
        { ref: "n", gedcom_uid: "N", full_name: "Neo", phone_number: "+267 71 000 000" },
      ]),
    ]);
    expect(
      (
        await db.query("SELECT phone_number FROM persons WHERE family_id=$1 AND gedcom_uid='N'", [
          space,
        ])
      ).rows,
    ).toEqual([{ phone_number: "+267 71 000 000" }]);
    await db.query("SELECT merge_duplicate_person($1,$2,$3,$4)", [
      space,
      second,
      first,
      JSON.stringify({ phone_number: "071 000 0000" }),
    ]);
    expect(await phoneOf(second)).toEqual([{ phone_number: "071 000 0000" }]);
    await signInAs(outsider);
    expect(await phoneOf(second)).toEqual([]);
  });
});

describe("whose account each person on the tree is", () => {
  const taken = "This person is already linked to another collaborator's account.";
  async function family(...names: string[]) {
    await signInAs(owner);
    const created = await db.query<{ id: string }>(
      "SELECT create_family_space(p_surname=>'Link Test',p_self_name=>'Creator',p_country_code=>'ZA') AS id",
    );
    const id = created.rows[0]?.id ?? "";
    await db.query(
      "INSERT INTO family_roles(family_id,user_id,role) VALUES($1,$2,'editor'),($1,$3,'viewer')",
      [id, editor, viewer],
    );
    return { id, people: await addPeople(id, ...names) };
  }
  const claim = (familyId: string, personId: string | null | undefined) =>
    db.query("SELECT set_my_family_person($1,$2)", [familyId, personId]);
  const personOf = async (familyId: string, userId: string) => {
    await db.exec("RESET ROLE");
    const { rows } = await db.query<{ full_name: string | null }>(
      `SELECT p.full_name FROM family_roles r LEFT JOIN persons p ON p.id = r.person_id
        WHERE r.family_id = $1 AND r.user_id = $2`,
      [familyId, userId],
    );
    return rows[0] ? rows[0].full_name : "no access";
  };
  const invite = async (familyId: string, personId: string | undefined) => {
    await signInAs(owner);
    const { rows } = await db.query<{ token: string }>(
      "INSERT INTO family_invites(family_id,created_by,role,person_id) VALUES($1,$2,'viewer',$3) RETURNING token",
      [familyId, owner, personId],
    );
    return rows[0]?.token;
  };

  it("links a new family's creator to their own person", async () => {
    const { id } = await family();
    expect(await personOf(id, owner)).toBe("Creator");
    // The way the previously published app creates a family.
    await signInAs(owner);
    const { rows } = await db.query<{ id: string }>(
      "SELECT create_family_space('Older App','','','Earlier creator',NULL::date,'') AS id",
    );
    expect(await personOf(rows[0]?.id ?? "", owner)).toBe("Earlier creator");
  });

  it("lets every role claim, switch and unlink only themselves", async () => {
    const { id, people } = await family("Sipho", "Thandi");
    for (const user of [editor, viewer]) {
      await signInAs(user);
      await claim(id, people[0]);
      expect(await personOf(id, user)).toBe("Sipho");
      await signInAs(user);
      await claim(id, people[1]);
      expect(await personOf(id, user)).toBe("Thandi");
      await signInAs(user);
      await claim(id, null);
      expect(await personOf(id, user)).toBeNull();
    }
    expect(await personOf(id, owner)).toBe("Creator");
  });

  it("never gives one person to two accounts", async () => {
    const { id, people } = await family("Sipho");
    await signInAs(editor);
    await claim(id, people[0]);
    await signInAs(viewer);
    await expect(claim(id, people[0])).rejects.toThrow(taken);
    await signInAs(owner);
    await expect(
      db.query("UPDATE family_roles SET person_id=$1 WHERE family_id=$2 AND user_id=$3", [
        people[0],
        id,
        viewer,
      ]),
    ).rejects.toThrow(/duplicate key/);
    expect(await personOf(id, viewer)).toBeNull();
  });

  it("refuses outsiders, signed-out callers and people of another family", async () => {
    const { id, people } = await family("Sipho");
    const other = await family("Elsewhere");
    await signInAs(outsider);
    await expect(claim(id, people[0])).rejects.toThrow(/Only people in this family/);
    await signInAs(viewer);
    await expect(claim(id, other.people[0])).rejects.toThrow(/not on this family's tree/);
    await signInAs(owner);
    await expect(invite(id, other.people[0])).rejects.toThrow(/foreign key/);
    await db.exec("RESET ROLE; SET ROLE anon");
    await expect(claim(id, people[0])).rejects.toThrow(/permission denied/);
    await db.exec("RESET ROLE");
  });

  it("lets only Owners say who another collaborator is", async () => {
    const { id, people } = await family("Sipho");
    const assign = () =>
      db.query("UPDATE family_roles SET person_id=$1 WHERE family_id=$2 AND user_id=$3", [
        people[0],
        id,
        viewer,
      ]);
    await signInAs(editor);
    await assign();
    expect(await personOf(id, viewer)).toBeNull();
    await signInAs(owner);
    await assign();
    expect(await personOf(id, viewer)).toBe("Sipho");
  });

  it("links an invited relative on joining, and still lets them in when the person was claimed", async () => {
    const { id, people } = await family("Sipho", "Thandi");
    const free = await invite(id, people[0]);
    const claimed = await invite(id, people[1]);
    await signInAs(editor);
    await claim(id, people[1]);
    await signInAs(outsider);
    await db.query("SELECT * FROM accept_family_invite($1)", [claimed]);
    expect(await personOf(id, outsider)).toBeNull();
    // Someone who already has access gets the link too, and keeps their role.
    await signInAs(outsider);
    await db.query("SELECT * FROM accept_family_invite($1)", [free]);
    expect(await personOf(id, outsider)).toBe("Sipho");
    // A person they chose themselves is never replaced by an invitation.
    const another = await invite(id, (await addPeople(id, "Lerato"))[0]);
    await signInAs(outsider);
    await db.query("SELECT * FROM accept_family_invite($1)", [another]);
    expect(await personOf(id, outsider)).toBe("Sipho");
  });

  it("moves links to the kept person when duplicates are merged, unless that person is taken", async () => {
    const { id, people } = await family("Kept", "Duplicate", "Second duplicate");
    const merge = (removed: string | undefined) =>
      db.query("SELECT merge_duplicate_person($1,$2,$3,'{}'::jsonb)", [id, people[0], removed]);
    const token = await invite(id, people[1]);
    await signInAs(viewer);
    await claim(id, people[1]);
    await signInAs(editor);
    await claim(id, people[2]);
    await signInAs(owner);
    await merge(people[1]);
    expect(await personOf(id, viewer)).toBe("Kept");
    expect(
      (await db.query("SELECT person_id FROM family_invites WHERE token=$1", [token])).rows,
    ).toEqual([{ person_id: people[0] }]);
    await signInAs(owner);
    await merge(people[2]);
    expect(await personOf(id, viewer)).toBe("Kept");
    expect(await personOf(id, editor)).toBeNull();
  });

  it("only clears the link when a person is deleted, and still deletes a whole family", async () => {
    const { id, people } = await family("Sipho");
    const token = await invite(id, people[0]);
    await signInAs(viewer);
    await claim(id, people[0]);
    await signInAs(owner);
    await db.query("DELETE FROM persons WHERE id=$1", [people[0]]);
    expect(await personOf(id, viewer)).toBeNull();
    expect(
      (await db.query("SELECT person_id FROM family_invites WHERE token=$1", [token])).rows,
    ).toEqual([{ person_id: null }]);
    await db.query("SELECT finish_family_deletion($1,$2,'Link Test')", [id, owner]);
    expect(await personOf(id, owner)).toBe("no access");
  });

  it("logs a changed place on the tree apart from a changed role, without names", async () => {
    const { id, people } = await family("Sipho");
    await signInAs(viewer);
    await claim(id, people[0]);
    await signInAs(owner);
    await db.query("UPDATE family_roles SET role='editor' WHERE family_id=$1 AND user_id=$2", [
      id,
      viewer,
    ]);
    const { rows } = await db.query<{ summary: string }>(
      "SELECT summary FROM audit_logs WHERE family_id=$1 AND table_name='family_roles' AND action='update' ORDER BY created_at",
      [id],
    );
    expect(rows.map((row) => row.summary)).toEqual([
      "Changed collaborator's place on the tree",
      "Changed collaborator role",
    ]);
  });
});

describe("optional starter people in new family spaces", () => {
  it("creates an empty tree with full Owner access, even when a name was supplied", async () => {
    await signInAs(owner);
    const { rows } = await db.query<{ id: string }>(
      "SELECT create_family_space(p_surname=>'Demo Family',p_self_name=>'Ignored',p_create_self=>false) AS id",
    );
    const id = rows[0]?.id;
    expect((await db.query("SELECT id FROM persons WHERE family_id=$1", [id])).rows).toEqual([]);
    expect(
      (await db.query("SELECT role,person_id FROM family_roles WHERE family_id=$1", [id])).rows,
    ).toEqual([{ role: "owner", person_id: null }]);
    expect(
      (
        await db.query("UPDATE families SET motto='Owner can edit' WHERE id=$1 RETURNING motto", [
          id,
        ])
      ).rows,
    ).toEqual([{ motto: "Owner can edit" }]);
    await signInAs(outsider);
    expect((await db.query("SELECT id FROM families WHERE id=$1", [id])).rows).toEqual([]);
  });
  it("accepts blank and null starter names through the existing signature", async () => {
    await signInAs(owner);
    for (const name of [null, "   "]) {
      const { rows } = await db.query<{ id: string }>(
        "SELECT create_family_space(p_surname=>'Empty',p_self_name=>$1,p_country_code=>'ZA') AS id",
        [name],
      );
      expect(
        (await db.query("SELECT id FROM persons WHERE family_id=$1", [rows[0]?.id])).rows,
      ).toEqual([]);
    }
  });
  it("copies selected details into one linked starter with a normalized clan", async () => {
    await signInAs(owner);
    const { rows } = await db.query<{ id: string }>(
      `SELECT create_family_space(p_surname=>'New Family',p_self_name=>'Lerato',p_create_self=>true,p_birth_year=>1980::smallint,p_birth_precision=>'circa',p_birth_place=>'Matlala',p_self_details=>'${JSON.stringify({ surname: "Mokoena", married_surname: "Molefe", gender: "female", phone_number: "071 000 0000", clan_name: "Bakwena" })}'::jsonb) AS id`,
    );
    const id = rows[0]?.id;
    expect(
      (
        await db.query(
          "SELECT p.full_name,p.surname,p.married_surname,p.gender,p.phone_number,p.birth_year,p.birth_place FROM persons p JOIN family_roles r ON r.person_id=p.id AND r.family_id=p.family_id WHERE p.family_id=$1",
          [id],
        )
      ).rows,
    ).toEqual([
      {
        full_name: "Lerato",
        surname: "Mokoena",
        married_surname: "Molefe",
        gender: "female",
        phone_number: "071 000 0000",
        birth_year: 1980,
        birth_place: "Matlala",
      },
    ]);
    expect(
      (await db.query("SELECT clan_name FROM clan_profiles WHERE family_id=$1", [id])).rows,
    ).toEqual([{ clan_name: "Bakwena" }]);
  });
});
