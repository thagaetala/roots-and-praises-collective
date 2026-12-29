import { getPersonDisplayName } from "@/lib/heritage-data";
import type { ReactNode } from "react";
import { praiseTypes, type Praise } from "@/components/praise-form";
import { SetlogoEmblem } from "@/components/setlogo-emblem";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { labelOf, noLookups, useHeritageLookups } from "@/hooks/use-heritage-lookups";
import {
  buildFamilyGraph,
  buildTimeline,
  clanLabel,
  clanNamesOf,
  describeLifeDates,
  formatHeritageDate,
  generationLevelsOf,
  languageTag,
  pickPeople,
} from "@/lib/heritage-data";

/** The family's praises, people and timeline laid out for paper; the screen never shows it. */
export function FamilySummary({ data }: { data: FamilyWorkspace }) {
  const { data: lookups = noLookups } = useHeritageLookups();
  const { family, people, parentLinks, unions, clans, poetry } = data;
  const graph = buildFamilyGraph(people, parentLinks, unions);
  const levels = generationLevelsOf(people, parentLinks, unions);
  const levelOf = (person: { id: string }) => levels.get(person.id) ?? 0;
  const generations = [...new Set(people.map(levelOf))].sort((one, two) => one - two);
  const nameOf = new Map(people.map((person) => [person.id, getPersonDisplayName(person)]));
  const names = (ids: string[] = []) =>
    ids
      .map((id) => nameOf.get(id))
      .filter(Boolean)
      .join(", ");
  // A printed story reads from the beginning; events nobody can date stay last.
  const timeline = buildTimeline(data);
  const inOrder = [
    ...timeline.filter((item) => item.sortDate).reverse(),
    ...timeline.filter((item) => !item.sortDate),
  ];
  const today = new Date();
  const praise = (item: Praise) => (
    <article key={item.id} className="mt-4">
      <h4 className="break-after-avoid font-serif text-base font-semibold">{item.title}</h4>
      <p className="break-after-avoid text-xs">
        {[
          praiseTypes.find((type) => type.value === item.poetry_type)?.label,
          item.language_code && labelOf(lookups.languages, item.language_code),
          labelOf(lookups.source_types, item.source_type_code),
          item.reciter_label || item.reciter_person_id
            ? `Recited by ${item.reciter_label || names(pickPeople(people, [item.reciter_person_id]).map((person) => person.id))}`
            : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p
        lang={languageTag(item.language_code)}
        className="mt-2 whitespace-pre-line font-serif leading-6"
      >
        {item.vernacular_text}
      </p>
      {item.translation_text && (
        <p className="mt-2 whitespace-pre-line border-l-2 border-border pl-3 text-sm leading-6">
          {item.translation_text}
        </p>
      )}
    </article>
  );
  const otherPraises = poetry.filter(
    (item) => !clans.some((clan) => clan.id === item.clan_profile_id),
  );
  return (
    <div className="family-print bg-white text-sm text-foreground wrap-anywhere">
      <header className="flex items-start justify-between gap-6 border-b-2 border-primary pb-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            Setlogo · Family heritage summary
          </p>
          <h1 className="heritage-display mt-2 text-4xl">{family.surname || "Our family"}</h1>
          {family.motto && <p className="mt-2 font-serif text-lg italic">{family.motto}</p>}
          {family.description && (
            <p className="mt-2 whitespace-pre-line leading-6">{family.description}</p>
          )}
          <p className="mt-3 text-xs">
            Prepared{" "}
            {formatHeritageDate({
              year: today.getFullYear(),
              month: today.getMonth() + 1,
              day: today.getDate(),
              precision: "exact",
            })}
            . Private family record: it includes details of living relatives. Please store it
            carefully.
          </p>
        </div>
        <SetlogoEmblem className="h-auto w-24 shrink-0" />
      </header>

      {(clans.length > 0 || poetry.length > 0) && (
        <Part title="Clans and praises">
          {clans.map((clan) => (
            <section key={clan.id} className="mt-5">
              <h3 className="heritage-display break-after-avoid text-xl">{clanLabel(clan)}</h3>
              <p>
                {[
                  clan.totem && `Totem: ${clan.totem}`,
                  [clan.ancestral_village, clan.province].filter(Boolean).join(", "),
                  clan.surname_variants.length > 0 &&
                    `Also written ${clan.surname_variants.join(", ")}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {poetry.filter((item) => item.clan_profile_id === clan.id).map(praise)}
            </section>
          ))}
          {otherPraises.map(praise)}
        </Part>
      )}

      <Part title={`Our people (${people.length})`}>
        {generations.map((level) => (
          <section key={level} className="mt-5">
            <h3 className="break-after-avoid text-xs font-semibold uppercase tracking-[0.12em] text-primary">
              Generation {level + 1}
            </h3>
            <ul className="mt-2 columns-2 gap-8">
              {people
                .filter((person) => levelOf(person) === level)
                .map((person) => (
                  <li key={person.id} className="mb-3 break-inside-avoid leading-5">
                    <p className="font-semibold">{getPersonDisplayName(person)}</p>
                    {[
                      describeLifeDates(person) || (person.is_living ? "" : "Passed away"),
                      person.birth_place && `Birthplace: ${person.birth_place}`,
                      person.resting_place && `Resting place: ${person.resting_place}`,
                      person.maiden_surname && `Maiden surname: ${person.maiden_surname}`,
                      person.married_surname && `Married surname: ${person.married_surname}`,
                      clanNamesOf(person) && `Clan: ${clanNamesOf(person)}`,
                      person.praise_name && `Praise name: ${person.praise_name}`,
                      ...(
                        [
                          ["Parents", graph.parentsOf],
                          ["Partners", graph.partnersOf],
                          ["Children", graph.childrenOf],
                        ] as const
                      ).map(
                        ([label, of]) =>
                          of.has(person.id) && `${label}: ${names(of.get(person.id))}`,
                      ),
                    ]
                      .filter(Boolean)
                      .map((line) => (
                        <p key={String(line)} className="text-xs">
                          {line}
                        </p>
                      ))}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </Part>

      {inOrder.length > 0 && (
        <Part title="Family timeline">
          <ul className="mt-3">
            {inOrder.map((item) => (
              <li
                key={item.key}
                className="grid break-inside-avoid grid-cols-[8rem_minmax(0,1fr)] gap-4 border-b border-border py-2"
              >
                <span className="font-semibold">{item.date || "Date not known"}</span>
                <span className="min-w-0">
                  <span className="font-semibold">{item.title}</span>
                  {/* Births and passings come with a sentence that repeats their title. */}
                  {item.description && !/-(birth|death)$/.test(item.key) && (
                    <span className="block whitespace-pre-line">{item.description}</span>
                  )}
                  {(item.location || item.people.length > 0) && (
                    <span className="block text-xs">
                      {[
                        item.location,
                        item.people.map((person) => getPersonDisplayName(person)).join(", "),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Part>
      )}
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="heritage-display break-after-avoid border-b border-border pb-1 text-2xl">
        {title}
      </h2>
      {children}
    </section>
  );
}
