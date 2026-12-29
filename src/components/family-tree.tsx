import { getPersonDisplayName } from "@/lib/heritage-data";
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
import { LocateFixed, Maximize2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { YouBadge } from "@/components/my-place";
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
  describeLifeYears,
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
    selected: boolean;
    /** Whether this is the signed-in person's own card. */
    isMe: boolean;
    /** Whether a search found this person. */
    found: boolean;
    /** Fades someone who is neither found nor close family of anyone found. */
    faded: boolean;
    onOpen: (person: Person) => void;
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
      <Handle
        id="left"
        type="target"
        position={Position.Left}
        className="pointer-events-none !opacity-0"
      />
      <Handle
        id="right"
        type="source"
        position={Position.Right}
        className="pointer-events-none !opacity-0"
      />
    </>
  );
}

const MemberCard = memo(function MemberCard({ data }: NodeProps<MemberNode>) {
  const person = data.person;
  const years = describeLifeYears(person);
  return (
    <article
      className={cn(
        "pointer-events-auto relative flex rounded-2xl border bg-card shadow-lg shadow-primary/5 transition",
        data.found
          ? "border-primary bg-accent ring-4 ring-primary"
          : data.selected
            ? "border-primary ring-2 ring-primary"
            : data.isMe
              ? "border-2 border-accent-foreground/70"
              : "border-border",
        data.faded && "opacity-50",
      )}
      style={{ width: TREE_CARD_WIDTH, height: TREE_CARD_HEIGHT }}
      data-found={data.found || undefined}
    >
      <HiddenHandles />
      {data.isMe && (
        <YouBadge className="pointer-events-none absolute -top-2.5 right-2 z-10 border border-card" />
      )}
      <button
        type="button"
        onClick={() => data.onOpen(person)}
        aria-label={`Open ${getPersonDisplayName(person)}'s profile${data.isMe ? " (you)" : ""}`}
        aria-pressed={data.selected}
        className="flex min-h-0 w-full cursor-pointer items-center gap-2 rounded-2xl p-2.5 text-left outline-hidden transition hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <PersonPortrait
          name={getPersonDisplayName(person)}
          photoPath={data.photoPath}
          className="size-9 shrink-0"
        />
        <span className="min-w-0 flex-1">
          <span
            className="line-clamp-2 text-[13px] font-semibold leading-4 wrap-anywhere text-foreground"
            title={getPersonDisplayName(person)}
          >
            {getPersonDisplayName(person)}
          </span>
          {years && <span className="mt-1 block text-[11px] text-muted-foreground">{years}</span>}
        </span>
      </button>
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

// Room for the legend above and the buttons below, so neither covers a card.
const wholeTree = { padding: { x: "16px", top: "60px", bottom: "72px" } } as const;
// Never shrink the cards below half size: on a phone a large family is explored by dragging.
const fitOptions = { ...wholeTree, minZoom: 0.5 };

// Close enough to read the names around the person in the middle.
const aroundPerson = { padding: "20%", minZoom: 0.35, maxZoom: 0.68 } as const;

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
            ...aroundPerson,
            duration: glide(found ? 400 : 0),
          }
        : fitOptions,
    );
  }, [ready, shape, found, opened, fitView]);
  return null;
}

const controlClass = "size-9 rounded-xl bg-card shadow-md sm:size-11";

/** Compact phone controls, with full labels and larger buttons on wider screens. */
function TreeControls({ myPersonId }: { myPersonId: string | undefined }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  return (
    <Panel position="bottom-right" className="flex items-center gap-1 sm:gap-2">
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
      {myPersonId && (
        <Button
          variant="outline"
          className="h-9 w-9 gap-2 rounded-xl bg-card px-0 shadow-md sm:h-11 sm:w-11 lg:w-auto lg:px-3"
          aria-label="Centre on me"
          title="Centre on me"
          onClick={() =>
            void fitView({ nodes: [{ id: myPersonId }], ...aroundPerson, duration: glide(400) })
          }
        >
          <LocateFixed />
          <span className="hidden lg:inline">Centre on me</span>
        </Button>
      )}
      <Button
        aria-label="Show whole tree"
        className="h-9 gap-1.5 rounded-xl px-2.5 text-xs shadow-md sm:h-11 sm:gap-2 sm:px-3 sm:text-sm"
        onClick={() => void fitView({ ...wholeTree, duration: glide(400) })}
      >
        <Maximize2 className="size-4" />
        <span className="sm:hidden">Fit</span>
        <span className="hidden sm:inline">Show whole tree</span>
      </Button>
    </Panel>
  );
}

function TreeLegend() {
  return (
    <Panel
      position="top-left"
      className="flex items-center gap-3 rounded-full border border-border bg-card/95 px-2.5 py-1 text-[10px] leading-4 text-muted-foreground shadow-sm sm:block sm:rounded-xl sm:px-3 sm:py-2 sm:text-[11px] sm:leading-5"
    >
      <span className="flex items-center gap-2">
        <span className="h-0.5 w-3 rounded-full bg-primary sm:w-6" />
        <span className="sm:hidden">Parent/child</span>
        <span className="hidden sm:inline">Parent and child</span>
      </span>
      <span className="flex items-center gap-2">
        <span className="flex w-3 items-center sm:w-6" aria-hidden>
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

export function FamilyTree({
  people,
  parentLinks,
  unions,
  photoPaths,
  selectedPersonId,
  foundIds,
  openOnId,
  myPersonId,
  onOpenPerson,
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
  /** The signed-in person's own card, when they are on the tree. */
  myPersonId?: string | undefined;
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
      shape: people.map((person) => person.id).join(",") + lines.map((line) => line.id).join(","),
    };
  }, [people, parentLinks, unions]);
  const junctionNodes = useMemo(() => {
    const nameOf = new Map(people.map((person) => [person.id, getPersonDisplayName(person)]));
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
    initialWidth: TREE_CARD_WIDTH,
    initialHeight: TREE_CARD_HEIGHT,
    measured: cardSize,
    data: {
      person,
      photoPath: photoPaths[person.id] ?? null,
      selected: person.id === selectedPersonId,
      isMe: person.id === myPersonId,
      found: found.has(person.id),
      faded: found.size > 0 && !near.has(person.id),
      onOpen: onOpenPerson,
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
        <TreeControls myPersonId={myPersonId} />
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
