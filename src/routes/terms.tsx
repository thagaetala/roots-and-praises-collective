import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { LegalPage, LegalSection } from "@/components/legal-page";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service · Setlogo" },
      { name: "description", content: "Setlogo terms information from THAGA E TALA CONSULTING." },
      { property: "og:title", content: "Terms of Service · Setlogo" },
      { property: "og:description", content: "Setlogo terms information." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <p>
        Operator: THAGA E TALA CONSULTING (Enterprise No: 2026/010743/07), 615 Verbena Street,
        Marble Hall, 0450.
      </p>
      <LegalSection title="1. Welcome to Setlogo">
        <p>
          By creating an account or accepting a family invitation on Setlogo (Origin / Ancestry /
          Lineage), you agree to these Terms of Service and our{" "}
          <Link to="/privacy">Privacy Policy</Link>.
        </p>
      </LegalSection>
      <LegalSection title="2. Your Account and Family Roles">
        <ul>
          <li>
            You must provide accurate sign-in details and keep your password or sign-in credentials
            secure.
          </li>
          <li>
            Each family space is managed by its Owner(s), who choose whom to invite and assign
            roles: Editor (can add and edit records) or Viewer (can read only).
          </li>
          <li>
            Owners are responsible for managing family invitations carefully and revoking access if
            an invitation link is shared unintentionally.
          </li>
        </ul>
      </LegalSection>
      <LegalSection title="3. Family Records, Oral Histories, and Consent">
        <p>
          <strong>Your Ownership:</strong> Families retain full ownership of the photographs,
          recordings, praise poetry, and written histories they upload. You grant THAGA E TALA
          CONSULTING a limited licence solely to host, store, back up, and display that content to
          your invited family collaborators.
        </p>
        <p>
          <strong>Respecting Others’ Privacy:</strong> You agree not to upload private photographs,
          recordings, or personal details of living adults without their consent, or of children
          under 18 without a parent or legal guardian’s consent.
        </p>
        <p>
          <strong>Cultural Respect:</strong> Dithoko, Izithakazelo, clan histories, and oral
          traditions belong to the families and communities that carry them. You agree not to upload
          unlawful, abusive, or defamatory content, or deliberately falsify another person’s
          lineage.
        </p>
      </LegalSection>
      <LegalSection title="4. AI-Assisted Family Stories">
        <p>
          AI-generated stories are created strictly as editable drafts using details your family
          explicitly chooses to share for each generation.
        </p>
        <p>
          AI systems can make phrasing mistakes or miss family nuances. Always review, verify, and
          edit AI-assisted drafts together as a family—do not treat an unreviewed AI draft as
          verified genealogical fact.
        </p>
      </LegalSection>
      <LegalSection title="5. Service Availability & Deletion">
        <p>
          While we take strong precautions to protect your family archive, we encourage keeping
          local copies of irreplaceable original photographs and audio recordings.
        </p>
        <p>
          Owners may export or delete their family space, and account holders may delete their
          personal account once any sole-Owner family spaces are transferred or deleted. Shared
          contributions remain anonymously attributed, as described in our{" "}
          <Link to="/privacy">Privacy Policy</Link>. We may suspend accounts used for spam, security
          abuse, or unlawful activity.
        </p>
      </LegalSection>
      <LegalSection title="6. Governing Law & Contact">
        <p>These Terms are governed by the laws of the Republic of South Africa.</p>
        <p>
          For support or legal notices, contact THAGA E TALA CONSULTING at{" "}
          <a href="mailto:john.thobejane@gmail.com">john.thobejane@gmail.com</a> or{" "}
          <a href="tel:+27713704395">+27 71 370 4395</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
