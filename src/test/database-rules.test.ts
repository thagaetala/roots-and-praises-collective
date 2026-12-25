import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Runs the project's real migrations in an in-memory Postgres, so these tests
// exercise the same access rules and triggers as the live database.

const migrationsDir = path.resolve(__dirname, "../../drizzle/migrations");
const familyA = "aaaaaaaa-0000-4000-8000-000000000001";
const familyB = "bbbbbbbb-0000-4000-8000-000000000002";
const owner = "11111111-0000-4000-8000-000000000001";
const editor = "22222222-0000-4000-8000-000000000002";

// The parts of the hosted platform that the migrations refer to.
const platform = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA auth; CREATE SCHEMA storage;
  CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}');
  CREATE TABLE storage.objects (id uuid, bucket_id text, name text, owner uuid);
  CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
    AS $$ SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
    AS $$ SELECT (auth.jwt() ->> 'sub')::uuid $$;
  GRANT USAGE ON SCHEMA auth, storage, public TO anon, authenticated, service_role;
`;

const records: { table: string; author?: "created_by" | "contributor_id"; insert: string }[] = [
  { table: "persons", insert: "(family_id, full_name) VALUES ($1, 'Test')" },
  {
    table: "relationships",
    insert: `(family_id, person_id, related_person_id, relationship_type)
      SELECT $1, min(id::text)::uuid, max(id::text)::uuid, 'parent' FROM public.persons WHERE family_id = $1`,
  },
  { table: "clan_profiles", insert: "(family_id, clan_name) VALUES ($1, 'Test')" },
  {
    table: "praise_poetry",
    author: "created_by",
    insert:
      "(family_id, created_by, title, poetry_type, content) VALUES ($1, $2, 'Test', 'dithoko', 'Test')",
  },
  {
    table: "albums",
    author: "created_by",
    insert: "(family_id, created_by, title) VALUES ($1, $2, 'Test')",
  },
  {
    table: "media",
    author: "contributor_id",
    insert:
      "(family_id, contributor_id, title, media_type, storage_path) VALUES ($1, $2, 'Test', 'photo', 'a.jpg')",
  },
  {
    table: "oral_histories",
    author: "contributor_id",
    insert: "(family_id, contributor_id, title) VALUES ($1, $2, 'Test')",
  },
  {
    table: "timeline_events",
    author: "created_by",
    insert:
      "(family_id, created_by, title, event_type, event_date) VALUES ($1, $2, 'Test', 'milestone', '2000-01-01')",
  },
  {
    table: "family_stories",
    author: "created_by",
    insert: "(family_id, created_by, title, story_content) VALUES ($1, $2, 'Test', 'Test')",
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

beforeAll(async () => {
  db = new PGlite();
  await db.exec(platform);
  for (const file of readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    await db.exec(readFileSync(path.join(migrationsDir, file), "utf8"));
  }
  await db.query("INSERT INTO auth.users (id, email) VALUES ($1, 'o@test'), ($2, 'e@test')", [
    owner,
    editor,
  ]);
  for (const familyId of [familyA, familyB]) {
    await db.query("INSERT INTO families (id, created_by, surname) VALUES ($1, $2, 'Original')", [
      familyId,
      owner,
    ]);
    await db.query(
      "INSERT INTO family_roles (family_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'editor')",
      [familyId, owner, editor],
    );
  }
  await db.query("INSERT INTO persons (family_id, full_name) VALUES ($1, 'Another')", [familyA]);
  await signInAs(owner);
  for (const { table, author, insert } of records) {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO public.${table} ${insert} RETURNING id`,
      author ? [familyA, owner] : [familyA],
    );
    recordIds[table] = rows[0]?.id ?? "";
  }
}, 60_000);

afterAll(() => db.close());

