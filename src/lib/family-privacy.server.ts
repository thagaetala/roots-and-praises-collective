import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Always list from offset zero after removal; deleting changes subsequent offsets. */
export async function removePrivateFolder(client: SupabaseClient<Database>, prefix: string) {
  const bucket = client.storage.from("heritage-media");
  const folders = [prefix];
  while (folders.length) {
    const folder = folders.pop();
    if (!folder) continue;
    for (;;) {
      const { data, error } = await bucket.list(folder, {
        limit: 100,
        sortBy: { column: "name", order: "asc" },
      });
      if (error || !data)
        throw new Error(
          "We couldn't list all private files. No records were deleted; please retry.",
        );
      if (!data.length) break;
      const files = data.filter((item) => item.id).map((item) => `${folder}/${item.name}`);
      const children = data.filter((item) => !item.id).map((item) => `${folder}/${item.name}`);
      // Recursion is bounded by actual folders; an empty folder no longer appears in Storage.
      for (const child of children) await removePrivateFolder(client, child);
      if (files.length) {
        const removed = await bucket.remove(files);
        if (removed.error)
          throw new Error(
            "Some private files couldn't be removed. Please retry deletion; the family records are still kept.",
          );
      }
    }
  }
}
