import { BookHeart, Landmark, Leaf, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ClanCard } from "@/components/workspace/clan-card";
import type { DialogRequest } from "@/components/workspace/workspace-dialog";
import { EmptyState, PageHeading } from "@/components/workspace/shared";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { labelOf, noLookups, useHeritageLookups } from "@/hooks/use-heritage-lookups";
import { clanLabel, findClans } from "@/lib/heritage-data";
import type { FamilyPermissions } from "@/lib/heritage-permissions";

export function HeritageSection({
  data,
  permissions,
  clanSearch,
  onClanSearchChange,
  onOpen,
}: {
  data: FamilyWorkspace;
  permissions: FamilyPermissions;
  clanSearch: string | undefined;
  onClanSearchChange: (search: string) => void;
  onOpen: (dialog: DialogRequest) => void;
}) {
  const { data: lookups = noLookups } = useHeritageLookups();
  // With one clan there is nothing to search, so an old search never hides it.
  const search = data.clans.length > 1 ? (clanSearch ?? "").trim() : "";
  const shownClans = findClans(data.clans, search);
  const named = data.people.filter(
    (person) => person.clans.length || person.cultures.length || person.praise_name,
  );
  return (
    <section>
      <PageHeading
        eyebrow="ROOTED IN WHERE WE COME FROM"
        title="Clan & praises"
        description="Keep cultural identity and the words your family wishes to preserve, in the way your family remembers them."
        icon={<Landmark className="size-5" />}
      >
        {permissions.canEdit && (
          <Button className="h-11 rounded-xl shadow-none" onClick={() => onOpen({ mode: "clan" })}>
            <Plus /> {data.clans.length ? "Add another clan" : "Add clan details"}
          </Button>
        )}
      </PageHeading>
      {data.clans.length > 1 && (
        <div className="relative mb-5 max-w-md">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search clans and surname variants"
            value={clanSearch ?? ""}
            onChange={(event) => onClanSearchChange(event.target.value)}
            placeholder="Search a clan or spelling"
            className="h-12 rounded-xl bg-card pl-10"
          />
        </div>
      )}
      <p role="status" className={search ? "mb-4 text-sm" : "sr-only"}>
        {search &&
          (shownClans.length
            ? `${shownClans.length} of ${data.clans.length} clans match “${search}”.`
            : `No clan here is called or spelled “${search}”.`)}
      </p>
      {data.clans.length ? (
        <div className="mb-8 grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          {shownClans.map((clan) => (
            <ClanCard
              key={clan.id}
              clan={clan}
              language={clan.language_code ? labelOf(lookups.languages, clan.language_code) : ""}
              {...(permissions.canEdit ? { onEdit: () => onOpen({ mode: "clan", clan }) } : {})}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Leaf />}
          title="Every family has its own way of telling the story."
          copy="Add the clan name and notes your family chooses to share."
          action={
            permissions.canEdit ? (
              <Button onClick={() => onOpen({ mode: "clan" })}>Add clan identity</Button>
            ) : undefined
          }
        />
      )}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
            Words with a long memory
          </p>
          <h2 className="heritage-display mt-2 text-3xl">Praise poetry & sayings</h2>
        </div>
        {permissions.canEdit && (
          <Button
            variant="outline"
            className="h-10 rounded-xl"
            onClick={() => onOpen({ mode: "praise" })}
          >
            <Plus /> Keep some words
          </Button>
        )}
      </div>
      {data.poetry.length ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {data.poetry.map((entry) => (
            <article
              key={entry.id}
              className="relative overflow-hidden rounded-2xl border border-border bg-card p-6 sm:p-8"
            >
              <span className="absolute right-4 top-4 text-accent-foreground/35">
                <BookHeart className="size-7" />
              </span>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                {formatPoetryType(entry.poetry_type)}
                {" · "}
                {entry.reciter_person_id
                  ? `Recited by ${data.people.find((person) => person.id === entry.reciter_person_id)?.full_name ?? "a family member"}`
                  : entry.reciter_label
                    ? `Recited by ${entry.reciter_label}`
                    : "Shared by our family"}
              </p>
              <h3 className="heritage-display mt-3 wrap-anywhere pr-9 text-2xl">{entry.title}</h3>
              <div className="mt-5 whitespace-pre-wrap wrap-anywhere font-serif text-base leading-8 text-foreground/85">
                {entry.vernacular_text}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-10 text-center">
          <p className="heritage-display text-2xl">What words does your family carry?</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Save praise poetry, names, or a family saying in the language and form your relatives
            choose.
          </p>
          {permissions.canEdit && (
            <Button
              variant="outline"
              className="mt-5 rounded-xl"
              onClick={() => onOpen({ mode: "praise" })}
            >
              <Plus /> Add the first words
            </Button>
          )}
        </div>
      )}
      {named.length > 0 && (
        <div className="mt-9">
          <h3 className="heritage-display mb-4 text-2xl">Names carried by our people</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {named.map((person) => (
              <article
                key={person.id}
                className="wrap-anywhere rounded-2xl border border-border bg-card px-5 py-4"
              >
                <h4 className="font-semibold">{person.full_name}</h4>
                <div className="mt-2 space-y-1 text-sm text-muted-foreground">
                  {person.clans.map((clan) => (
                    <p key={`${clan.clan_profile_id}-${clan.affiliation_type_code}`}>
                      {clan.affiliation_type_code
                        ? labelOf(lookups.clan_affiliation_types, clan.affiliation_type_code)
                        : "Clan"}
                      : {clanLabel(clan)}
                    </p>
                  ))}
                  {person.cultures.length > 0 && (
                    <p>
                      Cultural identity:{" "}
                      {person.cultures.map((culture) => culture.affiliation_label).join(", ")}
                    </p>
                  )}
                  {person.praise_name && <p>Praise name: {person.praise_name}</p>}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function formatPoetryType(type: string) {
  const labels: Record<string, string> = {
    dithoko: "Dithoko",
    izithakazelo: "Izithakazelo",
    clan_praises: "Clan praises",
    family_motto: "Family motto",
  };
  return labels[type] ?? "Family words";
}