describe("family record rules in the database", () => {
  it.each(records)(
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
    async ({ table, author }) => {
      await signInAs(editor);
      const { rows } = await db.query(
        `UPDATE public.${table} SET title = 'Edited', family_id = $1, ${author} = $2 WHERE id = $3
         RETURNING title, ${author} AS author`,
        [familyA, editor, recordIds[table]],
      );
      expect(rows).toEqual([{ title: "Edited", author: owner }]);
    },
  );

  it("lets only the Owner change the family's name, motto, note and cover", async () => {
    const change = (surname: string) =>
      db.query(
        `UPDATE families SET surname = $1, motto = $1, description = $1, cover_image_url = $1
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

  it("rejects circular ancestry on insert and update, including child-direction edges", async () => {
    await signInAs(editor);
    const { rows: people } = await db.query<{ id: string }>(
      "INSERT INTO persons (family_id, full_name) VALUES ($1, 'Grandparent'), ($1, 'Parent'), ($1, 'Grandchild') RETURNING id",
      [familyA],
    );
    const g = people[0]!.id,
      p = people[1]!.id,
      c = people[2]!.id;
    await db.query(
      "INSERT INTO relationships (family_id,person_id,related_person_id,relationship_type) VALUES ($1,$2,$3,'parent'),($1,$4,$3,'child')",
      [familyA, g, p, c],
    );
    await expect(
      db.query(
        "INSERT INTO relationships (family_id,person_id,related_person_id,relationship_type) VALUES ($1,$2,$3,'parent')",
        [familyA, c, g],
      ),
    ).rejects.toThrow("circular ancestry");
    await expect(
      db.query(
        "INSERT INTO relationships (family_id,person_id,related_person_id,relationship_type) VALUES ($1,$2,$3,'child')",
        [familyA, g, c],
      ),
    ).rejects.toThrow("circular ancestry");
    const { rows } = await db.query<{ id: string }>(
      "INSERT INTO relationships (family_id,person_id,related_person_id,relationship_type,relationship_subtype) VALUES ($1,$2,$3,'spouse','former_spouse') RETURNING id",
      [familyA, c, g],
    );
    await expect(
      db.query("UPDATE relationships SET relationship_type='parent' WHERE id=$1", [rows[0]!.id]),
    ).rejects.toThrow("circular ancestry");
  });

  it.each(["biological", "adoptive", "step", "foster", "guardian"])(
    "adds a %s parent without overwriting another link",
    async (subtype) => {
      await signInAs(editor);
      const { rows } = await db.query<{ id: string }>(
        "INSERT INTO persons (family_id,full_name) VALUES ($1,'Parent'),($1,'Child') RETURNING id",
        [familyA],
      );
      const { rows: links } = await db.query(
        "INSERT INTO relationships (family_id,person_id,related_person_id,relationship_type,relationship_subtype,certainty,notes) VALUES ($1,$2,$3,'parent','biological','confirmed',''),($1,$2,$3,'parent',$4,'oral_tradition','Remembered') RETURNING relationship_subtype, certainty, notes",
        [familyA, rows[0]!.id, rows[1]!.id, subtype],
      );
      expect(links).toEqual([
        { relationship_subtype: "biological", certainty: "confirmed", notes: "" },
        { relationship_subtype: subtype, certainty: "oral_tradition", notes: "Remembered" },
      ]);
    },
  );

  it("lets Editors remove a link, not a person, while Viewers cannot remove links", async () => {
    await signInAs(editor);
    const id = recordIds["relationships"]!;
    const { rows: endpoints } = await db.query<{ person_id: string; related_person_id: string }>(
      "SELECT person_id,related_person_id FROM relationships WHERE id=$1",
      [id],
    );
    await db.exec("RESET ROLE");
    const viewer = "33333333-0000-4000-8000-000000000003";
    await db.query("INSERT INTO auth.users(id,email) VALUES ($1,'v@test')", [viewer]);
    await db.query("INSERT INTO family_roles(family_id,user_id,role) VALUES ($1,$2,'viewer')", [
      familyA,
      viewer,
    ]);
    await signInAs(viewer);
    expect(
      (await db.query("DELETE FROM relationships WHERE id=$1 RETURNING id", [id])).rows,
    ).toEqual([]);
    await signInAs(editor);
    expect(
      (await db.query("DELETE FROM relationships WHERE id=$1 RETURNING id", [id])).rows,
    ).toEqual([{ id }]);
    const a = endpoints[0]!.person_id,
      b = endpoints[0]!.related_person_id;
    expect(
      (await db.query("SELECT id FROM persons WHERE id IN ($1,$2)", [a, b])).rows,
    ).toHaveLength(2);
    expect((await db.query("DELETE FROM persons WHERE id=$1 RETURNING id", [a])).rows).toEqual([]);
    await signInAs(owner);
    expect((await db.query("DELETE FROM persons WHERE id=$1 RETURNING id", [a])).rows).toEqual([
      { id: a },
    ]);
  });

  it("rejects self-links and endpoints from another family", async () => {
    await signInAs(editor);
    const { rows: a } = await db.query<{ id: string }>(
      "INSERT INTO persons(family_id,full_name) VALUES ($1,'A') RETURNING id",
      [familyA],
    );
    const { rows: b } = await db.query<{ id: string }>(
      "INSERT INTO persons(family_id,full_name) VALUES ($1,'B') RETURNING id",
      [familyB],
    );
    await expect(
      db.query(
        "INSERT INTO relationships(family_id,person_id,related_person_id,relationship_type) VALUES ($1,$2,$2,'parent')",
        [familyA, a[0]!.id],
      ),
    ).rejects.toThrow("different");
    await expect(
      db.query(
        "INSERT INTO relationships(family_id,person_id,related_person_id,relationship_type) VALUES ($1,$2,$3,'parent')",
        [familyA, a[0]!.id, b[0]!.id],
      ),
    ).rejects.toThrow("from this family");
  });
});
