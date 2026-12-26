import { useId, useState } from "react";
import { BookHeart, Languages, PencilLine } from "lucide-react";
import { PersonChips } from "@/components/person-chips";
import { praiseTypes, type Praise } from "@/components/praise-form";
import { SourceBadges } from "@/components/source-badges";
import { PrivateAudio } from "@/components/private-file";
import { Button } from "@/components/ui/button";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { clanLabel, languageTag, pairStanzas, pickPeople } from "@/lib/heritage-data";

/** One praise in its own language, with its translation and recitation when the family has them. */
export function PraiseCard({
  praise,
  data,
  onOpenPerson,
  onEdit,
}: {
  praise: Praise;
  data: FamilyWorkspace;
  onOpenPerson: (personId: string) => void;
  /** Left out for relatives who can only read. */
  onEdit?: () => void;
}) {
  const [translated, setTranslated] = useState(false);
  const id = useId();
  const clan = data.clans.find((item) => item.id === praise.clan_profile_id);
  const recitation = data.media.find((item) => item.id === praise.audio_media_id);
  const showTranslation = translated && Boolean(praise.translation_text);
  const verses = (stanzas: string[], className: string) =>
    stanzas.map((stanza, index) => (
      <p key={index} className={`whitespace-pre-line ${className}`}>
        {stanza}
      </p>
    ));
  return (
    <article
      aria-labelledby={`${id}-title`}
      className="@container min-w-0 wrap-anywhere rounded-2xl border border-border bg-card p-5 sm:p-8"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {praiseTypes.find((type) => type.value === praise.poetry_type)?.label ?? "Family words"}
          </p>
          <h3 id={`${id}-title`} className="heritage-display mt-2 text-2xl">
            {praise.title}
          </h3>
          {clan && <p className="mt-1.5 text-sm text-muted-foreground">Clan: {clanLabel(clan)}</p>}
        </div>
        {onEdit ? (
          <Button
            variant="outline"
            className="h-11 rounded-xl"
            aria-label={`Edit praise: ${praise.title}`}
            onClick={onEdit}
          >
            <PencilLine /> Edit
          </Button>
        ) : (
          <BookHeart className="size-7 text-accent-foreground/35" aria-hidden />
        )}
      </div>
      <div className="mt-4">
        <SourceBadges languageCode={praise.language_code} sourceCode={praise.source_type_code} />
      </div>
      <div id={`${id}-words`} className="mt-5 space-y-5">
        {pairStanzas(praise.vernacular_text, showTranslation ? praise.translation_text : "").map(
          ({ original, translated: meaning }, index) => (
            <div
              key={index}
              className={meaning.length ? "grid gap-3 @xl:grid-cols-2 @xl:gap-6" : ""}
            >
              <div lang={languageTag(praise.language_code)} className="min-w-0 space-y-5">
                {verses(original, "font-serif text-lg leading-8 text-foreground/90")}
              </div>
              {meaning.length > 0 && (
                <div className="min-w-0 space-y-5 border-l-2 border-primary/30 pl-4">
                  {verses(meaning, "leading-8 text-muted-foreground")}
                </div>
              )}
            </div>
          ),
        )}
      </div>
      {praise.translation_text && (
        <Button
          variant="outline"
          className="mt-5 h-11 rounded-xl"
          aria-expanded={showTranslation}
          aria-controls={`${id}-words`}
          onClick={() => setTranslated(!translated)}
        >
          <Languages /> {showTranslation ? "Hide translation" : "Show translation"}
        </Button>
      )}
      {recitation && (
        <PrivateAudio
          path={recitation.web_storage_path}
          className="mt-5"
          label={`Play recitation: ${praise.title}`}
        />
      )}
      {praise.reciter_label && (
        <p className="mt-4 text-sm">
          <span className="text-muted-foreground">Recited by</span> {praise.reciter_label}
        </p>
      )}
      <PersonChips
        label="Recited by"
        people={pickPeople(data.people, [praise.reciter_person_id])}
        photoPaths={data.personPhotos}
        onOpenPerson={onOpenPerson}
      />
    </article>
  );
}
