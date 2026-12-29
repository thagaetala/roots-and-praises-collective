import { getPersonDisplayName } from "@/lib/heritage-data";
import {
  DocumentLink,
  MemoryPhoto,
  OralHistoryCard,
  type MemoryData,
} from "@/components/memory-media";
import {
  eventDateOf,
  formatHeritageDate,
  memoriesOf,
  memoryTitle,
  type Person,
} from "@/lib/heritage-data";

/** Every photo, recording and document someone is tagged in, and the stories they told. */
export function PersonMemories({
  person,
  data,
  onOpenPerson,
}: {
  person: Person;
  data: MemoryData;
  onOpenPerson: (personId: string) => void;
}) {
  const { media, histories } = memoriesOf(person.id, data);
  const photos = media.filter((item) => item.media_type === "photo");
  // Anything else opens as a file, a recording without an oral history entry included.
  const files = media.filter((item) => item.media_type !== "photo");
  return (
    <section aria-labelledby="person-memories">
      <h3
        id="person-memories"
        className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground"
      >
        Photos & Oral Histories
      </h3>
      {!media.length && !histories.length && (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {getPersonDisplayName(person)} is not tagged in a photo or recording yet.
        </p>
      )}
      {photos.length > 0 && (
        <ul aria-label="Photos" className="mt-3 grid grid-cols-2 gap-3">
          {photos.map((item) => (
            <li key={item.id} className="min-w-0">
              <div className="aspect-square overflow-hidden rounded-xl bg-secondary/60">
                <MemoryPhoto item={item} />
              </div>
              <p className="mt-1.5 line-clamp-2 text-sm font-medium">{memoryTitle(item)}</p>
              <p className="text-xs text-muted-foreground">
                {formatHeritageDate(eventDateOf(item))}
              </p>
            </li>
          ))}
        </ul>
      )}
      {histories.length > 0 && (
        <ul aria-label="Oral histories" className="mt-3 space-y-3">
          {histories.map((history) => (
            <li key={history.id}>
              <OralHistoryCard
                history={history}
                data={data}
                on={person}
                onOpenPerson={onOpenPerson}
              />
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <ul aria-label="Documents" className="mt-3 space-y-2">
          {files.map((item) => (
            <li key={item.id}>
              <DocumentLink item={item} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
