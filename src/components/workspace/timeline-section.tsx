import { CalendarDays, Clock3, MapPin, Plus } from "lucide-react";
import { PersonChips } from "@/components/person-chips";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeading } from "@/components/workspace/shared";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { buildTimeline } from "@/lib/heritage-data";

export function TimelineSection({
  data,
  editable,
  onAdd,
  onOpenPerson,
}: {
  data: FamilyWorkspace;
  editable: boolean;
  onAdd: () => void;
  onOpenPerson: (personId: string) => void;
}) {
  const timeline = buildTimeline(data);
  return (
    <section>
      <PageHeading
        eyebrow="LIFE, AS YOUR FAMILY REMEMBERS IT"
        title="Family timeline"
        description="Births and remembrance dates come from the family tree. Add the moves, celebrations and milestones that connect them."
        icon={<CalendarDays className="size-5" />}
      >
        {editable && (
          <Button className="h-11 rounded-xl shadow-none" onClick={onAdd}>
            <Plus /> Add a memory
          </Button>
        )}
      </PageHeading>
      {timeline.length ? (
        <div className="relative ml-3 max-w-4xl border-l border-border pl-7 sm:ml-6 sm:pl-10">
          {timeline.map((item) => (
            <article key={item.key} className="relative wrap-anywhere pb-9 last:pb-0">
              <span className="absolute -left-[34px] top-1 grid size-5 place-items-center rounded-full border-4 border-background bg-primary sm:-left-[47px]" />
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                {item.date || "Date not known"} · {item.kind}
              </p>
              <h2 className="heritage-display mt-2 text-2xl">{item.title}</h2>
              {item.description && (
                <p className="mt-2 max-w-2xl leading-7 text-muted-foreground">{item.description}</p>
              )}
              {item.location && (
                <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="size-4" />
                  {item.location}
                </p>
              )}
              <PersonChips
                label="Who was part of it"
                people={item.people}
                photoPaths={data.personPhotos}
                onOpenPerson={onOpenPerson}
              />
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Clock3 />}
          title="The years will find their place here."
          copy="Births and remembrance dates are gathered automatically. Add a milestone or a move when you’re ready."
          action={
            editable ? (
              <Button onClick={onAdd}>
                <Plus /> Add the first memory
              </Button>
            ) : undefined
          }
        />
      )}
      <p className="mt-10 flex items-center gap-2 text-xs leading-5 text-muted-foreground">
        <CalendarDays className="size-3.5 shrink-0" /> Birth and remembrance dates follow each
        family member's saved details; you can update them in the family tree.
      </p>
    </section>
  );
}
