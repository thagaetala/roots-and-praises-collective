import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const deleteFamilySpace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ familyId: z.string().uuid(), name: z.string().min(1) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: allowed, error } = await context.supabase.rpc("has_family_access", {
      target_family_id: data.familyId,
      minimum_role: "owner",
    });
    if (error || !allowed) throw new Error("Only an Owner can delete this family space.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const args = { p_family_id: data.familyId, p_user_id: context.userId, p_name: data.name };
    const begin = await supabaseAdmin.rpc("begin_family_deletion", args);
    if (begin.error) throw new Error(begin.error.message);
    const { removePrivateFolder } = await import("@/lib/family-privacy.server");
    await removePrivateFolder(supabaseAdmin, data.familyId);
    const finish = await supabaseAdmin.rpc("finish_family_deletion", args);
    if (finish.error) throw new Error(finish.error.message);
    return { deleted: true };
  });

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ confirmation: z.literal("DELETE") }).parse(input))
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const args = { p_user_id: context.userId };
    const check = await supabaseAdmin.rpc("prepare_account_deletion", args);
    if (check.error) throw new Error(check.error.message);
    const { removePrivateFolder } = await import("@/lib/family-privacy.server");
    await removePrivateFolder(supabaseAdmin, `profiles/${context.userId}`);
    const deletion = await supabaseAdmin.rpc("delete_user_account", args);
    if (deletion.error) throw new Error(deletion.error.message);
    return { deleted: true };
  });
