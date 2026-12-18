import { z } from "zod";
import { createFileRoute } from "@tanstack/react-router";
import { HeritageApp } from "@/components/heritage-app";

export const Route = createFileRoute("/_authenticated/app")({
  validateSearch: z.object({
    family: z.string().uuid().optional(),
    section: z.string().optional(),
    invite: z.string().uuid().optional(),
  }),
  head: () => ({
    meta: [
      { title: "Your family space · Heritage Roots" },
      { name: "description", content: "Keep your family's heritage together in a private family space." },
      { property: "og:title", content: "Your family space · Heritage Roots" },
      { property: "og:description", content: "Your family's stories, gathered together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AppRoute,
});

function AppRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { signedInUserId } = Route.useRouteContext();

  return (
    <HeritageApp
      userId={signedInUserId}
      familyId={search.family}
      section={search.section}
      inviteToken={search.invite}
      onSectionChange={(section) => void navigate({ to: ".", search: (previous) => ({ ...previous, section }) })}
      onFamilyChange={(family) => void navigate({ to: ".", search: (previous) => ({ ...previous, family }) })}
      onInviteHandled={() => void navigate({ to: ".", search: (previous) => { const { invite: _invite, ...rest } = previous; return rest; } })}
    />
  );
}