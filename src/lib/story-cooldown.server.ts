import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Best effort only: simultaneous requests and unsuccessful generations are not reserved. */
export async function checkStoryCooldown(
  client: SupabaseClient<Database>,
  familyId: string,
  now = Date.now(),
) {
  const { data, error } = await client
    .from("family_stories")
    .select("id")
    .eq("family_id", familyId)
    .in("story_origin_code", ["ai_draft", "ai_edited"])
    .gt("created_at", new Date(now - 30_000).toISOString())
    .limit(1);
  if (error)
    throw new Error(
      "We couldn't check recent stories. Please try again later; no new story was requested.",
    );
  if (data?.length)
    throw new Error(
      "Your family has just created a story. Please wait 30 seconds before creating another.",
    );
}
