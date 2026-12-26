import {
  Background,
  BaseEdge,
  MiniMap,
  Panel,
  ReactFlow,
  Handle,
  Position,
  useNodesInitialized,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { memo, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  MapPin,
  Maximize2,
  Minus,
  PencilLine,
  Plus,
  UserRound,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PersonPortrait } from "@/components/person-portrait";
import {
  describeUnion,
  labelOf,
  noLookups,
  useHeritageLookups,
} from "@/hooks/use-heritage-lookups";
import {
  TREE_CARD_HEIGHT,
  TREE_CARD_WIDTH,
  arrangeFamilyTree,
  closeFamily,
  clanNamesOf,
  describeLifeDates,
  siblingsIn,
  type FamilyGraph,
  type FamilyUnion,
  type ParentLink,
  type Person,
  type TreeLine,
} from "@/lib/heritage-data";
import { cn } from "@/lib/utils";

const JUNCTION_SIZE = 28;
// Every card is the same size. Saying so up front keeps "Show whole tree" and search working
// after the cards change, because the canvas would otherwise wait to measure them again.
const cardSize = { width: TREE_CARD_WIDTH, height: TREE_CARD_HEIGHT };
const junctionSize = { width: JUNCTION_SIZE, height: JUNCTION_SIZE };

type MemberNode = Node<
  {
    person: Person;
    photoPath: string | null;
    connections: string;
    selected: boolean;
    /** Whether a search found this person. */
    found: boolean;
    /** Fades someone who is neither found nor close family of anyone found. */
    faded: boolean;
    editable: boolean;
    onOpen: (person: Person) => void;
    onEdit: (person: Person) => void;
  },
  "member"
>;

type JunctionNode = Node<
  {
    /** Who is joined and how, in words. */
    description: string;
    /** Shown above the mark when the partnership has ended or changed. */
    status: string;
  },
  "junction"
>;

/** Lines are drawn from the arrangement's own points, so these only tie them to a card. */
function HiddenHandles() {
  return (
    <>
      <Handle type="target" position={Position.Top} className="pointer-events-none !opacity-0" />
      <Handle type="source" position={Position.Bottom} className="pointer-events-none !opacity-0" />
    </>
  );
}

function count(total: number, one: string, many: string) {
  return total ? [`${total} ${total === 1 ? one : many}`] : [];
}

const MemberCard = memo(function MemberCard({ data }: NodeProps<MemberNode>) {
  const person = data.person;
  const lifeDates = describeLifeDates(person);
  return (
    <article
      className={cn(
        "pointer-events-auto flex flex-col rounded-2xl border bg-card shadow-lg shadow-primary/5 transition",
        data.found
          ? "border-primary bg-accent ring-4 ring-primary"
          : data.selected
            ? "border-primary ring-2 ring-primary/30"
            : "border-border",
        data.faded && "opacity-50",
      )}
      style={{ width: TREE_CARD_WIDTH, height: TREE_CARD_HEIGHT }}
      data-found={data.found || undefined}
    >
      <HiddenHandles />
      <button
        type="button"
        onClick={() => data.onOpen(person)}
        aria-label={`Open ${person.full_name}'s profile`}
        aria-pressed={data.selected}
        className="flex min-h-0 w-full flex-1 cursor-pointer flex-col rounded-2xl p-4 text-left outline-hidden transition hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex items-center gap-3">
          <PersonPortrait name={person.full_name} photoPath={data.photoPath} className="size-12" />
          <span className="min-w-0 flex-1">
            <span
              className="line-clamp-2 text-[15px] font-semibold leading-5 wrap-anywhere text-foreground"
              title={person.full_name}
            >
              {person.full_name}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {clanNamesOf(person) || "A branch in your story"}
            </span>
          </span>
        </span>
        <span className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarDays className="size-3.5 shrink-0 text-primary" />
          <span className="truncate">{lifeDates || "Dates not added yet"}</span>
        </span>
        {person.birth_place && (
          <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0 text-primary" />
            <span className="truncate">{person.birth_place}</span>
          </span>
        )}
        <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
          <UsersRound className="size-3.5 shrink-0 text-primary" />
          <span className="truncate">{data.connections || "No connections yet"}</span>
        </span>
      </button>
      <div className="flex gap-1.5 border-t border-border px-2 py-2">
        <Button
          variant="secondary"
          size="sm"
          className="h-10 min-w-0 flex-1 gap-1.5 rounded-xl px-2 text-xs"
          aria-label={`View ${person.full_name}'s full profile`}
          onClick={() => data.onOpen(person)}
        >
          <UserRound className="size-3.5" /> View profile
        </Button>
        {data.editable && (
          <Button
            variant="ghost"
            size="sm"
            className="h-10 gap-1.5 rounded-xl px-2.5 text-xs"
            aria-label={`Edit ${person.full_name}`}
            onClick={() => data.onEdit(person)}
          >
            <PencilLine className="size-3.5" /> Edit
          </Button>
        )}
      </div>
    </article>
  );
});

/** Where two partners meet and their own children branch down. */
const UnionMark = memo(function UnionMark({ data }: NodeProps<JunctionNode>) {
  return (
    <div
      role="img"
      aria-label={data.description}
      title={data.description}
      className={cn(
        "relative rounded-full border-4",
        data.status ? "border-primary bg-card" : "border-card bg-primary ring-2 ring-primary",
      )}
      style={{ width: JUNCTION_SIZE, height: JUNCTION_SIZE }}
    >
      <HiddenHandles />
      {data.status && (
        <span className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-secondary px-1.5 py-0.5 text-[11px] font-semibold text-secondary-foreground">
          {data.status}
        </span>
      )}
    </div>
  );
});

const nodeTypes = { member: MemberCard, junction: UnionMark };

type FamilyLine = Edge<Pick<TreeLine, "points">, "family">;

/** Joins the points with straight lines and softly rounded corners. */
function pathThrough(points: TreeLine["points"]) {
  const [first, ...rest] = points.filter(
    (point, index) => point.x !== points[index - 1]?.x || point.y !== points[index - 1]?.y,
  );
  if (!first) return "";
  let path = `M ${first.x} ${first.y}`;
  let from = first;
  rest.forEach((corner, index) => {
    const next = rest[index + 1];
    const before = Math.hypot(corner.x - from.x, corner.y - from.y);
    const after = next ? Math.hypot(next.x - corner.x, next.y - corner.y) : 0;
    const radius = Math.min(10, before / 2, after / 2);
    if (!next || !radius) path += ` L ${corner.x} ${corner.y}`;
    else {
      const towards = (point: typeof corner, distance: number) =>
        `${corner.x + ((point.x - corner.x) * radius) / distance} ${corner.y + ((point.y - corner.y) * radius) / distance}`;
      path += ` L ${towards(from, before)} Q ${corner.x} ${corner.y} ${towards(next, after)}`;
    }
    from = corner;
  });
  return path;
}

const edgeTypes = {
  family: memo(function FamilyEdge({ id, data, style }: EdgeProps<FamilyLine>) {
    return <BaseEdge id={id} path={pathThrough(data?.points ?? [])} style={style ?? {}} />;
  }),
};
const lineStyles: Record<TreeLine["kind"], React.CSSProperties> = {
  child: { stroke: "var(--color-primary)", strokeWidth: 2.5 },
  partner: { stroke: "var(--color-accent-foreground)", strokeWidth: 2.5, strokeDasharray: "7 5" },
  apart: { stroke: "var(--color-accent-foreground)", strokeWidth: 2.5, strokeDasharray: "2 6" },
};

// Never shrink the cards below half size: on a phone a large family is explored by dragging.
const fitOptions = { padding: 0.18, minZoom: 0.5 };

const glide = (duration: number) =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : duration;

/**
 * Brings the people a search found to the middle. Without a search it shows the person the tree was
 * opened on, or else the whole family, and the whole family again when somebody is added.
 */
function KeepInView({
  shape,
  found,
  openOn,
}: {
  shape: string;
  found: string;
  openOn: string | undefined;
}) {
  const { fitView } = useReactFlow();
  const ready = useNodesInitialized();
  const [opened] = useState({ shape, on: openOn });
  useEffect(() => {
    if (!ready) return;
    const people = found || (shape === opened.shape ? opened.on : "");
    void fitView(
      people
        ? {
            nodes: people.split(",").map((id) => ({ id })),
            padding: 0.2,
            minZoom: 0.35,
            maxZoom: 0.68,
            duration: glide(found ? 400 : 0),
          }
        : fitOptions,
    );
  }, [ready, shape, found, opened, fitView]);
  return null;
}

const controlClass = "size-11 rounded-xl bg-card shadow-md";

/** Large zoom buttons, plus one that brings every person into view however big the family is. */
function TreeControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  return (
    <Panel position="bottom-right" className="flex items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        className={controlClass}
        aria-label="Zoom out"
        onClick={() => void zoomOut({ duration: glide(200) })}
      >
        <Minus />
      </Button>
      <Button
        variant="outline"
        size="icon"
        className={controlClass}
        aria-label="Zoom in"
        onClick={() => void zoomIn({ duration: glide(200) })}
      >
        <Plus />
      </Button>
      <Button
        className="h-11 rounded-xl px-3 shadow-md"
        onClick={() => void fitView({ padding: 0.1, duration: glide(400) })}
      >
        <Maximize2 /> Show whole tree
      </Button>
    </Panel>
  );
}

