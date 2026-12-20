import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  Handle,
  Position,
  useNodesInitialized,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect } from "react";
import { CalendarDays, MapPin, PencilLine, UsersRound } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { PersonPortrait } from "@/components/person-portrait";
import { arrangeFamilyTree, describeLifeDates, getRelatives } from "@/lib/heritage-data";
import { cn } from "@/lib/utils";

type Person = Database["public"]["Tables"]["persons"]["Row"];
type Relationship = Database["public"]["Tables"]["relationships"]["Row"];

type MemberNode = Node<
  {
    person: Person;
    photoUrl: string | null;
    connections: string;
    selected: boolean;
    editable: boolean;
    onOpen: (person: Person) => void;
    onEdit: (person: Person) => void;
  },
  "member"
>;

const handleClass = "!size-2 !border-2 !border-card !bg-primary";
const sideHandleClass = "!size-1.5 !border-0 !bg-transparent";

function count(total: number, one: string, many: string) {
  return total ? [`${total} ${total === 1 ? one : many}`] : [];
}

function MemberCard({ data }: NodeProps<MemberNode>) {
  const person = data.person;
  const lifeDates = describeLifeDates(person.birth_date, person.death_date);
  const place = [person.home_village, person.town_city].filter(Boolean).join(", ");
  return (
    <article
      className={cn(
        "pointer-events-auto w-[220px] rounded-2xl border bg-card shadow-lg shadow-primary/5 transition",
        data.selected ? "border-primary ring-2 ring-primary/30" : "border-border",
      )}
    >
      <Handle id="top" type="target" position={Position.Top} className={handleClass} />
      <Handle id="left" type="target" position={Position.Left} className={sideHandleClass} />
      <button
        type="button"
        onClick={() => data.onOpen(person)}
        aria-label={`Open ${person.full_name}'s profile`}
        aria-pressed={data.selected}
        className="block w-full cursor-pointer rounded-2xl p-4 text-left outline-hidden transition hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex items-center gap-3">
          <PersonPortrait name={person.full_name} photoUrl={data.photoUrl} className="size-12" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-foreground">
              {person.full_name}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {person.clan_name || "A branch in your story"}
            </span>
          </span>
        </span>
        <span className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarDays className="size-3.5 shrink-0 text-primary" />
          <span className="truncate">{lifeDates || "Dates not added yet"}</span>
        </span>
        {place && (
          <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0 text-primary" />
            <span className="truncate">{place}</span>
          </span>
        )}
        <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
          <UsersRound className="size-3.5 shrink-0 text-primary" />
          <span className="truncate">{data.connections || "No connections yet"}</span>
        </span>
      </button>
      {data.editable && (
        <div className="px-2 pb-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-9 w-full justify-start gap-2 px-2 text-xs"
            onClick={() => data.onEdit(person)}
          >
            <PencilLine className="size-3.5" /> Edit this person
          </Button>
        </div>
      )}
      <Handle id="right" type="source" position={Position.Right} className={sideHandleClass} />
      <Handle id="bottom" type="source" position={Position.Bottom} className={handleClass} />
    </article>
  );
}

const nodeTypes = { member: MemberCard };
// Never shrink the cards below half size: on a phone a large family is explored by dragging.
const fitOptions = { padding: 0.18, minZoom: 0.5 };

/** Brings the whole family into view once the cards are measured, and again when the family changes. */
function FitToFamily({ shape }: { shape: string }) {
  const { fitView } = useReactFlow();
  const ready = useNodesInitialized();
  useEffect(() => {
    if (ready) void fitView(fitOptions);
  }, [ready, shape, fitView]);
  return null;
}

function buildEdges(
  people: Person[],
  relationships: Relationship[],
  positions: Map<string, { x: number; y: number }>,
) {
  const drawn = new Set<string>();
  return relationships.flatMap((relationship): Edge[] => {
    const type = relationship.relationship_type;
    const first = relationship.person_id;
    const second = relationship.related_person_id;
    if (first === second || !positions.has(first) || !positions.has(second)) return [];
    if (type === "parent" || type === "child") {
      const source = type === "child" ? second : first;
      const target = type === "child" ? first : second;
      const key = `parent:${source}:${target}`;
      if (drawn.has(key)) return [];
      drawn.add(key);
      return [
        {
          id: relationship.id,
          source,
          target,
          sourceHandle: "bottom",
          targetHandle: "top",
          type: "smoothstep",
          style: { stroke: "var(--color-primary)", strokeWidth: 2 },
        },
      ];
    }
    if (type !== "spouse" && type !== "sibling") return [];
    const key = `${type}:${[first, second].sort().join(":")}`;
    if (drawn.has(key)) return [];
    drawn.add(key);
    if (type === "sibling") {
      // Brothers and sisters already hang from the same parents; only draw the line without one.
      const sharesParent = getRelatives(first, people, relationships).parents.some((parent) =>
        getRelatives(second, people, relationships).parents.some((other) => other.id === parent.id),
      );
      if (sharesParent) return [];
    }
    const leftFirst = (positions.get(first)?.x ?? 0) <= (positions.get(second)?.x ?? 0);
    return [
      {
        id: relationship.id,
        source: leftFirst ? first : second,
        target: leftFirst ? second : first,
        sourceHandle: "right",
        targetHandle: "left",
        type: "straight",
        label: type === "spouse" ? "partners" : "siblings",
        labelStyle: { fontSize: 10, fill: "var(--color-muted-foreground)" },
        labelBgStyle: { fill: "var(--color-background)" },
        style: {
          stroke: "var(--color-accent-foreground)",
          strokeWidth: 2,
          strokeDasharray: type === "spouse" ? "5 5" : "2 5",
        },
      },
    ];
  });
}

export function FamilyTree({
  people,
  relationships,
  photoUrls,
  selectedPersonId,
  editable,
  onOpenPerson,
  onEditPerson,
}: {
  people: Person[];
  relationships: Relationship[];
  photoUrls: Record<string, string>;
  selectedPersonId?: string;
  editable: boolean;
  onOpenPerson: (person: Person) => void;
  onEditPerson: (person: Person) => void;
}) {
  const { positions } = arrangeFamilyTree(people, relationships);
  const nodes: MemberNode[] = people.map((person) => {
    const relatives = getRelatives(person.id, people, relationships);
    return {
      id: person.id,
      type: "member",
      position: positions.get(person.id) ?? { x: 0, y: 0 },
      initialWidth: 220,
      initialHeight: editable ? 215 : 170,
      data: {
        person,
        photoUrl: photoUrls[person.id] ?? null,
        connections: [
          ...count(relatives.parents.length, "parent", "parents"),
          ...count(relatives.partners.length, "partner", "partners"),
          ...count(relatives.children.length, "child", "children"),
          ...count(relatives.siblings.length, "sibling", "siblings"),
        ].join(" · "),
        selected: person.id === selectedPersonId,
        editable,
        onOpen: onOpenPerson,
        onEdit: onEditPerson,
      },
    };
  });
  const edges = buildEdges(people, relationships, positions);
  const shape = `${people.map((person) => person.id).join(",")}|${edges.length}|${editable}`;

  return (
    <div className="relative h-[540px] overflow-hidden rounded-2xl border border-border bg-background sm:h-[660px]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={fitOptions}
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
        <FitToFamily shape={shape} />
        <Background color="var(--color-border)" gap={24} size={1} />
        <Controls showInteractive={false} position="bottom-right" />
        <MiniMap
          pannable
          zoomable
          position="bottom-left"
          className="!hidden !border !border-border !bg-card sm:!block"
        />
      </ReactFlow>
    </div>
  );
}
