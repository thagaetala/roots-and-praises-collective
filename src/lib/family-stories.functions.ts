import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { streamResponse, GatewayError } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildStoryRequest, withoutHeadingMarks } from "@/lib/story-details.server";

const STORY_MODEL = "openai/gpt-6-astra";

export const generateFamilyStory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        familyId: z.string().uuid(),
        title: z.string().trim().max(200),
        shareConfirmed: z.literal(true),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: canEdit, error: roleError } = await context.supabase.rpc("has_family_access", {
      target_family_id: data.familyId,
      minimum_role: "editor",
    });
    if (roleError || !canEdit) throw new Error("An Owner or Editor can create a family story.");

    const { checkStoryCooldown } = await import("@/lib/story-cooldown.server");
    await checkStoryCooldown(context.supabase, data.familyId);

    const { data: family, error: familyError } = await context.supabase
      .from("families")
      .select("surname, motto, description, jurisdictions(minor_age_threshold)")
      .eq("id", data.familyId)
      .maybeSingle();
    if (familyError || !family)
      throw new Error("This family space is not available to your account.");

    const [people, parentLinks, unions, events, clans, praises] = await Promise.all([
      // Everyone is read, not only those the story can hold, so that no child is missed.
      context.supabase
        .from("persons")
        .select(
          `id, full_name, surname, married_surname, praise_name, is_living, minor_override, birth_year, birth_month,
          birth_day, birth_precision_code, death_year, death_month, death_day, death_precision_code,
          birth_place, jurisdictions(minor_age_threshold),
          person_clan_affiliations(clan_profiles(clan_name)), person_cultural_affiliations(affiliation_label)`,
        )
        .eq("family_id", data.familyId)
        .order("birth_sort_date", { ascending: true })
        .order("id"),
      context.supabase
        .from("parent_child_links")
        .select("parent_person_id, child_person_id, parentage_type_code, certainty_code")
        .eq("family_id", data.familyId)
        .order("id"),
      context.supabase
        .from("unions")
        .select(
          "union_type_code, status_code, certainty_code, start_year, end_year, union_partners(person_id)",
        )
        .eq("family_id", data.familyId)
        .order("id"),
      context.supabase
        .from("timeline_events")
        .select(
          `title, event_type, location, event_year, event_month, event_day, date_precision_code,
          source_type_code, timeline_event_persons(person_id)`,
        )
        .eq("family_id", data.familyId)
        .order("sort_date", { ascending: true })
        .order("id"),
      context.supabase
        .from("clan_profiles")
        .select("clan_name, origin_story, languages(label)")
        .eq("family_id", data.familyId)
        .limit(8),
      context.supabase
        .from("praise_poetry")
        .select("title, poetry_type, vernacular_text, source_type_code")
        .eq("family_id", data.familyId)
        .order("created_at", { ascending: true })
        .limit(30),
    ]);
    if (
      people.error ||
      parentLinks.error ||
      unions.error ||
      events.error ||
      clans.error ||
      praises.error
    ) {
      throw new Error("We couldn't gather the family details for a story. Please try again.");
    }

    const request = buildStoryRequest({
      family,
      ageOfMajority: family.jurisdictions.minor_age_threshold,
      people: people.data,
      parentLinks: parentLinks.data,
      unions: unions.data,
      events: events.data,
      clans: clans.data,
      praises: praises.data,
    });

    // Saves the finished story, then notes who asked for it and which model wrote it.
    const keep = async (written: string, complete: boolean) => {
      const text = withoutHeadingMarks(written);
      const { data: saved, error: saveError } = complete
        ? await context.supabase
            .from("family_stories")
            .insert({
              family_id: data.familyId,
              created_by: context.userId,
              title: data.title || "Our family story",
              story_content: text,
              story_origin_code: "ai_draft",
            })
            .select("id")
            .single()
        : { data: null, error: null };
      if (saveError) console.error("[Heritage Roots] Story could not be saved", saveError.code);
      // Nobody may write this log themselves, so it is written with the platform's own access.
      // A failure here must not cost the family their story.
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error: logError } = await supabaseAdmin.from("ai_generation_logs").insert({
          family_id: data.familyId,
          story_id: saved?.id ?? null,
          triggered_by: context.userId,
          model_name: STORY_MODEL,
        });
        if (logError) throw logError;
      } catch (error) {
        console.error("[Heritage Roots] Story log failed", error);
      }
      return { story: text, complete, saved: Boolean(saved) };
    };

    let story = "";
    let completed = false;
    try {
      const stream = await streamResponse({
        model: STORY_MODEL,
        instructions: request.instructions,
        input: [{ role: "user", content: request.input }],
      });
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") story += event.delta;
        if (event.type === "response.completed") completed = true;
      }
      if (completed && !story.trim()) throw new Error("The story service returned no text.");
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error("[Heritage Roots] Family story generation failed", {
          code: error.code,
          httpStatus: error.httpStatus,
          ids: error.ids,
          outcome: error.outcome,
        });
        // Text the service itself withdrew is not a draft to keep.
        if (error.remote?.code === "content_filter")
          throw new Error(
            "The story service stopped this story. Your family records have not been changed.",
          );
        if (story.trim()) return keep(story.trim(), false);
        throw new Error(
          "Family story generation is temporarily unavailable. Your family records have not been changed; please try again later.",
        );
      }
      if (story.trim()) return keep(story.trim(), false);
      throw new Error(
        "We couldn't finish this story. Your family records have not been changed; please try again.",
      );
    }
    return keep(story.trim(), completed);
  });