function TreeLegend() {
  return (
    <Panel
      position="top-left"
      className="rounded-xl border border-border bg-card/95 px-3 py-2 text-[11px] leading-5 text-muted-foreground shadow-sm"
    >
      <span className="flex items-center gap-2">
        <span className="h-0.5 w-6 rounded-full bg-primary" /> Parent and child
      </span>
      <span className="flex items-center gap-2">
        <span className="flex w-6 items-center" aria-hidden>
          <span className="flex-1 border-t-2 border-dashed border-accent-foreground" />
          <span className="size-2.5 rounded-full bg-primary" />
          <span className="flex-1 border-t-2 border-dashed border-accent-foreground" />
        </span>{" "}
        Partners
      </span>
    </Panel>
  );
}

const buildEdges = (lines: TreeLine[]): FamilyLine[] =>
  lines.map((line) => ({
    id: line.id,
    type: "family",
    source: line.from,
    target: line.to,
    focusable: false,
    data: { points: line.points },
    style: lineStyles[line.kind],
  }));

const describeConnections = (graph: FamilyGraph, id: string) =>
  [
    ...count(graph.parentsOf.get(id)?.length ?? 0, "parent", "parents"),
    ...count(graph.partnersOf.get(id)?.length ?? 0, "partner", "partners"),
    ...count(graph.childrenOf.get(id)?.length ?? 0, "child", "children"),
    ...count(siblingsIn(graph, id).length, "sibling", "siblings"),
  ].join(" · ");

