import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, LegalSection } from "@/components/legal-page";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy · Setlogo" },
      { name: "description", content: "Setlogo privacy information from THAGA E TALA CONSULTING." },
      { property: "og:title", content: "Privacy Policy · Setlogo" },
      { property: "og:description", content: "Setlogo privacy information." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        POPIA Section 18 Notice · Protection of Personal Information Act, 2013 (Act No. 4 of 2013).
      </p>
      <LegalSection title="1. Who We Are (Responsible Party)">
        <p>
          Setlogo (Origin / Ancestry / Lineage), currently accessible at{" "}
          <a href="https://roots-and-praises-collective.lovable.app">
            https://roots-and-praises-collective.lovable.app
          </a>
          , is operated by THAGA E TALA CONSULTING (Enterprise Number: 2026/010743/07), located at
          615 Verbena Street, Marble Hall, 0450, Republic of South Africa (“we”, “us”, “our”).
        </p>
        <p>
          For any privacy questions, access or deletion requests, or to exercise your rights under
          POPIA, please contact our Information Officer:
        </p>
        <p>
          Information Officer: JOHN Mapodi THOBEJANE
          <br />
          Email: <a href="mailto:john.thobejane@gmail.com">john.thobejane@gmail.com</a>
          <br />
          Telephone: <a href="tel:+27713704395">+27 71 370 4395</a>
        </p>
      </LegalSection>
      <LegalSection title="2. Personal Information We Collect and Preserve">
        <p>
          We collect only the information required to provide and protect your private family
          heritage spaces:
        </p>
        <ul>
          <li>
            <strong>Account &amp; Sign-In Information:</strong> Your name, email address,
            authentication credentials or Google sign-in identifier, and optional profile photo.
            Sign-in is handled by Lovable Cloud authentication; credentials are not stored in your
            family records.
          </li>
          <li>
            <strong>Family Space &amp; Collaborator Records:</strong> Family surname/name, motto,
            description, cover image, collaborator roles (Owner, Editor, Viewer), and invitation
            records.
          </li>
          <li>
            <strong>Genealogy &amp; Life Records:</strong> Names, surnames, maiden/praise names,
            gender, exact or approximate birth and passing dates, home villages, towns/cities,
            provinces, biographies, family relationships, partnerships and timeline events.
          </li>
          <li>
            <strong>Cultural Heritage Records:</strong> Clan names, branches, totems, surname
            variations, traditional leadership affiliations (where provided), cultural affiliations,
            Dithoko, Izithakazelo, praise poetry, language tags, translations, and oral tradition
            notes.
          </li>
          <li>
            <strong>Photographs, Audio &amp; Documents:</strong> Uploaded or recorded family
            photographs, oral history audio recordings, documents, captions, and person tags stored
            in private storage.
          </li>
          <li>
            <strong>AI Story Drafts &amp; Activity Logs:</strong> Editable family story drafts
            generated with your explicit consent and family activity audit summaries showing which
            collaborator added or updated records. Activity summaries do not include personal names;
            Owners can view the activity history.
          </li>
        </ul>
        <p>
          While POPIA protects the personal information of living natural persons, Setlogo applies
          the same private access controls to deceased ancestors out of respect for family dignity
          and cultural heritage.
        </p>
      </LegalSection>
      <LegalSection title="3. Why We Process Your Information & Lawful Grounds">
        <p>Under POPIA Section 11, we process personal information on the following grounds:</p>
        <ul>
          <li>
            <strong>Performance of Our Service:</strong> To create and maintain your private family
            tree, media archive, timelines, and collaborator invitations.
          </li>
          <li>
            <strong>Explicit Consent:</strong> For optional AI-assisted family story generation
            (requested explicitly before every generation), optional voice recordings, and when you
            enter information about living relatives or children.
          </li>
          <li>
            <strong>Legitimate Family &amp; Security Interests:</strong> To enforce collaborator
            roles (Owner, Editor, Viewer), maintain family activity logs, prevent corrupted or
            circular tree records, and protect accounts against unauthorised access.
          </li>
        </ul>
      </LegalSection>
      <LegalSection title="4. Living Relatives and Children’s Information (POPIA Sections 34–35)">
        <p>
          <strong>Respecting Living Relatives:</strong> When adding personal details, photographs,
          or recordings of living adults, you confirm that you have their permission (or lawful
          family authority) to preserve that information inside your private family space.
        </p>
        <p>
          <strong>Special Protection for Children (Under 18):</strong> Under POPIA, personal
          information about children requires heightened protection and the consent of a parent or
          legal guardian (“competent person”):
        </p>
        <ul>
          <li>
            Only a parent, legal guardian, or family member acting with the parent/guardian’s
            consent may add records or photographs of a child under 18.
          </li>
          <li>Living minors’ records are visible only to authenticated family collaborators.</li>
          <li>
            <strong>AI Exclusion:</strong> Setlogo withholds living minors’ birth dates and recorded
            birth/residential/village locations from the selected details used for AI family story
            drafts. For someone who is or may be a child, only a first name, an age group, family
            links and selected events without exact dates or places are shared. Please also check
            free-text family descriptions, clan notes, praises and event titles before sharing:
            automatic filtering cannot guarantee removal of every location written in free text.
          </li>
        </ul>
      </LegalSection>
      <LegalSection title="5. How Your Information Is Shared">
        <p>
          We do not sell, rent, or publish your private family records to the public, data brokers,
          or advertisers. Your records are shared only in these circumstances:
        </p>
        <ul>
          <li>
            <strong>Invited Family Collaborators:</strong> Only authenticated users with an Owner,
            Editor, or Viewer role can access your family space. Database Row-Level Security checks
            family membership.
          </li>
          <li>
            <strong>Optional AI-Assisted Storytelling:</strong> Only when an Owner or Editor ticks
            the explicit per-story consent box are selected text details (family surname, motto,
            description, relationship structure, dated milestones, clan/praise records, and adult
            relatives’ names, dates, and places) sent through Lovable AI Gateway to draft an
            editable story. Adult ancestors’ details may also be included. Biographies, photographs,
            audio recordings, documents, and living minors’ birth dates and recorded locations are
            not included. The free-text caution in section 4 also applies.
          </li>
          <li>
            <strong>Essential Infrastructure Providers (Operators):</strong> Lovable Cloud provides
            database, authentication and private media storage; Lovable provides hosting and the AI
            Gateway. These services receive the information needed to provide those functions.
            Google receives sign-in information when you choose Google sign-in. See{" "}
            <a href="https://lovable.dev/privacy">Lovable’s privacy policy</a> and{" "}
            <a href="https://lovable.dev/subprocessors">subprocessor information</a> for its
            handling of data and infrastructure providers.
          </li>
        </ul>
      </LegalSection>
      <LegalSection title="6. Cross-Border Data Transfers (POPIA Section 72)">
        <p>
          Our cloud hosting, database, and AI processing providers may process information outside
          the Republic of South Africa. Cross-border transfers must meet POPIA Section 72’s
          requirements, including applicable contractual or statutory safeguards. Provider locations
          and safeguards are described in their published privacy, security and subprocessor
          documentation; this notice does not certify a particular transfer arrangement.
        </p>
      </LegalSection>
      <LegalSection title="7. Security Safeguards">
        <p>
          We implement technical and organisational safeguards to protect your family information,
          including:
        </p>
        <ul>
          <li>
            <strong>Database Row-Level Security:</strong> Family-scoped records are isolated by
            family membership and Owner, Editor, and Viewer permissions at the database layer.
          </li>
          <li>
            <strong>Private Media Storage:</strong> Files in the private heritage-media store are
            fetched using the signed-in collaborator’s own access, not public file URLs or shareable
            signed links. Removing a role blocks new authenticated requests; a file already opened
            or downloaded cannot be taken back.
          </li>
          <li>
            <strong>Expiring, Single-Use Invitations:</strong> Invitations expire, may require a
            matching email, and can be revoked by Owners. The sender must still be an Owner when an
            invitation is accepted.
          </li>
          <li>
            <strong>Server-Side Authentication:</strong> Protected actions, including AI story
            generation, check the signed-in user and their family role.
          </li>
        </ul>
      </LegalSection>
      <LegalSection title="8. Retention and Deletion">
        <p>We retain your family records for as long as your family space remains active.</p>
        <p>
          Owners can export their family archive (JSON) and family tree (GEDCOM, spreadsheet or
          printed summary), remove collaborators, revoke invitations, or permanently delete a family
          space and its stored media directly inside the app.
        </p>
        <p>
          Account holders may delete their personal account via My profile (once any sole-Owner
          family spaces are transferred or deleted) or by contacting{" "}
          <a href="mailto:john.thobejane@gmail.com">john.thobejane@gmail.com</a>. Shared family
          contributions remain credited to an anonymous “Deleted account”. Family deletion removes
          files and records from active storage; any backup retention depends on the infrastructure
          provider’s backup rotation, and no specific backup-deletion deadline is promised here.
        </p>
      </LegalSection>
      <LegalSection title="9. Your Rights Under POPIA">
        <p>You have the right to:</p>
        <ul>
          <li>
            Request confirmation of whether we hold your personal information and request access to
            it.
          </li>
          <li>
            Ask us (or your family’s Owner/Editor) to correct or update inaccurate personal
            information.
          </li>
          <li>
            Withdraw consent for future AI story generation or object to the processing of your
            personal information. Withdrawing consent does not undo information already sent for a
            previous generation.
          </li>
          <li>Request deletion of your personal information or account.</li>
          <li>
            Lodge a complaint with the Information Regulator (South Africa) if you believe your
            personal information has been misused.
          </li>
        </ul>
        <p>
          Website: <a href="https://inforegulator.org.za/">https://inforegulator.org.za/</a>
          <br />
          POPIA Complaints Email:{" "}
          <a href="mailto:POPIAComplaints@inforegulator.org.za">
            POPIAComplaints@inforegulator.org.za
          </a>
          <br />
          General Enquiries:{" "}
          <a href="mailto:enquiries@inforegulator.org.za">enquiries@inforegulator.org.za</a>
          <br />
          Tel: <a href="tel:+27100235200">010 023 5200</a> / Toll Free:{" "}
          <a href="tel:0800017160">0800 017 160</a>
          <br />
          Address: Woodmead North Office Park, 54 Maxwell Drive, Woodmead, Johannesburg, 2191
        </p>
      </LegalSection>
      <LegalSection title="10. Website Analytics, Sign-In and Hosting Cookies">
        <p>
          On our published site, Lovable’s visitor analytics records pages visited, where visitors
          came from, their country, browser, operating system and device type, how long they stay,
          how fast pages load, errors, and clicks on buttons and links. It uses no cookies, stores
          nothing on your device, does not keep IP addresses and does not identify visitors.
        </p>
        <p>
          We record clicks and other actions for every visitor, unless your browser sends a Global
          Privacy Control signal. We count basic visit statistics for every visitor: pages visited,
          time on page, page speed and errors. This uses no cookies and doesn’t identify you.
        </p>
        <p>
          Detailed data is kept for 90 days and daily summaries for a year. Lovable collects this
          data for us. <a href="https://lovable.dev/privacy">Lovable’s privacy policy</a> explains
          how it handles it.
        </p>
        <p>
          Our hosting provider sets one strictly necessary cookie. It makes sure every page you load
          comes from the same version of the site. It holds no information about you and expires
          within 7 days.
        </p>
        <p>
          When you sign in to Setlogo, authentication session information is saved in your browser
          so you can stay signed in, and is used by Lovable Cloud authentication. The app
          temporarily saves your intended destination in your browser during Google sign-in. These
          sign-in functions are separate from cookie-free visitor analytics.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
