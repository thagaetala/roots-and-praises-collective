import { BookMarked, Languages } from "lucide-react";
import { labelOf, noLookups, useHeritageLookups } from "@/hooks/use-heritage-lookups";

/** Which language a family's words are in, when it is known, and where they come from. */
export function SourceBadges({
  languageCode,
  sourceCode,
}: {
  languageCode: string | null;
  sourceCode: string;
}) {
  const { data: lookups = noLookups } = useHeritageLookups();
  const badge = "flex items-center gap-1.5 rounded-full px-2.5 py-1";
  return (
    <ul aria-label="Language and source" className="flex flex-wrap gap-1.5 text-xs font-medium">
      {languageCode && (
        <li className={`${badge} bg-primary text-primary-foreground`}>
          <Languages className="size-3.5 shrink-0" aria-hidden />
          {labelOf(lookups.languages, languageCode)}
        </li>
      )}
      <li className={`${badge} bg-secondary text-secondary-foreground`}>
        <BookMarked className="size-3.5 shrink-0" aria-hidden />
        {labelOf(lookups.source_types, sourceCode)}
      </li>
    </ul>
  );
}
