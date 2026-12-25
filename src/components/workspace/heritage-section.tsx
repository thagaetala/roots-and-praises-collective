import { BookHeart, Landmark, Leaf, PencilLine, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DialogRequest } from "@/components/workspace/workspace-dialog";
import { EmptyState, PageHeading } from "@/components/workspace/shared";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { labelOf, noLookups, useHeritageLookups } from "@/hooks/use-heritage-lookups";
import type { FamilyPermissions } from "@/lib/heritage-permissions";

export function HeritageSection({
  data,
  permissions,
  onOpen,
}: {
  data: FamilyWorkspace;
  permissions: FamilyPermissions;
  onOpen: (dialog: DialogRequest) => void;
}) {
  const { data: lookups = noLookups } = useHeritageLookups();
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
      {data.clans.length ? (
        <div className="mb-8 space-y-4">
          {data.clans.map((clan) => {
            const language = clan.language_code && labelOf(lookups.languages, clan.language_code);
            return (
              <article
                key={clan.id}
                className="grid grid-cols-1 gap-5 rounded-3xl border border-border bg-card p-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-8"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">
                    Clan identity{language ? ` · ${language}` : ""}
                  </p>
                  <h2 className="heritage-display mt-2 wrap-anywhere text-4xl">{clan.clan_name}</h2>
                  <p className="mt-3 max-w-3xl whitespace-pre-line wrap-anywhere leading-7 text-muted-foreground">
                    {clan.origin_story || "Your family's account of this name can live here."}
                  </p>
                </div>
                {permissions.canEdit ? (
                  <Button
                    variant="outline"
                    className="h-11 rounded-xl"
                    aria-label={`Edit clan details: ${clan.clan_name}`}
                    onClick={() => onOpen({ mode: "clan", clan })}
                  >
                    <PencilLine /> Edit
                  </Button>
                ) : (
                  <span className="grid size-14 place-items-center rounded-2xl bg-secondary text-primary">
                    <Leaf className="size-6" />
                  </span>
                )}
              </article>
            );
          })}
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
      {data.people.filter((person) => person.clan_name || person.praise_name).length > 0 && (
        <div className="mt-9">
          <h3 className="heritage-display mb-4 text-2xl">Names carried by our people</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.people
              .filter((person) => person.clan_name || person.praise_name)
              .map((person) => (
                <article
                  key={person.id}
                  className="wrap-anywhere rounded-2xl border border-border bg-card px-5 py-4"
                >
                  <h4 className="font-semibold">{person.full_name}</h4>
                  {person.clan_name && (
                    <p className="mt-2 text-sm text-muted-foreground">Clan: {person.clan_name}</p>
                  )}
                  {person.praise_name && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      Praise name: {person.praise_name}
                    </p>
                  )}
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
