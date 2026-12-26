import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/legal-page";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service · Setlogo" },
      { name: "description", content: "Setlogo terms information from THAGA E TALA CONSULTING." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Terms of Service · Setlogo" },
      { property: "og:description", content: "Setlogo terms information." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return <LegalPage title="Terms of Service" />;
}