export function FamilyTree({
  people,
  parentLinks,
  unions,
  photoPaths,
  selectedPersonId,
  foundIds,
  openOnId,
  editable,
  onOpenPerson,
  onEditPerson,
}: {
  people: Person[];
  parentLinks: ParentLink[];
  unions: FamilyUnion[];
  photoPaths: Record<string, string>;
  selectedPersonId?: string;
  /** The people a search found; everyone else stays on the tree. */
  foundIds: string[];
  /** Whom to show first, instead of the whole family. */
  openOnId?: string | undefined;
  editable: boolean;
  onOpenPerson: (person: Person) => void;
  onEditPerson: (person: Person) => void;
}) {
  const { data: lookups = noLookups } = useHeritageLookups();
  // Everything here depends only on the family itself, so searching never arranges it again.
  const tree = useMemo(() => {
    const { positions, junctions, lines, graph } = arrangeFamilyTree(people, parentLinks, unions);
    return {
      positions,
      junctions,
      graph,
      edges: buildEdges(lines),
      connections: new Map(people.map(({ id }) => [id, describeConnections(graph, id)])),
      shape: people.map((person) => person.id).join(",") + lines.map((line) => line.id).join(","),
    };
  }, [people, parentLinks, unions]);
  const junctionNodes = useMemo(() => {
    const nameOf = new Map(people.map((person) => [person.id, person.full_name]));
    return tree.junctions.map((junction): JunctionNode => {
      const latest = junction.unions.at(-1);
      return {
        id: junction.id,
        type: "junction",
        position: { x: junction.x - JUNCTION_SIZE / 2, y: junction.y - JUNCTION_SIZE / 2 },
        measured: junctionSize,
        focusable: false,
        data: {
          description: `${junction.partners.map((id) => nameOf.get(id)).join(" and ")}: ${junction.unions
            .map((union) => describeUnion(union, lookups))
            .join("; ")}`,
          status:
            latest && latest.status_code !== "current"
              ? labelOf(lookups.union_statuses, latest.status_code)
              : "",
        },
      };
    });
  }, [people, tree, lookups]);

  const found = new Set(foundIds);
  const near = new Set(foundIds.flatMap((id) => closeFamily(tree.graph, id)));
  const memberNodes = people.map((person): MemberNode => ({
    id: person.id,
    type: "member",
    position: tree.positions.get(person.id) ?? { x: 0, y: 0 },
    measured: cardSize,
    data: {
      person,
      photoPath: photoPaths[person.id] ?? null,
      connections: tree.connections.get(person.id) ?? "",
      selected: person.id === selectedPersonId,
      found: found.has(person.id),
      faded: found.size > 0 && !near.has(person.id),
      editable,
      onOpen: onOpenPerson,
      onEdit: onEditPerson,
    },
  }));

  return (
    <div className="relative h-[min(540px,72svh)] overflow-hidden rounded-2xl border border-border bg-background sm:h-[660px]">
      <ReactFlow
        nodes={[...junctionNodes, ...memberNodes]}
        edges={tree.edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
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
        <KeepInView shape={tree.shape} found={foundIds.join(",")} openOn={openOnId} />
        <Background color="var(--color-border)" gap={24} size={1} />
        <TreeLegend />
        <TreeControls />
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
