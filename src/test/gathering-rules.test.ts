// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// All fixtures stay in an isolated Postgres; no live family records are written.
const a = "aaaaaaaa-0000-4000-8000-000000000001";
const b = "bbbbbbbb-0000-4000-8000-000000000002";
const owner = "11111111-0000-4000-8000-000000000001";
const editor = "22222222-0000-4000-8000-000000000002";
const viewer = "33333333-0000-4000-8000-000000000003";
const host = "44444444-0000-4000-8000-000000000004";
const outsider = "55555555-0000-4000-8000-000000000005";
let db: PGlite;
let gathering = "";
let otherGathering = "";
let personB = "";
let albumB = "";

async function signIn(id: string) {
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: id })]);
  await db.exec("SET ROLE authenticated");
}

async function pledge(user = viewer, status = "pledged") {
  const result = await db.query<{ id: string }>(
    `INSERT INTO gathering_contributions(family_id,gathering_id,contributor_user_id,contributor_name,status,amount)
     VALUES ($1,$2,$3,'Fictional contributor',$4,100) RETURNING id`,
    [a, gathering, user, status],
  );
  return result.rows[0]?.id ?? "";
}

beforeAll(async () => {
  db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE SCHEMA storage; CREATE SCHEMA extensions;
    CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb DEFAULT '{}');
    CREATE TABLE storage.objects(id uuid,bucket_id text,name text,owner uuid,metadata jsonb);
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
      SELECT COALESCE(NULLIF(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (auth.jwt()->>'sub')::uuid $$;
    CREATE FUNCTION storage.operation() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_setting('storage.operation',true) $$;
    CREATE FUNCTION storage.allow_any_operation(text[]) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT storage.operation()=ANY($1) $$;
    GRANT USAGE ON SCHEMA auth,storage,public TO anon,authenticated,service_role;
  `);
  const dir = path.resolve(__dirname, "../../drizzle/migrations");
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(readFileSync(path.join(dir, file), "utf8"));
  }
  await db.query("INSERT INTO auth.users(id) SELECT unnest($1::uuid[])", [
    [owner, editor, viewer, host, outsider],
  ]);
  await db.query(
    "INSERT INTO families(id,created_by,surname) VALUES ($1,$3,'Sample A'),($2,$3,'Sample B')",
    [a, b, owner],
  );
  await db.query(
    `INSERT INTO family_roles(family_id,user_id,role) VALUES
    ($1,$3,'owner'),($2,$3,'owner'),($1,$4,'editor'),($2,$4,'editor'),($1,$5,'viewer'),($1,$6,'viewer')`,
    [a, b, owner, editor, viewer, host],
  );
  personB =
    (
      await db.query<{ id: string }>(
        "INSERT INTO persons(family_id,full_name) VALUES ($1,'Sample person') RETURNING id",
        [b],
      )
    ).rows[0]?.id ?? "";
  albumB =
    (
      await db.query<{ id: string }>(
        "INSERT INTO albums(family_id,created_by,title) VALUES ($1,$2,'Sample album') RETURNING id",
        [b, owner],
      )
    ).rows[0]?.id ?? "";
  await signIn(owner);
  gathering =
    (
      await db.query<{ id: string }>(
        `INSERT INTO family_gatherings(family_id,title,created_by,host_user_id,payment_instructions)
    VALUES ($1,'Sample Are Tsebaneng',$2,$3,'Private EFT details') RETURNING id`,
        [a, owner, host],
      )
    ).rows[0]?.id ?? "";
  otherGathering =
    (
      await db.query<{ id: string }>(
        "INSERT INTO family_gatherings(family_id,title,created_by) VALUES ($1,'Other family',$2) RETURNING id",
        [b, owner],
      )
    ).rows[0]?.id ?? "";
}, 60_000);

afterAll(async () => {
  await db.close();
});

describe("Are Tsebaneng database access", () => {
  it("enables RLS and grants authenticated access on all three tables", async () => {
    await db.exec("RESET ROLE");
    const { rows } = await db.query<{
      relrowsecurity: boolean;
      write: boolean;
    }>(`SELECT relrowsecurity,
      has_table_privilege('authenticated',oid,'INSERT') AS write FROM pg_class
      WHERE relname IN ('family_gatherings','gathering_rsvps','gathering_contributions')`);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.relrowsecurity && r.write)).toBe(true);
  });

  it.each([viewer, outsider])(
    "hides another family's gathering and bank details from %s",
    async (user) => {
      await signIn(user);
      expect(
        (
          await db.query("SELECT payment_instructions FROM family_gatherings WHERE family_id=$1", [
            b,
          ])
        ).rows,
      ).toEqual([]);
    },
  );

  it.each(["family_gatherings", "gathering_rsvps", "gathering_contributions"])(
    "denies anonymous reads of %s",
    async (table) => {
      await db.exec("RESET ROLE; SET ROLE anon");
      await expect(db.query(`SELECT * FROM ${table}`)).rejects.toThrow(/permission denied/);
    },
  );

  it("allows a Viewer to RSVP, update and delete only their own RSVP", async () => {
    await signIn(viewer);
    const id =
      (
        await db.query<{ id: string }>(
          `INSERT INTO gathering_rsvps(family_id,gathering_id,user_id,attendee_name)
      VALUES ($1,$2,$3,'Sample RSVP') RETURNING id`,
          [a, gathering, viewer],
        )
      ).rows[0]?.id ?? "";
    expect(
      (
        await db.query(
          "UPDATE gathering_rsvps SET rsvp_status='maybe',guest_count=2 WHERE id=$1 RETURNING id",
          [id],
        )
      ).rows,
    ).toHaveLength(1);
    await signIn(host);
    expect(
      (await db.query("UPDATE gathering_rsvps SET notes='Not mine' WHERE id=$1 RETURNING id", [id]))
        .rows,
    ).toEqual([]);
    expect(
      (await db.query("DELETE FROM gathering_rsvps WHERE id=$1 RETURNING id", [id])).rows,
    ).toEqual([]);
    await signIn(viewer);
    expect(
      (await db.query("DELETE FROM gathering_rsvps WHERE id=$1 RETURNING id", [id])).rows,
    ).toHaveLength(1);
  });

  it("rejects a Viewer's RSVP on behalf of another account", async () => {
    await signIn(viewer);
    await expect(
      db.query(
        `INSERT INTO gathering_rsvps(family_id,gathering_id,user_id,attendee_name)
      VALUES ($1,$2,$3,'Other account')`,
        [a, gathering, host],
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("enforces one RSVP per account per gathering and bounded guest counts", async () => {
    await signIn(editor);
    await db.query(
      `INSERT INTO gathering_rsvps(family_id,gathering_id,user_id,attendee_name) VALUES ($1,$2,$3,'Sample')`,
      [a, gathering, editor],
    );
    await expect(
      db.query(
        `INSERT INTO gathering_rsvps(family_id,gathering_id,user_id,attendee_name) VALUES ($1,$2,$3,'Sample')`,
        [a, gathering, editor],
      ),
    ).rejects.toThrow(/unique/);
    for (const guests of [0, 51]) {
      await expect(
        db.query(
          `INSERT INTO gathering_rsvps(family_id,gathering_id,attendee_name,guest_count) VALUES ($1,$2,'Sample',$3)`,
          [a, gathering, guests],
        ),
      ).rejects.toThrow(/check constraint/);
    }
  });

  it("lets Viewers pledge and mark EFT sent but not self-confirm or forge confirmation", async () => {
    await signIn(viewer);
    const id = await pledge();
    expect(
      (
        await db.query(
          "UPDATE gathering_contributions SET status='paid_pending_confirmation',payment_method='EFT' WHERE id=$1 RETURNING status",
          [id],
        )
      ).rows,
    ).toHaveLength(1);
    await expect(
      db.query("UPDATE gathering_contributions SET status='confirmed' WHERE id=$1", [id]),
    ).rejects.toThrow(/confirm/);
    await expect(
      db.query(
        "UPDATE gathering_contributions SET confirmed_by=$2,confirmed_at=now() WHERE id=$1",
        [id, owner],
      ),
    ).rejects.toThrow(/Confirmation/);
    await expect(pledge(viewer, "confirmed")).rejects.toThrow(/confirm/);
    await expect(pledge(host)).rejects.toThrow(/row-level security/);
  });

  it.each([editor, host])(
    "allows authorised %s to confirm another contribution and stamps attribution",
    async (user) => {
      await signIn(viewer);
      const id = await pledge();
      await signIn(user);
      const { rows } = await db.query<{ confirmed_by: string; confirmed_at: string }>(
        "UPDATE gathering_contributions SET status='confirmed',confirmed_by=$2,confirmed_at='2000-01-01' WHERE id=$1 RETURNING confirmed_by,confirmed_at",
        [id, outsider],
      );
      expect(rows[0]?.confirmed_by).toBe(user);
      expect(String(rows[0]?.confirmed_at)).not.toContain("2000");
      await signIn(viewer);
      expect(
        (
          await db.query("UPDATE gathering_contributions SET amount=1 WHERE id=$1 RETURNING id", [
            id,
          ])
        ).rows,
      ).toEqual([]);
      expect(
        (await db.query("DELETE FROM gathering_contributions WHERE id=$1 RETURNING id", [id])).rows,
      ).toEqual([]);
    },
  );

  it("does not allow a Viewer host to confirm their own pledge", async () => {
    await signIn(host);
    const id = await pledge(host);
    await expect(
      db.query("UPDATE gathering_contributions SET status='confirmed' WHERE id=$1", [id]),
    ).rejects.toThrow(/confirm/);
    await expect(
      db.query(
        "UPDATE gathering_contributions SET contributor_user_id=$2,status='confirmed' WHERE id=$1",
        [id, viewer],
      ),
    ).rejects.toThrow(/attribution/);
  });

  it("lets a Viewer host record and change answers for relatives without an account only", async () => {
    const record = (user: string | null, into = gathering, family = a) =>
      db.query<{ id: string }>(
        `INSERT INTO gathering_rsvps(family_id,gathering_id,user_id,attendee_name)
         VALUES ($1,$2,$3,'Sample elder') RETURNING id`,
        [family, into, user],
      );
    const change = (id: string) =>
      db.query("UPDATE gathering_rsvps SET guest_count=3 WHERE id=$1 RETURNING id", [id]);
    await signIn(host);
    const elder = (await record(null)).rows[0]?.id ?? "";
    expect((await change(elder)).rows).toHaveLength(1);
    await expect(record(viewer)).rejects.toThrow(/row-level security/);
    await expect(record(null, otherGathering, b)).rejects.toThrow(/row-level security/);
    // Another Viewer, who hosts nothing, can do neither.
    await signIn(viewer);
    await expect(record(null)).rejects.toThrow(/row-level security/);
    expect((await change(elder)).rows).toEqual([]);
    const own = (await record(viewer)).rows[0]?.id ?? "";
    await signIn(host);
    expect((await change(own)).rows).toEqual([]);
  });

  it("creates a gathering's album once, and only for Editors", async () => {
    const create = () =>
      db.query<{ id: string }>("SELECT create_gathering_album($1,$2) AS id", [a, gathering]);
    await signIn(host);
    await expect(create()).rejects.toThrow(/Owner or Editor/);
    await signIn(editor);
    const first = (await create()).rows[0]?.id;
    expect((await create()).rows[0]?.id).toBe(first);
    expect(
      (await db.query("SELECT album_id FROM family_gatherings WHERE id=$1", [gathering])).rows,
    ).toEqual([{ album_id: first }]);
  });

  it("moves gathering links to the person who is kept when duplicates are merged", async () => {
    await signIn(owner);
    const person = async () =>
      (
        await db.query<{ id: string }>(
          "INSERT INTO persons(family_id,full_name) VALUES ($1,'Sample twin') RETURNING id",
          [a],
        )
      ).rows[0]?.id ?? "";
    const [keep, remove] = [await person(), await person()];
    await db.query("UPDATE family_gatherings SET host_person_id=$2 WHERE id=$1", [
      gathering,
      remove,
    ]);
    await db.query(
      "INSERT INTO gathering_rsvps(family_id,gathering_id,person_id,attendee_name) VALUES ($1,$2,$3,'Twin')",
      [a, gathering, remove],
    );
    await db.query(
      "INSERT INTO gathering_contributions(family_id,gathering_id,contributor_person_id,contributor_name) VALUES ($1,$2,$3,'Twin')",
      [a, gathering, remove],
    );
    await db.query("SELECT merge_duplicate_person($1,$2,$3,'{}')", [a, keep, remove]);
    const { rows } = await db.query(
      `SELECT (SELECT host_person_id FROM family_gatherings WHERE id=$1) AS host,
        (SELECT person_id FROM gathering_rsvps WHERE gathering_id=$1 AND attendee_name='Twin') AS rsvp,
        (SELECT contributor_person_id FROM gathering_contributions WHERE gathering_id=$1 AND contributor_name='Twin') AS gift`,
      [gathering],
    );
    expect(rows).toEqual([{ host: keep, rsvp: keep, gift: keep }]);
  });

  it("keeps creator and saved timestamps unchanged on gathering edits", async () => {
    await signIn(editor);
    const before = (
      await db.query("SELECT created_at,created_by FROM family_gatherings WHERE id=$1", [gathering])
    ).rows[0];
    const after = (
      await db.query(
        "UPDATE family_gatherings SET programme='Welcome',created_at='2000-01-01',created_by=$2 WHERE id=$1 RETURNING created_at,created_by",
        [gathering, editor],
      )
    ).rows[0];
    expect(after).toEqual(before);
  });

  it("allows a current Viewer host to organise but not delete a gathering", async () => {
    await signIn(host);
    expect(
      (
        await db.query(
          "UPDATE family_gatherings SET programme='Host programme' WHERE id=$1 RETURNING id",
          [gathering],
        )
      ).rows,
    ).toHaveLength(1);
    expect(
      (await db.query("DELETE FROM family_gatherings WHERE id=$1 RETURNING id", [gathering])).rows,
    ).toEqual([]);
  });

  it("blocks cross-family hosts, people, albums and gathering references", async () => {
    await signIn(editor);
    await expect(
      db.query("UPDATE family_gatherings SET host_person_id=$2 WHERE id=$1", [gathering, personB]),
    ).rejects.toThrow(/foreign key/);
    await expect(
      db.query("UPDATE family_gatherings SET album_id=$2 WHERE id=$1", [gathering, albumB]),
    ).rejects.toThrow(/foreign key/);
    await expect(
      db.query("UPDATE family_gatherings SET host_user_id=$2 WHERE id=$1", [gathering, outsider]),
    ).rejects.toThrow(/foreign key/);
    await expect(
      db.query(
        `INSERT INTO gathering_rsvps(family_id,gathering_id,attendee_name) VALUES ($1,$2,'Sample')`,
        [a, otherGathering],
      ),
    ).rejects.toThrow(/foreign key/);
    await expect(
      db.query(
        `INSERT INTO gathering_contributions(family_id,gathering_id,contributor_name) VALUES ($1,$2,'Sample')`,
        [a, otherGathering],
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("blocks moving gathering records between families or gatherings", async () => {
    await signIn(editor);
    await expect(
      db.query("UPDATE family_gatherings SET family_id=$2 WHERE id=$1", [gathering, b]),
    ).rejects.toThrow(/another family/);
    const id = await pledge();
    await expect(
      db.query("UPDATE gathering_contributions SET family_id=$2,gathering_id=$3 WHERE id=$1", [
        id,
        b,
        otherGathering,
      ]),
    ).rejects.toThrow(/another gathering|another family/);
    const rsvp =
      (
        await db.query<{ id: string }>(
          "INSERT INTO gathering_rsvps(family_id,gathering_id,attendee_name) VALUES ($1,$2,'Sample') RETURNING id",
          [a, gathering],
        )
      ).rows[0]?.id ?? "";
    await expect(
      db.query("UPDATE gathering_rsvps SET family_id=$2 WHERE id=$1", [rsvp, b]),
    ).rejects.toThrow(/another family/);
  });

  it("rejects negative amounts and unsupported statuses", async () => {
    await signIn(viewer);
    const id = await pledge();
    await expect(
      db.query("UPDATE gathering_contributions SET amount=-1 WHERE id=$1", [id]),
    ).rejects.toThrow(/check constraint/);
    // The Viewer policy rejects an unsupported state before constraints run.
    // Use an Editor to exercise the status constraint itself.
    await signIn(editor);
    await expect(
      db.query("UPDATE gathering_contributions SET status='invented' WHERE id=$1", [id]),
    ).rejects.toThrow(/check constraint/);
  });

  it("preserves shared gatherings and confirmed contributions when a profile is deleted", async () => {
    await db.exec("RESET ROLE");
    const id =
      (
        await db.query<{ id: string }>(
          "INSERT INTO family_gatherings(family_id,title,created_by) VALUES ($1,'Deleted creator sample',$2) RETURNING id",
          [a, outsider],
        )
      ).rows[0]?.id ?? "";
    const contribution =
      (
        await db.query<{ id: string }>(
          `INSERT INTO gathering_contributions(family_id,gathering_id,contributor_user_id,contributor_name,status,confirmed_by,confirmed_at)
         VALUES ($1,$2,$3,'Deleted contributor sample','confirmed',$3,now()) RETURNING id`,
          [a, id, outsider],
        )
      ).rows[0]?.id ?? "";
    await db.query("DELETE FROM profiles WHERE id=$1", [outsider]);
    expect(
      (await db.query("SELECT created_by FROM family_gatherings WHERE id=$1", [id])).rows,
    ).toEqual([{ created_by: null }]);
    expect(
      (
        await db.query(
          "SELECT contributor_user_id,confirmed_by,status FROM gathering_contributions WHERE id=$1",
          [contribution],
        )
      ).rows,
    ).toEqual([{ contributor_user_id: null, confirmed_by: null, status: "confirmed" }]);
  });

  it("removing the host's role ends all access and clears the host assignment", async () => {
    await signIn(owner);
    await db.query("DELETE FROM family_roles WHERE family_id=$1 AND user_id=$2", [a, host]);
    expect(
      (
        await db.query<{ host_user_id: string | null }>(
          "SELECT host_user_id FROM family_gatherings WHERE id=$1",
          [gathering],
        )
      ).rows[0]?.host_user_id,
    ).toBeNull();
    await signIn(host);
    expect(
      (await db.query("SELECT * FROM family_gatherings WHERE id=$1", [gathering])).rows,
    ).toEqual([]);
    expect(
      (await db.query("SELECT * FROM gathering_contributions WHERE family_id=$1", [a])).rows,
    ).toEqual([]);
    expect((await db.query("SELECT * FROM gathering_rsvps WHERE family_id=$1", [a])).rows).toEqual(
      [],
    );
    expect(
      (
        await db.query(
          "UPDATE family_gatherings SET programme='Removed host' WHERE id=$1 RETURNING id",
          [gathering],
        )
      ).rows,
    ).toEqual([]);
  });
});
