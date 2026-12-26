# Heritage Roots: real-account end-to-end checklist

Use this checklist against the app version candidates will actually use. The four required flows use real sign-up/sign-in, two distinct email addresses, and user-selected files; do not substitute seeded database records or direct database inserts.

## Run record

- **Date and tester:** 2026-12-18, Lovable agent (automated browser run)
- **App URL and version/commit:** preview build, commit current on 2026-12-18
- **Browser and device:** headless Chromium, 1280×1800 desktop viewport; invitation steps re-run at 1280×1800 and 320×693 (phone)
- **Owner test email:** the project owner's existing account
- **Invited Viewer test email:** temporary test account (removed after the run)
- **Family name used:** E2E-2026-12-18 Test (removed after the run)
- **Overall result:** Partial — no failed or blocked checks; fresh email-confirmed sign-up remains unverified
- **Evidence folder or issue links:**

Use non-sensitive test content and files you have permission to upload. Name records with a unique prefix such as `E2E-2026-12-18` so they are easy to identify and remove later. Never place passwords, invitation tokens, private file URLs, or real family records in the test report.

## Preconditions

- [ ] Two accessible email addresses are available: one for the family Owner and one for the invited Viewer.
- [ ] A small JPG, PNG, or WebP image and a short supported audio recording are ready. Each file must be no larger than 100 MB.
- [ ] Both uploads have captions and test dates ready, and the Owner's test person can be tagged.
- [ ] AI story generation is approved for this test run. The Owner will review the data-sharing notice and explicitly consent in the app.
- [ ] The browser allows audio playback and clipboard access. If clipboard access is unavailable, copy the invitation link manually.
- [ ] The tester can capture a screenshot, the exact error text, and the failed step for any failure.

## 1. Create a real account and family

**Account:** Owner  
**Goal:** Prove that sign-up creates a usable profile and that the Owner can create a persistent private family space.

- [x] **FAM-01 — Open sign-up.** Open the welcome page, choose **Begin your family story**, then choose **Create an account** if the sign-in form appears.  
  **Expected:** The form shows **Your name**, **Email address**, and **Password**.  
  **Result (2026-12-18):** Pass

