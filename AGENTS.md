<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Store private family records in Lovable Cloud and enforce collaborator access with row-level security.
- Give every family-scoped table the `lock_record_family` update trigger, because access policies cannot compare the old and new family and would let an Editor of two families move rows between them.
- Keep the family schema normalised: fixed choices live in lookup tables keyed by `code`, and every family-scoped foreign key includes `family_id`, so a record can only point inside its own family.
- Grant access only through `family_roles` (policies use `accessible_family_ids`), never through `created_by`, so removing a role removes all access.
- Save a record together with its links or tags through a security-invoker database function, so neither can exist alone and row-level security still decides.
- Do not read or write columns and tables marked DEPRECATED in the database; they and the `bridge_*` triggers exist only for the previously published app and are to be dropped after the updated app is published.
- Read family records through `src/hooks/use-family-workspace.ts`, one query per kind of record, and have each edit refresh only the kinds it changed, because reloading a whole family is slow on mobile data.
- Open private files only through `src/components/private-file.tsx` and `usePrivateFile`, which fetch each file with the signed-in person's own access; never create signed links (the database refuses them), because they keep working after a role is removed.
- Protect stamped fields (`created_at`, invitation acceptance, media file paths) with triggers on new tables too, because access policies cannot stop a permitted editor from rewriting them.
- Store files only through `src/lib/heritage-files.ts`, which shrinks large photos and removes the files when their record is not saved.
- Run destructive family/account cleanup through authenticated server functions and service-only RPCs, never client row deletion; guard ownership and cleanup state in the database so concurrent requests cannot bypass them.
- Rebrand only user-facing copy, metadata and accessible names; preserve route paths, source filenames, CSS tokens, `heritage-next`, `heritage-media` and database identifiers so naming changes cannot break saved data or redirects.
- Parse tree-import files locally in `src/lib/tree-import.ts`; save through the family-scoped atomic import RPC with explicit role checks and locks, using only normalised people, parent links and unions, so file imports cannot bypass family isolation or leave half a tree saved.

- Load `read-excel-file/browser` dynamically only in the file-selection parser; map first-worksheet Excel and CSV through one local spreadsheet mapper, preserving cultural columns as labelled biography notes without writing deprecated clan fields.
- Write tree exports only in `src/lib/tree-export.ts`, and give every tag or column it writes a reader in `src/lib/tree-import.ts` plus a round-trip test, so a family's own file always comes back whole.

- Record whose account a tree person is only in `family_roles.person_id`, changing one's own through `set_my_family_person`; never derive access from it, because it says who someone is, not what they may do.
- Merge duplicates only through the family-locked, Owner-checked atomic RPC on normalized records; preserve tags, affiliations and private portraits, and keep legacy cleanup from deleting moved links, because person deletion cascades through older records.
- Keep Are Tsebaneng records family-scoped with composite links, immutable attribution and database-stamped confirmations; host authority always requires current collaborator access, so removing a role ends it.
