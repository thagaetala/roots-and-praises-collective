import { createServerFn } from "@tanstack/react-start";
import { notifyOwner } from "@lovable.dev/email-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Joins the family an invitation is for, and tells the app's owner by email that someone did. */
export const acceptFamilyInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ token: z.string().max(200) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: joined, error } = await context.supabase.rpc("accept_family_invite", {
      invite_token: data.token,
    });
    const family = joined?.[0];
    if (error || !family)
      return {
        familyId: null,
        problem: error?.message.includes("different email") ? "different_email" : "not_usable",
      } as const;

    // The database accepts each invitation once, so a repeated click never gets this far.
    // Setlogo keeps families private from each other and this inbox is outside them all, so the
    // email names nobody; the link shows who joined only to that family's collaborators.
    const page = new URL("/app", "https://roots-and-praises-collective.lovable.app");
    page.search = new URLSearchParams({
      family: family.family_id,
      section: "relatives",
    }).toString();
    await notifyOwner(
      {
        subject: "A family member accepted an invitation",
        text: `Someone accepted a Setlogo family invitation and joined as ${
          family.role === "editor" ? "an Editor" : "a Viewer"
        }.\n\nSee who joined (sign-in needed):\n${page}`,
      },
      {
        apiKey: process.env["LOVABLE_API_KEY"],
        idempotencyKey: `invite-accepted-${crypto.randomUUID()}`,
      },
    );
    return { familyId: family.family_id, problem: null } as const;
  });
