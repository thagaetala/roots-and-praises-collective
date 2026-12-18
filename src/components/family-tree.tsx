import {
  Background,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  Handle,
  Position,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { CalendarDays, MapPin, PencilLine, UserRound } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";

type Person = Database["public"]["Tables"]["persons"]["Row"];
type Relationship = Database["public"]["Tables"]["relationships"]["Row"];

type MemberNode = Node<
  {
    person: Person;
    editable: boolean;
    onEdit: (person: Person) => void;
  },
  "member"
>;

function MemberCard({ data }: NodeProps<MemberNode>) {
  const person = data.person;
  const lifespan = [person.birth_date?.slice(0, 4), person.death_date?.slice(0, 4)]
    .filter(Boolean)
    .join(" — ");
  const place = [person.home_village, person.town_city].filter(Boolean).join(", ");
  return (
    <article className="w-[210px] rounded-2xl border border-border bg-card p-4 shadow-lg shadow-primary/5">
      <Handle
        type="target"
        position={Position.Top}
        className="!size-2 !border-2 !border-card !bg-primary"
      />
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground">
          <UserRound className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <h3 className="truncate text-sm font-semibold text-foreground">{person.full_name}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {person.clan_name || "A branch in your story"}
          </p>
        </div>
      </div>
      {lifespan && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarDays className="size-3.5 text-primary" /> {lifespan}
        </p>
      )}
      {place && (
        <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
          <MapPin className="size-3.5 shrink-0 text-primary" /> {place}
        </p>
      )}
      {data.editable && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-3 h-8 w-full justify-start gap-2 px-2 text-xs"
          onClick={() => data.onEdit(person)}
        >
          <PencilLine className="size-3.5" /> Edit this person
        </Button>
      )}
      <Handle
        type="source"
        position={Position.Bottom}
        className="!size-2 !border-2 !border-card !bg-primary"
      />
    </article>
  );
}

const nodeTypes = { member: MemberCard };

function arrangeGenerations(people: Person[], relationships: Relationship[]) {
  const levels = new Map(people.map((person) => [person.id, 0]));
  const parents = relationships.flatMap((relationship) => {
    if (relationship.relationship_type === "parent")
      return [[relationship.person_id, relationship.related_person_id] as const];
    if (relationship.relationship_type === "child")
      return [[relationship.related_person_id, relationship.person_id] as const];
    return [];
  });

  for (let pass = 0; pass < people.length; pass += 1) {
    let changed = false;
    for (const [parentId, childId] of parents) {
      const parentLevel = levels.get(parentId);
      const childLevel = levels.get(childId);
      if (
        parentLevel !== undefined &&
        childLevel !== undefined &&
        childLevel <= parentLevel &&
        parentLevel < people.length - 1
      ) {
        levels.set(childId, parentLevel + 1);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const grouped = new Map<number, Person[]>();
  for (const person of people) {
    const level = levels.get(person.id) ?? 0;
    const group = grouped.get(level) ?? [];
    group.push(person);
    grouped.set(level, group);
  }

  const nodes: MemberNode[] = [];
  for (const [level, group] of grouped) {
    group.forEach((person, index) => {
      nodes.push({
        id: person.id,
        type: "member",
        position: { x: index * 250 + (level % 2) * 55, y: level * 210 },
        data: { person, editable: false, onEdit: () => undefined },
      });
    });
  }

  const edges: Edge[] = relationships.flatMap((relationship) => {
    const source =
      relationship.relationship_type === "child"
        ? relationship.related_person_id
        : relationship.person_id;
    const target =
      relationship.relationship_type === "child"
        ? relationship.person_id
        : relationship.related_person_id;
    const isSpouse = relationship.relationship_type === "spouse";
    const isParentLink =
      relationship.relationship_type === "parent" || relationship.relationship_type === "child";
    if (!isParentLink && !isSpouse) return [];
    return [
      {
        id: relationship.id,
        source,
        target,
        ...(isSpouse ? { label: "spouse" } : {}),
        type: "smoothstep" as const,
        animated: false,
        style: {
          stroke: isSpouse ? "var(--color-accent-foreground)" : "var(--color-primary)",
          strokeWidth: 2,
          ...(isSpouse ? { strokeDasharray: "5 5" } : {}),
        },
      },
    ];
  });
  return { nodes, edges };
}

export function FamilyTree({
  people,
  relationships,
  editable,
  onEditPerson,
}: {
  people: Person[];
  relationships: Relationship[];
  editable: boolean;
  onEditPerson: (person: Person) => void;
}) {
  const { nodes: arrangedNodes, edges } = arrangeGenerations(people, relationships);
  const nodes = arrangedNodes.map((node) => ({
    ...node,
    data: { person: node.data.person, editable, onEdit: onEditPerson },
  }));

  return (
    <div className="relative h-[500px] overflow-hidden rounded-2xl border border-border bg-background sm:h-[620px]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.18 }}
        minZoom={0.18}
        maxZoom={1.6}
        zoomOnScroll
        zoomOnPinch
        panOnScroll={false}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="var(--color-border)" gap={24} size={1} />
        <Controls showInteractive={false} position="bottom-right" />
        <MiniMap
          pannable
          zoomable
          position="bottom-left"
          className="!hidden !border !border-border !bg-card sm:!block"
        />
        <Panel
          position="top-left"
          className="!m-3 rounded-lg border border-border bg-card/90 px-3 py-2 text-xs text-muted-foreground shadow-sm backdrop-blur"
        >
          Pinch to zoom · drag to explore
        </Panel>
      </ReactFlow>
    </div>
  );
}