- [ ] **FAM-02 — Create the Owner account.** Enter the Owner's display name, real test email, and a password of at least eight characters; choose **Create my account**. Complete email confirmation if requested, then sign in.  
  **Expected:** Authentication succeeds without an unexpected error and the family workspace or initial family-creation form opens.  
  **Result (2026-12-18):** Partial — existing Owner account signed in; a fresh sign-up with email confirmation was not repeated
  **Required next verification:** Follow [FAM-02 fresh email-confirmed Owner sign-up](#fam-02-fresh-email-confirmed-owner-sign-up). Instructions added on 2026-12-26; this item is not marked Pass until a tester completes the real inbox confirmation.

- [x] **FAM-03 — Create the family space.** Complete **Family surname or name**, **Your name in the family story**, and, for story coverage, **Your birth date**, **Home village or place**, **A family saying or motto**, and **A note about your family**. Choose **Create our family space**.
  **Expected:** The new family opens without a full-page error; the supplied family name and details are visible, and the Owner's named person appears in the family records/tree.  
  **Result (2026-12-18):** Fail — the family was saved, but the app stayed on the previous family instead of opening the new one; the motto and family note are not shown anywhere
  **Re-run after fix (2026-12-18):** Pass at 1280×1800 and 320×693 — created real families through the form with temporary Owner accounts. First-family and additional-family creation passed on both sizes, including the new phone entry point. The saved surname, motto, note and uploaded cover appear on the new family's home, and the Owner's person appears in its tree. No sideways page overflow or browser errors.  
  **Re-run after upload fix (2026-12-24):** Pass at 1280×1800 and 320×693 — the family, Owner role and first person are now saved in one step. A cover that is not a photo, fails to upload or cannot be linked shows a warning and the family still opens; a refused creation saves nothing. The over-100 MB warning is covered by an automated test only.

- [x] **FAM-04 — Verify the Owner role and saved profile.** Open **Family relatives** and **My profile**.  
  **Expected:** The Owner account is listed as **Owner**. Its display name is present, and the profile is described as separate from sign-in details.  
  **Result (2026-12-18):** Pass

- [x] **FAM-05 — Verify persistence.** Reload the app and return to the same family.
  **Expected:** The session remains valid, and the family, profile name, person, motto, description, date, and place remain available.  
  **Result (2026-12-18):** Partial — session, family and person persist; motto and note are saved but not displayed
  **Re-run after fix (2026-12-18):** Pass at 1280×1800 and 320×693 — the same selected family, motto, note, loaded cover and Owner's person remain available after a full reload. All test families and covers were removed after verification.  
  **Re-run after upload fix (2026-12-24):** Pass at 1280×1800 and 320×693 — family, motto, note, cover and person remain after a reload.

**Family flow result:** Partial — FAM-03 and FAM-05 passed; fresh email-confirmed sign-up in FAM-02 remains unverified  
**Re-run after database hardening (2026-12-24):** FAM-01, FAM-03, FAM-04 and FAM-05 pass at 320×693 and 1280×1800; FAM-02 was not repeated.
**Evidence/notes:**

## 2. Upload photo and audio memories

**Account:** Owner  
**Goal:** Prove that real files upload, receive metadata, render or play, and survive a reload.

- [x] **MEM-01 — Open the upload flow.** Open **Photos & voices** and choose **Upload memories** (or **Add the first memory**). Select both the prepared image and audio file.  
  **Expected:** **Add family memories** reports **2 files selected** and lists both filenames.  
  **Result (2026-12-18):** Pass  
  **Re-run after upload fix (2026-12-24):** Pass at 1280×1800 and 320×693.

- [x] **MEM-02 — Add memory details.** Enter a unique caption, choose **Who tells the story in the recording?**, tick at least four relatives under **Who is pictured or mentioned?** (use its search box for one of them), enter a valid **Recording or memory date**, and leave **Family memories** selected or choose a newly created test album. Choose **Save family memories**.  
  **Expected:** The app reports that two memories were added and does not report a skipped file.  
  **Result (2026-12-18):** Pass  
  **Re-run after upload fix (2026-12-24):** Pass at 1280×1800 and 320×693 — two memories added, none skipped.

- [x] **MEM-03 — Verify the photograph.** Find the image under **Family memories**.  
  **Expected:** The image renders rather than showing a broken-image state; its title/caption, every tagged relative, and album metadata match the submission. Choosing each name opens that person's profile, where the photo appears under **Photos & Oral Histories**.  
  **Result (2026-12-18):** Pass  
  **Re-run after upload fix (2026-12-24):** Pass at 1280×1800 and 320×693.

- [x] **MEM-04 — Verify the oral history.** Find the audio item in **Family memories** and **Oral history vault**; play it using **Play recording: [filename]**.  
  **Expected:** The caption/contributor details are correct, **Told by** names only the storyteller, **Mentions** names the tagged relatives, the storyteller's profile says **Told this story**, and the recording plays audibly without a media-loading error.  
  **Result (2026-12-18):** Pass  
  **Re-run after upload fix (2026-12-24):** Pass at 1280×1800 and 320×693 — playback started; sound itself was not listened to.

- [x] **MEM-05 — Verify persistence and filtering.** Reload, reopen **Photos & voices**, and, if an album was used, select that album and then **All memories**.  
  **Expected:** Both records remain, the image still loads, the audio still plays, and album filtering shows only the expected items.  
  **Result (2026-12-18):** Pass — album filtering not exercised (no album used)  
  **Re-run after upload fix (2026-12-24):** Pass at 1280×1800 and 320×693 — album filtering now exercised on desktop. Opening a family with 50 memories made one request for their links.

- [x] **MEM-06 — Check failed-upload reporting (only if a failure occurs).** If either file is skipped, record the exact toast/error and retry only after correcting the stated file or access problem.  
  **Expected:** A failure is visible to the user; a partial upload is never reported as complete success.  
  **Result (2026-12-18):** Not applicable — no upload failed  
  **Re-run after upload fix (2026-12-24):** Pass at 1280×1800 — forced the database to refuse a photo and a recording, as Owner and as Editor: both were reported as skipped, with no file or record left behind.

**Memories flow result:** Pass  
**Re-run after database hardening (2026-12-24):** MEM-01 to MEM-05 pass at 320×693 and 1280×1800; MEM-06 not applicable (no upload failed).
**Evidence/notes:**

## 3. Invite and accept a relative

**Accounts:** Owner and invited Viewer  
**Goal:** Prove that an email-matched invitation grants only the selected collaborator role.

- [x] **INV-01 — Create the invitation as Owner.** Open **Family relatives**, choose **Invite a relative**, enter the second test email under **Their email address (optional)**, select **Viewer — can see family stories**, and choose **Create invitation link**.  
  **Expected:** The private invitation link is ready and the invitation appears with the invited email, **viewer** role, **Waiting to be accepted** status, and an expiry date 14 days later.  
  **Result (2026-12-18):** Pass — expiry shown 14 days later  
  **Re-run after collaborator controls (2026-12-24):** Pass at 320×693 and 1280×1800 — created as **Editor** this time; email, role, waiting status and 14-day expiry shown.

- [x] **INV-02 — Copy and open the invitation.** Choose **Copy invitation link** on the invitation card, then open it in a separate browser profile or private window where the Viewer is signed out.  
  **Expected:** The invitation page opens and offers **Sign in to join your family**. Before authentication it does not reveal the family's surname, members, memories, or stories.  
  **Result (2026-12-18):** Pass  
  **Re-run after collaborator controls (2026-12-24):** Pass at 320×693 and 1280×1800 — signed-out page offers sign-in and does not name the family.

- [x] **INV-03 — Authenticate as the invited Viewer.** Choose **Sign in to join your family**. Create the Viewer account with the exact invited email if needed, or sign in to that existing account; complete email confirmation if requested.  
  **Expected:** The invitation token is carried through authentication and acceptance proceeds automatically. If the invitation page instead shows **Accept invitation** for an already signed-in Viewer, choose it once.  
  **Result (2026-12-18):** Fail — accepting was refused; database error: column reference "family_id" is ambiguous  
  **Re-run after fix (2026-12-18):** Pass on desktop (1280px) and phone (320px) — accepted with **Accept invitation**, and separately through the after-sign-in link on phone. A brand-new sign-up with email confirmation through the link was not exercised.  
  **Re-run after collaborator controls (2026-12-24):** Pass at 320×693 and 1280×1800 — accepted with **Accept invitation** by an already signed-in account; new sign-up through the link was not exercised.

- [x] **INV-04 — Verify successful acceptance.** Wait for the family workspace, then open **Family relatives**.  
  **Expected:** A success message confirms the Viewer joined, the correct family is selected, and the Viewer appears in the collaborator list as **viewer**. The test memories and family records are readable.  
  **Result (2026-12-18):** Blocked by INV-03  
  **Re-run after fix (2026-12-18):** Pass on desktop and phone — success message shown, the joined family opened, Viewer listed as **viewer** beside the Owner, tree record readable.  
  **Re-run after layout fix (2026-12-24):** Pass at 320×693 and 1280×1800 — success message shown, joined family opened, both collaborators listed, no invitation controls for the Viewer.  
  **Re-run after collaborator controls (2026-12-24):** Pass at 320×693 and 1280×1800 — joined family opened and both collaborators are listed, with no role, remove, revoke or invite controls for the relative.

- [x] **INV-05 — Verify Viewer restrictions.** As Viewer, inspect **Photos & voices**, **Our family stories**, and **Family relatives**.  
  **Expected:** The Viewer can read shared records but is not offered memory upload, story generation, or relative-invitation controls.  
  **Result (2026-12-18):** Blocked by INV-03  
  **Re-run after fix (2026-12-18):** Pass on desktop and phone — photo rendered, recording played, story readable; no upload, add, generate or invite controls. Direct attempts to add a person, delete the story, create an invitation or self-promote to Owner were all refused.  
  **Re-run after collaborator controls (2026-12-24):** Pass at 320×693 and 1280×1800 — checked as an Editor downgraded to Viewer: story readable, no upload, generation or management controls, and direct attempts to add a person, change roles or delete invitations refused. Photo and audio were not part of this re-run.

- [x] **INV-06 — Verify Owner status and link reuse.** Return to the Owner session and reload **Family relatives**. Then attempt to open/accept the same invitation again.  
  **Expected:** The Owner sees **Accepted**. Reuse does not add another role and reports that the invitation has already been used or is no longer active.  
  **Result (2026-12-18):** Blocked by INV-03 — Owner still sees Waiting to be accepted  
  **Re-run after fix (2026-12-18):** Pass on desktop and phone — Owner sees **Accepted** and two collaborators; reusing the link is refused and adds no role. Note: the Owner's **Family relatives** page scrolls sideways by 77px at 320px width.  
  **Re-run after layout fix (2026-12-24):** Pass at 320×693 and 1280×1800 — Owner sees **Accepted** and two collaborators, reuse is refused, and no section scrolls sideways at 320, 375, 390, 768 or 1280px, with long names and email addresses.  
  **Re-run after collaborator controls (2026-12-24):** Pass at 320×693 and 1280×1800 — Owner sees **Accepted**, with no copy or revoke buttons; reuse refused and no role added.

- [x] **INV-07 — Revoke a fresh invitation.** As Owner, create an invitation, choose **Revoke** on its card, cancel once, then confirm.  
  **Expected:** Cancelling keeps the invitation. Confirming removes it at once, and opening its link no longer lets anyone join. An invitation accepted a moment earlier is reported as accepted, not revoked.  
  **Result (2026-12-24):** Pass at 320×693 and 1280×1800

- [x] **INV-08 — Change a collaborator's role.** As Owner, change an Editor to **Viewer** in **In this family space**, then reload.  
  **Expected:** The role changes at once and persists; the relative becomes read-only. The Owner has no role or remove controls on their own row.  
  **Result (2026-12-24):** Pass at 320×693 and 1280×1800 — also changed back to Editor; an Owner's direct attempt to demote or remove themselves is refused

- [x] **INV-09 — Remove a collaborator.** As Owner, choose **Remove** beside a relative and confirm.  
  **Expected:** The confirmation says their account is not deleted. They leave the list at once, can still sign in, and can no longer read the family. Records they added remain.  
  **Result (2026-12-24):** Pass at 320×693 and 1280×1800

- [x] **INV-10 — Verify Editor limits.** As an Editor of two families, use the app's data client directly to move a record from one family to the other, to change who added it, and to change the family's surname, motto, note or cover.  
  **Expected:** Moving is refused, the original contributor is kept, and the family's details are unchanged. Ordinary edits by the Editor still save.  
  **Result (2026-12-24):** Pass — all nine record types against the live database; also covered by `src/test/database-rules.test.ts`

**Invitation flow result:** Pass (INV-01 to INV-09 re-run 2026-12-24, desktop and phone)  
**Re-run after database hardening (2026-12-24):** INV-01 to INV-09 pass at 320×693 and 1280×1800, and an Editor's change to a person still saves.
**Evidence/notes:**

## 4. Generate and save a consent-approved family story

**Account:** Owner  
**Goal:** Prove that generation is blocked without consent and that an explicitly approved story is generated and saved privately.

- [x] **AI-01 — Open the story form.** In the family created above, open **Our family stories** and choose **Generate a family story** (or **Begin a family story**). Enter a unique **Story title**.  
  **Expected:** The sharing notice lists the family and heritage details that will be sent to Lovable AI, including family connections and dated timeline events. It states that living children's birth dates and birthplaces are left out, and that biographies, photos, audio, and documents are not sent.  
  **Result (2026-12-18):** Pass

- [x] **AI-02 — Confirm the no-consent guard.** Without ticking the consent checkbox, inspect **Generate our family story**.  
  **Expected:** The button is disabled and no story generation or loading state starts.  
  **Result (2026-12-18):** Pass

- [x] **AI-03 — Approve this story explicitly.** Tick **I understand and agree to share the selected family details above with Lovable AI for this story.**, then choose **Generate our family story**.  
  **Expected:** The button becomes available only after consent and shows **Gathering your family story…** while the request runs.  
  **Result (2026-12-18):** Pass

- [x] **AI-04 — Verify generation and saving.** Wait for completion without repeatedly submitting.  
  **Expected:** A non-empty story is saved with the chosen title, the success message **Your family's story has been saved.** appears, and the saved-story count increases. Review the text for obviously incorrect or culturally disrespectful statements; do not treat generated text as verified family history.  
  **Result (2026-12-18):** Pass — story shows a raw "###" heading marker
  **Re-run (2026-12-26, story editing):** Pass — a real AI request saved a draft in a temporary family; it displayed the AI-assisted draft label. An Owner then saved `###` / `##` headings and `**` emphasis in the edit form: after reload they displayed as clean headings and bold words, without raw markers.

- [x] **AI-05 — Verify persistence and collaborator access.** Reload as Owner and confirm the story remains. Open **Our family stories** as the invited Viewer.  
  **Expected:** Both collaborators can read the saved story, while the Viewer still has no generation control.  
  **Result (2026-12-18):** Partial — Owner half passes; Viewer half blocked by INV-03  
  **Re-run after fix (2026-12-18):** Pass on desktop and phone — Owner and Viewer both read the saved story; Viewer has no generation control. The re-run used a pre-saved test story, not a new AI generation.
  **Re-run (2026-12-26, story editing):** Pass — Owner (1280×1800) and Editor (375×812) each changed the title and words, reloaded, and saw the changes labelled Edited by family. Viewer (375×812) read the same edited words after reload, had no generate/edit/delete controls, and a direct overwrite changed no rows. Only the temporary family’s role was switched; existing family access was untouched. Owner confirmed deletion and the story remained removed after reload. The test family was removed afterwards.

- [x] **AI-06 — Verify consent is requested again.** As Owner, reopen **Generate a family story**.  
  **Expected:** The consent checkbox is cleared and the generate button is disabled again. If generation or saving fails, the app shows a useful error; any generated but unsaved draft remains available to copy before closing.  
  **Result (2026-12-18):** Pass

**Story flow result:** Pass (Viewer access confirmed in the 2026-12-18 re-run)  
**Re-run after database hardening (2026-12-24):** AI-01 to AI-06 pass at 1280×1800 with a newly generated story read by the Viewer; AI-01, AI-02 and AI-06 pass at 320×693, where no story was generated.
**Re-run after adding family connections and children's protection (2026-12-26):** AI-01 to AI-06 pass at 1280×1800 with one newly generated story from a temporary six-person family; the consent form also passes at 320×693, and the Viewer reads the story at both sizes with no generation control. The story stated the recorded parents and partners, kept oral tradition apart from documented facts, and showed no heading marker. It contained none of the test child's surname, birth date, birthplace or event places. Automated tests check the exact details sent. A failed or unfinished generation was not simulated.  
**Evidence/notes:**

## Relationship management regression — 2026-12-25

These are additional checks, not a replacement sign-off for the four account flows above. Used an isolated six-person test family and temporary Owner, Editor, and Viewer sessions; no real family content was edited. All checks below passed at 1280×1800 and 320×693 in Chromium unless noted.

- Editor adds an adoptive parent with Oral tradition certainty and connection notes; the biological parent link remains unchanged.
- Editor edits the link to Foster and Uncertain; notes, subtype, and certainty survive a reload.
- Canceling Remove link preserves the connection. Confirming it removes only that link, retaining both people and the original ancestry links.
- A grandchild-to-grandparent parent link shows a readable circular-ancestry error in the form and saves nothing.
- A former-spouse link saves, displays its badge, and can be removed. The phone profile has no horizontal overflow.
- Editor has no Delete person control; a direct Editor delete request changes no person rows.
- Owner's Delete person confirmation warns about permanent deletion. Cancel keeps the person; confirming removes them and closes their profile.
- Viewer reads subtype, certainty and notes but sees no add, edit, remove-link or delete-person controls; a direct Viewer removal changes no rows.
- Live API: circular ancestry is refused even when bypassing the form. Simultaneous reversed parent links save exactly one and reject the other (desktop-independent API check).
- Automated tests: all 61 tests pass, including insert/update ancestry, both parent/child directions, self-links, cross-family endpoints, biological/adoptive/step/foster/guardian links, and Owner/Editor/Viewer deletion permissions. Latest compilation check passes; lint has zero errors and six pre-existing UI export warnings. Independent review found no critical or high issues.
- Cleanup: removed the temporary family and confirmed its person and relationship rows were gone.

## Normalised database regression — 2026-12-25

Additional checks with temporary Owner and relative accounts in throwaway families, at 1280×1800 and 320×693 unless noted. No real family content was edited; every previously saved value was compared before and after and is unchanged.

- Family creation saves country, birthplace, motto and cover together and opens the new family.
- People save with clan, cultural group, praise name and "passed away" with or without a death date. A year-only birth date survives an unrelated edit.
- Adoptive and disputed parent links and a customary, separated partnership save and can be edited; circular ancestry and duplicate parent links are refused with a readable message.
- Several clans, a recited praise, a tagged event, a tagged photo and recording, a portrait and a private profile photo save and display. No section scrolls sideways.
- An invited Editor joins, adds a person and removes a partnership, but cannot delete people, rename the family, read the change history, write logs or promote themselves. A Viewer sees no editing controls and direct saves are refused.
- Files (direct requests): Editor deletes only their own uploads; Owner deletes any; a profile photo stops being visible once two people no longer share a family.
- AI story (desktop only): generation stays blocked without consent; the story is saved and logged with who asked and which model.
- Saves made the way the previously published app makes them still work and reach the new structure (direct requests).
- Automated tests: all 102 pass. Not checked: a new sign-up with email confirmation, Google sign-in.

## Loading, photo and upload regression — 2026-12-25

Temporary Owner and relative accounts in throwaway families, at 1280×1800 and 320×693 unless noted. All test families and files were removed afterwards.

- **FAM-01:** Pass (desktop only). **FAM-02:** not repeated; the test account was already confirmed.
- **FAM-03 to FAM-05:** Pass — the family, Owner role and first person save in one step with a chosen country (South Africa is preselected). When saving the cover is refused, a warning shows, the family still opens and no file is left behind.
- **MEM-01 to MEM-05:** Pass — an 8 MB photo is stored as a 1920 px photo and a 400 px preview, a sideways phone photo stays upright, and tapping a photo opens the larger one.
- **MEM-06:** Pass — the database was made to refuse a photo and a recording: both were reported as skipped, and no stored file was left without a record.
- Opening a family with 52 photos made one request for all private links (desktop only). An edit reloads only what it touched.
- A 19 MB portrait and profile photo are made smaller and stored privately; the profile form has no web-address field.
- Edits to people, links, clans, praises, events, roles and invitations show at once (desktop only). Joining opens the invited family; a removed relative falls back to their own family (phone only).
- Automated tests: all 114 pass; lint has no errors and the production build succeeds. Not checked: a real iPhone, where photos are saved as JPEG because Safari cannot write WebP (covered by an automated test), and a new AI story.

## Phone layout and change history — 2026-12-25

- Measured 109 views (all eight sections, their forms, person profiles and confirmations) at 320, 360, 390, 430, 768 and 1024 px, with 66- and 82-character unbroken names. Forms were measured at 320, 390 and 768 px. Before the fix, the home page, timeline, person profile, upload form and "remove link" confirmation scrolled sideways; afterwards none did.
- An Owner sees **Recent changes** on Family relatives, can load older ones, and sees a newly added person there straight away. Reading it is limited to Owners by the database (covered by an automated test).

## Family links on profiles — 2026-12-25

Checked as a temporary Owner in a throwaway family that was removed afterwards. Real families were not touched.

- At 1280×1800: a former customary marriage and a current unmarried partner save together; biological, adoptive, step, foster and guardian parents show side by side with certainty and source notes; full and half-siblings are labelled.
- A circular link shows a readable message, both from the form's own check and when only the database refuses it.
- At 320×693: a partnership is edited from its own card; removing a partnership and a parent link keeps all 11 people and the other links; an Owner deletes one person and the rest stay. The profile does not scroll sideways.
- A Viewer's read-only profile is covered by an automated test only.

## Approximate dates and similar people — 2026-12-26

Checked in throwaway families using a temporary Owner account; both test families and the uploaded recording were removed afterwards.

- At 1280×1800: a 1930s ancestor saves and shows “1930s” on the profile; a circa 1942 birth saves and shows “Born c. 1942” on the tree.
- At 320×693: adding an existing name prompts a confirmation, then saves a separate person; an exact 2015 birthday counts as a minor; an explicit Minor choice persists; switching someone back to living keeps no death date.
- The optional calendar is interactive inside the date picker in a phone-sized dialog.
- Year-only and undated events save; an undated one shows “Date not known”. A decade recording shows “1930s” on its memory card and oral history, including after reload.
- No horizontal overflow in the forms checked. All 165 tests pass, including all six date precisions, ordering, minor status, non-blocking duplicate confirmation, and atomic dates with tags. Independent review found no critical or high issues.
- Not checked on a physical phone. Existing records and published-app save signatures remain unchanged.

### Family tree views, verified 2026-12-26

A temporary 14-person, five-generation family with three partnerships for one person, checked at 1280×1800, 375×812 and 320×546, then removed.

- The tree opens in Canvas view on desktop and Focus view on both phone sizes. Switching back and forth works at every size, and Canvas opens on the person Focus view was showing.
- Canvas draws a mark for each partnership and its own children branch from it. “Show whole tree” brings in every generation. Searching highlights and centres the match while all 14 people stay.
- Focus view reaches generation 5 from generation 1 by tapping only, each chosen name stays on screen, and the browser's Back button returns to the previous person.
- Search in Focus view lists matches and moves to the chosen one.
- “Add relative” adds a new partner, adds a new child to the partnership shown, and refuses a circular parent with a clear message.
- A Viewer seeing no Edit or Add buttons is covered by an automated test only.

### Tagging several relatives, verified 2026-12-26

A temporary 12-person family, checked as its Owner at 1280×1800 and 320×693, then removed with its files.

- **MEM-01 to MEM-05:** Pass at both sizes with a photo and a recording tagged with four relatives and a separate storyteller. The photo card shows all four names, also after a reload. Playback started; the sound was not listened to.
- All four profiles opened from the photo's names, over the Photos & voices page, and show the photo and "Mentioned in this story". The storyteller's profile shows "Told this story" and no photo.
- A timeline event shows its three tagged relatives, and their names open their profiles. No page, form or profile scrolled sideways.
- Refusing another family's relative, refusing a Viewer, and saves with one tagged person (as the published app sends them) are covered by automated tests only.

### Clans and cultural identity, verified 2026-12-26

A temporary family with one account given each role in turn, then removed. Real families were not touched.

- **Owner (1280×1800):** Two clans saved with branch, totem, ancestral home, traditional leadership, language, origin story and separate surname variants. Removing one variant and adding another kept every other detail after a reload. One person was linked to a paternal and a maternal clan, with three cultural identities: one with a language, one without, and one in the family's own words.
- **Editor (320×693):** Everything was still there after a reload. A third clan, new to the family, was added by marriage from the person's form, and a variant and a totem were added to a clan; all persisted.
- **Viewer (320×693 and 1280×1800):** All three clans and all identities are readable with no editing buttons. Direct attempts to add or change a clan, change a person's clans, or delete variants and links changed nothing.
- Searching "Mokwena" finds its clan on Clan & praises and the clan's person on the tree. No page, form or profile measured scrolled sideways.
- Saves with one clan and one cultural group (as the published app sends them), and refusing another family's clan, are covered by automated tests only.

### Praise poetry and oral histories, verified 2026-12-26

A separate temporary family, with the signed-in account given Owner, Editor and Viewer access in turn. The account's real families and their access were not changed.

- **Owner (1280×1800):** Added a Dithoko test entry with Sesotho, Oral tradition, a clan, two original stanzas and translations, and an external elder's name. Recorded and attached audio, then played it from the saved card. Edited the translation and changed the reciter to a tree person; the external name was cleared, and everything persisted after reload. The selector offered all 11 listed languages plus Another language, with Not said also available.
- **Owner:** Uploaded a test sound file as an oral history with Sepedi, Documented record, a separate storyteller, recorded location, summary and transcript. Edited the summary and transcript; reload kept them, and playback started. The title, source, summary, transcript and storyteller are not stored on the file's media record.
- **Editor (320×693):** Edited the Dithoko translation and the oral history summary, both persisting after reload. Added an Izithakazelo test entry with isiZulu and an attached sound file; it persisted after reload without creating an extra oral history entry. No page or form checked scrolled sideways. The memories page also fit at 375×812 and 1280×1800.
- **Viewer (320×693 and 1280×1800):** Read praises, opened translations and transcripts, and played a recitation. No add or edit controls were shown. Direct attempts to edit praises and recording summaries, both through their records and through the praise saving function, changed nothing.
- **Automated tests:** 235 pass. Added checks for the atomic praise/audio save and rollback, cross-family clan/person/audio refusal, mutually exclusive reciters, unchanged contributor attribution, independent recording details, preserved tags, Viewer write refusal, verse pairing, upload cleanup, and microphone permission/stop/close handling. Independent review found no critical or high issues.
- **Limit of verification:** The browser used a simulated microphone and the uploaded sound was a test tone, not a real elder's voice. Playback was exercised but not listened to. Physical iPhone/Safari recording and playback were not checked.

## Release sign-off

- [ ] All four flow results are **Pass**; no required check is Failed or Blocked.
- [ ] No family data from this test appeared before authentication or in an unrelated account.
- [ ] No unexpected browser-console errors, broken images, failed audio loads, duplicate collaborators, or duplicate stories were observed.
- [ ] Screenshots and notes contain no passwords, invitation tokens, private file URLs, or unintended personal information.
- [ ] Every failure has an issue containing the checklist ID, account role, exact step, expected result, actual result, and safe evidence.
- [ ] Only after all required checks pass, mark the real-account verification item in `roadmap.md` complete.

**Final result:** Partial — not signed off for release; fresh email-confirmed sign-up remains unverified
**Tester sign-off and date:** Lovable agent, 2026-12-18 — after invitation and family-opening fixes: 21 pass, 1 partial (FAM-02), 0 fail, 0 blocked, 1 not applicable

## Voice recorder and photo sizes — 2026-12-26

Checked in Chromium with a simulated microphone, as a temporary Owner in a throwaway family that was removed afterwards.

- **MEM-01 to MEM-05 with chosen files:** Pass at 1280×1800 — four large photos, an MP3, a PDF and a Word document saved together with four tagged relatives and are still there after a reload. Pass at 320×693 with one photo and one MP3. Album filtering was not repeated.
- **MEM-01 to MEM-05 with a recorded voice story:** Pass at both sizes — start, finish, listen back, save, then play after a reload. On desktop: pausing stops the timer, resuming carries on, Escape does not close the form, and a refused save keeps the recording ready to try again.
- **Praise recitation:** the same recorder saves and shows its player on the praise after a reload (desktop only).
- **Photo sizes shown before saving:** a 5.0 MB family cover became 375 KB and a 5.8 MB photo became 432 KB, preview included. A 3.9 MB portrait became 253 KB.
- A blocked microphone and a device without one each show their own guidance. A Viewer has no record button (automated test).
- Not checked: a real phone, Safari, or a real voice.

### Story cooldown check — 2026-12-26

The approved best-effort check refused a repeat request against a test AI story saved within 30 seconds, before contacting AI. It checks recent saved AI stories in the same family, including family-edited AI stories, not human-written entries. Simultaneous calls, unsuccessful generations, and deleting a recent story can bypass it; no daily cap or strict request reservation is claimed. All 265 tests pass. No physical phone was used; phone checks used Chromium at 375×812.

### Family activity, archive and deletion — 2026-12-26

A temporary family was created through the signed-in Owner account. Its real families and their memberships were not changed.

- **Owner activity:** Adding, editing and deleting relatives and parent links appeared in the latest-30 collapsible panel, with the correct actor and neutral summaries. Existing activity summaries were also cleared of personal names.
- **JSON archive:** Prepared and downloaded a real, non-empty JSON file on desktop and a phone-width screen. Parsed the archive and verified the family ID, both remaining people and normalised join collections. Invitation access tokens are excluded; photos/audio are referenced by storage path, not embedded. Pagination and failed-page refusal are covered by automated tests. The export is not a transaction snapshot; its notice says records can change during preparation.
- **Family deletion:** The button remains disabled for empty or incorrect family-name confirmation. Confirmed deletion of only the test family at 375×812. Its nested private file was removed first; a live storage query found zero remaining files, and the family stayed removed after reload. Interrupted file-removal retries and blocking writes during cleanup are covered by automated tests.
- **Account deletion:** The real Owner account's attempted deletion was correctly blocked because it is a sole Owner. No real account was deleted. An isolated Postgres test covers ownership handover, allowed account deletion, anonymous attribution on retained stories, and preservation of the shared family.
- **Editor/Viewer restrictions:** Automated UI and Postgres tests verify hidden activity/archive/deletion controls, unreadable Owner-only activity, and refusal of privileged cleanup calls. These roles were not separately signed into in the browser this time.
- **Limits:** Browser checks used Chromium, not physical phones or Safari. These are data-rights controls, not a legal certification of POPIA compliance.

## FAM-02 fresh email-confirmed Owner sign-up

**Status: Not run — FAM-02 remains Partial.** Automated sign-in as an existing account, a seeded profile, a mocked confirmation response, an admin-confirmed account, or a Google sign-in does not close this check. These instructions require a real email address the tester controls and the actual confirmation email. They do not change auth settings or database rows.

### Manual run: desktop, then phone

1. Record the tested URL, commit, date and browser. Use the published app for a release sign-off. Start a fresh private browser window with no Heritage Roots session; use an email address never registered in this app. Keep the password outside this report.
2. Open `/auth`, choose **Create an account**, and enter **Your name**, **Email address**, and **Password** (at least eight characters). Choose **Create my account** once.
3. Expect the status **Your account is ready. Please check your email to confirm it, then sign in.** and the sign-in form. If a session opens immediately, record that email confirmation was not required; do not mark the email-confirmed variant Pass. Do not switch off confirmation to make this check pass.
4. Check the real inbox (and spam folder) for the email. Open its confirmation link in the same private browser. Record receipt and successful confirmation, but never copy the link, token or full callback URL into this checklist or a screenshot. If it expires or does not arrive, record the actual issue and leave FAM-02 Blocked/Partial.
5. Return to `/auth` if needed. Enter the same email/password and choose **Sign in to your family space**. Expect the initial family screen, headed **The best stories start with a name.**, or the workspace if the confirmed flow already opened it. Do not accept a profile loaded under an older account as evidence.
6. Create a unique, non-sensitive test family through **Create our family space**. Open **My profile**: the new display name must match. Open **Relatives**: the new account must be its **Owner**. This proves a confirmed new account has a usable profile and Owner role, not just a successful email link.
7. Reload, sign out, then sign back in. The same family, profile and Owner role must remain. Repeat the sign-in/reload portion in a fresh phone-sized browser at 375×812. A full independent phone sign-up needs a second unused email address and another real confirmation link.
8. Record each result and retain only sanitized screenshots. Delete only the test family through the guarded **Delete family space** workflow. Delete the test account through **Delete my account** only after it owns no other family, and only if the tester intends to remove it.

### Optional Python Playwright assistance (real inbox still required)

Use Python Playwright with headless Chromium, `viewport={"width": 1280, "height": 1800}` (375×812 for the phone portion) and a fresh `browser.new_context()`. Do **not** restore an existing account session or use admin APIs. Supply the test name/email/password from environment variables inside the script; never print their values. Only run against the app origin the tester selected.

- Open `/auth`; wait for `get_by_role("button", name="Create an account", exact=True)` to be visible before clicking it.
- Fill `get_by_label("Your name", exact=True)`, `get_by_label("Email address", exact=True)` and `get_by_label("Password", exact=True)`. Click `get_by_role("button", name="Create my account", exact=True)`.
- Use `await expect(page.get_by_role("status")).to_have_text("Your account is ready. Please check your email to confirm it, then sign in.")`. Missing email-confirmation notice is a recorded failure/unsupported test variant, not a reason to weaken the assertion.
- Keep that context alive while the tester retrieves the actual confirmation link. Read it privately from an environment variable or terminal prompt and navigate to it in **the same context**. Do not log the callback URL, save the session state to the repo, or take a screenshot while the URL contains confirmation tokens. No automated mailbox integration is assumed.
- Return to `/auth`, fill the sign-in labels above, and click `get_by_role("button", name="Sign in to your family space", exact=True)`. Use `await expect(page.get_by_role("heading", name="The best stories start with a name.", exact=True)).to_be_visible()` for a fresh account with no family.
- Complete FAM-03/FAM-04 with that new account, then `page.reload()` and await the same visible family/profile evidence. For screenshots or failure reports, wait until navigation is on `/app` without auth tokens; redact the email. On failure capture a sanitized ARIA snapshot and re-raise the error. Never use fixed sleeps, `networkidle`, mocked confirmation responses or direct database writes.

### Sign-off record

- Tester/date/commit/URL: not supplied
- Fresh email used (masked): not supplied
- Actual confirmation email received and link completed: not verified
- Confirmed sign-in opens the app: not verified
- Correct new profile and Owner role: not verified
- Reload and fresh phone sign-in: not verified
- Test family/account cleanup and sanitized evidence: not verified
- **FAM-02 final result: Partial until the evidence above is recorded.** Only then tick FAM-02 and update the family flow and release sign-off. Do not erase the earlier partial run.

## Deterministic genealogy scale regression

`src/test/family-tree-scale.test.ts` creates only synthetic in-memory people: 10, 100, 500 and 1,000 nodes over ten generations. The 10-person case is a ten-generation chain; it cannot also have unrelated same-generation spouses with only ten nodes. The larger cases include multiple marriages per descendant and spouses marrying into each generation.

Each case checks complete placement, ten distinct generations, finite coordinates and line points, non-overlapping **card rectangles** (not merely unique coordinates), exact descendant levels, repeatable positions/lines and correct oldest/youngest relatives. After one warm-up, five timed samples must have a median below 200 ms for layout and below 200 ms for the pair of `getRelatives` queries. The threshold does not claim that every sample, every possible family graph, browser rendering, or physical-phone interaction takes under 200 ms. Existing tree-layout tests separately cover branch routing; these scale tests do not assert every connecting line is crossing-free.

Run `npm test -- --maxWorkers=2 && npm run lint && npm run build`, sequentially. The worker cap prevents the database regression suite and performance tests from exhausting the preview's memory. For stability checks, repeat `npm test -- --maxWorkers=2 src/test/family-tree-scale.test.ts` in fresh runs; deterministic output is required, identical timing is not. These tests cannot verify inbox delivery or close FAM-02.

### Automated run result — 2026-12-26

- `npm test -- --maxWorkers=2`: **303/303 tests pass**, 23 test files.
- `npm run lint`: **exit 0, zero errors**. Eight existing Fast Refresh warnings remain in production component files; none were changed in this test-only task. One pre-existing formatting error in `story-editing.test.tsx` was corrected without changing its test behaviour.
- `npm run build`: **exit 0**, production build completed.

| People | Layout median | Two relative-query median | Card overlap | Generations |
| --- | ---: | ---: | --- | ---: |
| 10 | 0.16 ms | 0.02 ms | None | 10 |
| 100 | 1.39 ms | 0.13 ms | None | 10 |
| 500 | 4.78 ms | 0.26 ms | None | 10 |
| 1,000 | 6.82 ms | 0.30 ms | None | 10 |

Three further fresh scale runs passed all four cases. The 1,000-person layout medians ranged from 6.38 to 6.96 ms; the two-relative-query medians ranged from 0.29 to 0.31 ms. These measurements describe this sandbox, not a guarantee for other hardware or every possible family structure. No production code, live data, auth settings or database schema changed. **FAM-02 remains Partial**: the real-inbox procedure above has been documented, not executed.

## Access and history protection — 2026-12-26

Checked against Lovable Cloud with two temporary accounts in a temporary family:

- **Private files:** Owner and Editor requests for shareable links were refused. Signed-in downloads worked, and a fresh request was refused as soon as the role was removed. A request repeated at exactly the same address by the same sign-in could still be answered from the network's saved copy, so a file someone already opened can't be taken back.
- **Removed creator:** After another Owner removed the family's creator, the family, people, stories and files were all hidden from them.
- **Invitations:** One made by a removed Owner was refused; one from a current Owner worked. Owners could not mark an invitation accepted.
- **Editor uploads:** An unused upload could be deleted. A file used by a memory could not be deleted, moved, replaced or repointed.
- **Saved dates:** Backdating a story on adding or editing it had no effect.
- **Old published version:** It relied on shareable links, so its photos and recordings stay hidden until the updated app is published.
