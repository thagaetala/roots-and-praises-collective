# Setlogo roadmap

- [x] Let additional family spaces skip the starter person or copy the linked profile; verified ownership, first-family compatibility, creation/reload at 320px, and 636 tests.

- [x] Add private cellphone numbers for living relatives with Call and WhatsApp, kept out of AI stories, GEDCOM files and tree cards; verified save, reload, exports and passing at 320px.

- [x] Build the Are Tsebaneng screens: gatherings list, form, details, RSVPs and contributions board, plus the next-gathering card on Our home; verified as Owner, Viewer and Viewer host through save and reload at 320 and 1280px.

- [x] Add the three private Are Tsebaneng gathering, RSVP and contribution tables without changing existing records; verified live RLS, family isolation, self-service, confirmation and profile-deletion rules; all 575 tests pass.

- [x] Say how every relative is related to the signed-in person, with a tappable path, and filter the tree to related people or direct ancestors; checked on the real tree at 320, 375 and 1280px without saving.

- [x] Link each collaborator to their own person on the tree: This is me, pre-linked invitations, Owner assignment, You badge and Centre on me; verified as Owner and invited Viewer at 320, 375, 643 and 1280px.

- [x] Keep married as well as birth surnames out of first and middle names in saved records, the person form, merging and GEDCOM import; verified on Jane's record through save and reload.

- [x] Separate given, birth and married names; cleaned 144 matching suffixes, verified new/edit saves and reload, tree/merge search, timeline, imported-record editing and 320/375px forms; 473 tests pass.

- [x] Add persistent Owner-only duplicate dismissals, undo and direct-relative filtering; verified reload persistence, reversal, private access, 320/375px layouts, 447 tests, lint and production build.

- [x] Compact canvas member cards and mobile legend/zoom controls; verified all 163 cards without overlap and profile editing at 320, 375, 390 and 1280px; 438 tests, lint without errors and production build passed.

- [x] Add Owner-only duplicate review, field comparison and atomic merge; verify links, memories, portraits, cultural details, legacy links, access safeguards and 320px layouts.

- [x] Show why an import is refused, name what blocks tree replacement before saving, and keep one partnership for matched couples.
- [x] Add and verify local Excel/enhanced CSV import, cultural notes, placeholder controls and Excel-ready template.

- [x] Add and verify the accessible three-step tree import wizard, preview samples, result counts and imported profile details.
- [x] Verify a real MyHeritage export, and fix photo-folder entries, partnership types, separations, lost passing/marriage details and missed relative matches.

- [x] Add and verify MyHeritage-compatible GEDCOM/CSV parsing, matching preview and atomic normalised tree import, including repeated imports and linked-record replacement protection.
- [x] Confirm linked-tree replacement is blocked; the owner resolves links or imports into a new family.

- [x] Add public Setlogo privacy and terms pages with links from the landing footer, sign-in and My profile.
- [x] Populate legal pages with the owner-supplied 26 December 2026 documents, accurate file-access and analytics notices, and Setlogo consent wording.

- [x] Create saved profiles, family records, collaborator roles, and private data access rules.
- [x] Add a private story archive and expiring, optionally email-matched relative invitations.
- [x] Build email/Google sign-in, password recovery, profile settings, and a multi-family workspace.
- [x] Complete guided onboarding, the interactive family tree, clan identity, and praise poetry.
- [x] Complete private photo/audio/document memories, captions, tags, albums, and family timeline.
- [x] Add per-story consent-gated AI generation and secure invitation acceptance.
- [x] Verify public pages, mobile layouts, signed-out access protection, unit tests, and build checks.
- [ ] Complete the [real-account end-to-end checklist](E2E_TEST_CHECKLIST.md) for family creation, uploads, invitations, and consent-approved AI generation.
- [x] Make the family tree clickable: photos, full birth and death dates, and relatives open each person's profile.
- [ ] Fill the tree with relatives — waiting for the owner to choose between sending their own relatives, a separate sample family, or adding people themselves.
- [x] Let Owners revoke unused invitations, change collaborator roles, and remove collaborators.
- [x] Lock saved records to their family and contributor, and let only Owners change a family's name, motto, note and cover.
- [x] Add editable relationship details, safe link removal, Owner-only person deletion, and circular-ancestry safeguards; verify on desktop and phone.
- [x] Move family records onto the normalised structure (lookups, parent links, unions, clan and cultural belonging, partly known dates, change history) without losing saved records.
- [x] Load each part of a family space separately, request private file links together, and shrink large photos before upload.
- [ ] Remove the old family tables' leftovers — waiting for the owner to publish the updated app and allow incompatible database changes in Settings → Agent permissions.

- [x] Complete dated unions, optional parent-link union selection, and evidence-based full/half-sibling labels; verified with 124 tests and desktop/phone walkthroughs.
- [x] Give partnerships their own form, put each link's details, Edit and Remove beside that relative, and count partners as one generation.

- [x] Add elder-friendly approximate dates, country-aware minor choices, and a non-blocking similar-person warning; verified saving and date displays on desktop and phone sizes.
- [x] Give each partnership its own branch on the tree, highlight search results without hiding relatives, and add the Focus view for phones.
- [x] Tag several relatives on photos, recordings and timeline events, keep the storyteller apart, and show everything a person is tagged in on their profile.
- [x] Keep any number of clans with searchable surname variants, and let each person have several clans and cultural identities in their own words.
- [x] Add languages, parallel translations, sources, audio recitations and editing for praises and recordings; verified Owner, Editor and Viewer access, saved edits and playback at desktop and phone sizes.
- [x] Add one voice recorder for voice stories and praises, with pause, listen back and microphone help, and show how much smaller each large photo becomes.
- [x] Build AI family stories from saved family connections and dated events, and keep living children's birth dates, places and surnames out of what is shared.

- [x] Clean saved story formatting, label drafts, add Owner/Editor editing and Owner deletion, and verify persistence and Viewer access.
- [x] Add the approved best-effort 30-second family cooldown and verify rapid repeat calls are refused.

- [x] Make activity summaries non-personal and show the latest 30 in a collapsible Owner-only panel.
- [x] Add a complete structured JSON family archive download.
- [x] Add confirmed, retry-safe family/file deletion and ownership handover.
- [x] Add account deletion with sole-Owner protection and anonymous shared attribution.
- [x] Verify activity, export, deletion and Owner/Editor/Viewer access.

- [x] Add the Owner-only family tree export (GEDCOM, Excel-ready CSV, printable summary); verified that both files import back unchanged.

- [x] Replace the merge window's dropdown with a searchable relative picker with quick filters and namesake hints.
- [x] Email the project's owner when an invitation is accepted, from both the invitation page and the app.
