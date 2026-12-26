import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/legal-page";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy · Setlogo" },
      { name: "description", content: "Setlogo privacy information from THAGA E TALA CONSULTING." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Privacy Policy · Setlogo" },
      { property: "og:description", content: "Setlogo privacy information." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return <LegalPage title="Privacy Policy" />;
}
