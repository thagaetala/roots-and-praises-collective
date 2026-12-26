import { Leaf, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Clan } from "@/lib/heritage-data";

/** One clan with only the details the family has given. */
export function ClanCard({
  clan,
  language,
  onEdit,
}: {
  clan: Clan;
  language: string;
  /** Left out for relatives who can only read. */
  onEdit?: () => void;
}) {
  const details = [
    { label: "Branch", value: clan.clan_branch },
    { label: "Totem (seboko / sereto)", value: clan.totem },
    {
      label: "Ancestral home",
      value: [clan.ancestral_village, clan.province].filter(Boolean).join(", "),
    },
    { label: "Traditional leadership", value: clan.traditional_leadership },
    { label: "Language", value: language },
  ].filter((detail) => detail.value);
  return (
    <article
      aria-labelledby={`clan-${clan.id}`}
      className="min-w-0 wrap-anywhere rounded-3xl border border-border bg-card p-6 sm:p-8"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">
            Clan identity
          </p>
          <h2 id={`clan-${clan.id}`} className="heritage-display mt-2 text-3xl sm:text-4xl">
            {clan.clan_name}
          </h2>
        </div>
        {onEdit ? (
          <Button
            variant="outline"
            className="h-11 rounded-xl"
            aria-label={`Edit clan details: ${clan.clan_name}`}
            onClick={onEdit}
          >
            <PencilLine /> Edit
          </Button>
        ) : (
          <span className="grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
            <Leaf className="size-5" />
          </span>
        )}
      </div>
      {details.length > 0 && (
        <dl className="mt-5 grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
          {details.map((detail) => (
            <div key={detail.label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{detail.label}</dt>
              <dd className="mt-1 text-base font-medium">{detail.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {clan.surname_variants.length > 0 && (
        <div className="mt-5">
          <p className="text-xs text-muted-foreground">Surname variants</p>
          <ul aria-label="Surname variants" className="mt-2 flex flex-wrap gap-2">
            {clan.surname_variants.map((variant) => (
              <li key={variant} className="rounded-2xl bg-secondary px-3 py-1.5 text-sm">
                {variant}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-5 whitespace-pre-line leading-7 text-muted-foreground">
        {clan.origin_story || "Your family's account of this name can live here."}
      </p>
    </article>
  );
}
