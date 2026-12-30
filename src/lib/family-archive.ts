import { supabase } from "@/integrations/supabase/client";
import { downloadText } from "@/lib/download";
import type { Database } from "@/integrations/supabase/types";

type Tables = Database["public"]["Tables"];
type Table = {
  [K in keyof Tables]: Tables[K]["Row"] extends { family_id: string } ? K : never;
}[keyof Tables];
// Explicit legacy-table projections never read columns marked DEPRECATED.
export const archiveResources: { table: Table; columns: string; order: string[] }[] = [
  {
    table: "persons",
    columns:
      "id,family_id,full_name,surname,maiden_surname,gender,praise_name,is_living,minor_override,country_code,birth_year,birth_month,birth_day,birth_precision_code,birth_sort_date,death_year,death_month,death_day,death_precision_code,death_sort_date,birth_place,resting_place,biography,avatar_storage_path,created_at,updated_at",
    order: ["id"],
  },
  { table: "parent_child_links", columns: "*", order: ["id"] },
  { table: "unions", columns: "*", order: ["id"] },
  { table: "union_partners", columns: "*", order: ["union_id", "person_id"] },
  {
    table: "clan_profiles",
    columns:
      "id,family_id,clan_name,clan_branch,totem,ancestral_village,province,traditional_leadership,language_code,origin_story,created_at,updated_at",
    order: ["id"],
  },
  { table: "clan_surname_variants", columns: "*", order: ["id"] },
  { table: "person_clan_affiliations", columns: "*", order: ["id"] },
  { table: "person_cultural_affiliations", columns: "*", order: ["id"] },
  { table: "albums", columns: "*", order: ["id"] },
  {
    table: "media",
    columns:
      "id,family_id,album_id,media_type,mime_type,file_size_bytes,caption,web_storage_path,thumb_storage_path,event_year,event_month,event_day,date_precision_code,sort_date,uploaded_by,created_at,updated_at",
    order: ["id"],
  },
  { table: "media_person_tags", columns: "*", order: ["media_id", "person_id"] },
  {
    table: "oral_histories",
    columns:
      "id,family_id,title,media_id,storyteller_person_id,summary,transcript,language_code,source_type_code,recorded_location,era_year,era_month,era_day,date_precision_code,sort_date,created_by,created_at,updated_at",
    order: ["id"],
  },
  { table: "oral_history_persons", columns: "*", order: ["oral_history_id", "person_id"] },
  {
    table: "praise_poetry",
    columns:
      "id,family_id,title,poetry_type,clan_profile_id,vernacular_text,translation_text,language_code,audio_media_id,reciter_person_id,reciter_label,source_type_code,created_by,created_at,updated_at",
    order: ["id"],
  },
  {
    table: "timeline_events",
    columns:
      "id,family_id,title,description,event_type,location,event_year,event_month,event_day,date_precision_code,sort_date,source_type_code,media_id,oral_history_id,created_by,created_at,updated_at",
    order: ["id"],
  },
  { table: "timeline_event_persons", columns: "*", order: ["timeline_event_id", "person_id"] },
  { table: "family_stories", columns: "*", order: ["id"] },
  { table: "family_gatherings", columns: "*", order: ["id"] },
  { table: "gathering_rsvps", columns: "*", order: ["id"] },
  { table: "gathering_contributions", columns: "*", order: ["id"] },
  { table: "family_roles", columns: "*", order: ["id"] },
  {
    table: "family_invites",
    columns:
      "id,family_id,invited_email,role,person_id,created_by,expires_at,accepted_at,accepted_by,created_at",
    order: ["id"],
  },
  { table: "audit_logs", columns: "*", order: ["id"] },
  { table: "ai_generation_logs", columns: "*", order: ["id"] },
];

export async function readAllArchiveRows<T>(read: (offset: number) => Promise<T[]>) {
  const rows: T[] = [];
  for (;;) {
    const page = await read(rows.length);
    if (!page.length) return rows;
    rows.push(...page);
  }
}

export async function prepareFamilyArchive(familyId: string) {
  const permission = await supabase.rpc("has_family_access", {
    target_family_id: familyId,
    minimum_role: "owner",
  });
  if (permission.error || !permission.data)
    throw new Error("Only an Owner can download this family archive.");
  const family = await supabase
    .from("families")
    .select(
      "id,created_by,surname,motto,description,country_code,cover_storage_path,created_at,updated_at",
    )
    .eq("id", familyId)
    .single();
  if (family.error) throw new Error("The family archive couldn't be prepared. Please try again.");
  const records: Record<string, unknown[]> = {};
  for (const resource of archiveResources) {
    records[resource.table] = await readAllArchiveRows(async (offset) => {
      let query = supabase.from(resource.table).select(resource.columns).eq("family_id", familyId);
      for (const column of resource.order) query = query.order(column);
      const result = await query.range(offset, offset + 199);
      if (result.error)
        throw new Error(
          "The archive is incomplete and wasn't offered for download. Please try again.",
        );
      return result.data ?? [];
    });
  }
  // Recheck access before offering privately gathered data.
  const finalCheck = await supabase.rpc("has_family_access", {
    target_family_id: familyId,
    minimum_role: "owner",
  });
  if (finalCheck.error || !finalCheck.data)
    throw new Error("Your access changed. No archive was offered.");
  return JSON.stringify(
    {
      format: "Heritage Roots family archive",
      version: 1,
      exported_at: new Date().toISOString(),
      notice:
        "Private structured records. Files are referenced by storage path, not included. Relatives' phone numbers and invitation access tokens are excluded. Records may change while the archive is prepared.",
      family: family.data,
      records,
    },
    null,
    2,
  );
}

export const downloadFamilyArchive = (json: string) =>
  downloadText(json, "heritage-roots-family-archive.json", "application/json");
