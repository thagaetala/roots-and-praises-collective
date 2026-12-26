import { describe, expect, it } from "vitest";
import {
  TREE_CARD_HEIGHT,
  TREE_CARD_WIDTH,
  TREE_COLUMN_WIDTH,
  arrangeFamilyTree,
  bestConnected,
  buildFamilyGraph,
  changeFamilySearch,
  changeTreeSearch,
  closeFamily,
  findByName,
  focusFamily,
  treeViewFor,
  type ParentLink,
} from "@/lib/heritage-data";

const union = (id: string, ...partners: string[]) => ({
  id,
  union_partners: partners.map((person_id) => ({ person_id })),
});
const childrenOf = (parents: string[], children: string[], union_id?: string): ParentLink[] =>
  children.flatMap((child_person_id) =>
    parents.map((parent_person_id) => ({
      parent_person_id,
      child_person_id,
      ...(union_id ? { union_id } : {}),
    })),
  );
type Family = {
  links: ParentLink[];
  unions: ReturnType<typeof union>[];
  others?: string[];
};
const arrange = ({ links, unions, others = [] }: Family) => {
  const ids = new Set([
    ...others,
    ...unions.flatMap((item) => item.union_partners.map((partner) => partner.person_id)),
    ...links.flatMap((link) => [link.parent_person_id, link.child_person_id]),
  ]);
  return arrangeFamilyTree(
    [...ids].map((id) => ({ id })),
    links,
    unions,
  );
};
type Tree = ReturnType<typeof arrange>;
type Point = { x: number; y: number };

const segmentsOf = (tree: Tree) =>
  tree.lines.flatMap((line) =>
    line.points.slice(1).map((end, index) => ({ line, start: line.points[index] as Point, end })),
  );
const span = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)] as const;

/** Every place a line runs through somebody's card. */
function linesThroughCards(tree: Tree) {
  const cards = [...tree.positions];
  return segmentsOf(tree).flatMap(({ line, start, end }) => {
    const [left, right] = span(start.x, end.x);
    const [top, bottom] = span(start.y, end.y);
    return cards
      .filter(
        ([, card]) =>
          right > card.x &&
          left < card.x + TREE_CARD_WIDTH &&
          bottom > card.y &&
          top < card.y + TREE_CARD_HEIGHT,
      )
      .map(([id]) => `${line.id} through ${id}`);
  });
}

/** Every place where lines of two different families cross or lie on top of each other. */
function crossings(tree: Tree) {
  const segments = segmentsOf(tree);
  const upright = segments.filter(({ start, end }) => start.x === end.x);
  const level = segments.filter(({ start, end }) => start.y === end.y);
  const together = level.flatMap((a, index) =>
    level
      .slice(index + 1)
      .filter((b) => {
        const [left, right] = span(a.start.x, a.end.x);
        const [from, to] = span(b.start.x, b.end.x);
        return a.line.from !== b.line.from && a.start.y === b.start.y && left < to && from < right;
      })
      .map((b) => `${a.line.id} = ${b.line.id}`),
  );
  const across = upright.flatMap((a) =>
    level
      .filter((b) => {
        if (a.line.from === b.line.from || a.line.to === b.line.to) return false;
        const [left, right] = span(b.start.x, b.end.x);
        const [top, bottom] = span(a.start.y, a.end.y);
        return a.start.x > left && a.start.x < right && b.start.y > top && b.start.y < bottom;
      })
      .map((b) => `${a.line.id} × ${b.line.id}`),
  );
  return [...across, ...together];
}
const overlappingCards = ({ positions }: Tree) => {
  const spots = [...positions.values()];
  return spots.flatMap((a, index) =>
    spots
      .slice(index + 1)
      .filter((b) => a.y === b.y && Math.abs(a.x - b.x) < TREE_COLUMN_WIDTH - 0.001),
  );
};
const centreOf = (tree: Tree, id: string) =>
  (tree.positions.get(id)?.x ?? Number.NaN) + TREE_CARD_WIDTH / 2;
const middleOf = (tree: Tree, ids: string[]) =>
  ids.reduce((sum, id) => sum + centreOf(tree, id), 0) / ids.length;

describe("partnerships on the tree", () => {
  const family: Family = {
    unions: [union("first", "thabo", "dineo"), union("second", "thabo", "sara")],
    links: [
      ...childrenOf(["thabo", "dineo"], ["d1", "d2"]),
      ...childrenOf(["thabo", "sara"], ["s1", "s2", "s3"]),
    ],
  };

  it("branches half-siblings from their own parents' partnership, without crossing lines", () => {
    const tree = arrange(family);
    const [first, second] = tree.junctions;
    const sources = (child: string) =>
      tree.lines.filter((line) => line.to === child).map((line) => line.from);
    expect(sources("d1")).toEqual(["union:first"]);
    expect(sources("s3")).toEqual(["union:second"]);
    // Each partnership sits between its two partners, with him in the middle.
    expect(first?.x).toBe(middleOf(tree, ["thabo", "dineo"]));
    expect(second?.x).toBe(middleOf(tree, ["thabo", "sara"]));
    expect(crossings(tree)).toEqual([]);
    expect(linesThroughCards(tree)).toEqual([]);
    expect(overlappingCards(tree)).toEqual([]);
  });

  it("keeps brothers and sisters together when one of them marries into another family", () => {
    const tree = arrange({
      unions: [...family.unions, union("third", "thabo", "nomsa"), union("d1-wed", "d1", "anna")],
      links: [
        ...family.links,
        ...childrenOf(["thabo", "nomsa"], ["n1"]),
        ...childrenOf(["joseph"], ["anna"]),
      ],
    });
    const row = ["d1", "d2", "s1", "s2", "s3", "n1", "anna"].sort(
      (a, b) => centreOf(tree, a) - centreOf(tree, b),
    );
    expect(Math.abs(row.indexOf("d1") - row.indexOf("d2"))).toBe(1);
    // Only the line to Anna, who comes from another family, may pass the half-siblings' lines.
    expect(crossings(tree).filter((crossing) => !crossing.includes("joseph>anna"))).toEqual([]);
    expect(linesThroughCards(tree)).toEqual([]);
  });

  it("centres children beneath the partnership they belong to", () => {
    const tree = arrange({
      unions: [union("u", "a", "b")],
      links: childrenOf(["a", "b"], ["one", "two", "three"]),
    });
    expect(middleOf(tree, ["one", "two", "three"])).toBeCloseTo(tree.junctions[0]?.x ?? 0);
  });

  it.each([3, 4, 6])("keeps %i marriages and their children clear of each other", (total) => {
    const wives = Array.from({ length: total }, (_, index) => `wife-${index}`);
    const tree = arrange({
      unions: wives.map((wife) => union(`u-${wife}`, "husband", wife)),
      links: wives.flatMap((wife) =>
        childrenOf(["husband", wife], [`${wife}-son`, `${wife}-daughter`]),
      ),
    });
    expect(new Set(tree.junctions.map((junction) => junction.x)).size).toBe(total);
    expect(crossings(tree)).toEqual([]);
    expect(linesThroughCards(tree)).toEqual([]);
  });

  it.each([
    { sizes: [1, 1, 7], side: "right" },
    { sizes: [7, 1, 1], side: "left" },
  ])("keeps cousins' lines apart when the largest family is on the $side", ({ sizes }) => {
    const siblings = sizes.map((_, index) => `sibling-${index}`);
    const tree = arrange({
      unions: [],
      links: [
        ...childrenOf(["gogo"], siblings),
        ...sizes.flatMap((size, index) =>
          childrenOf(
            [`sibling-${index}`],
            Array.from({ length: size }, (_, child) => `cousin-${index}-${child}`),
          ),
        ),
      ],
    });
    expect(crossings(tree)).toEqual([]);
  });

  it("follows the partnership named on a link when only one parent is recorded", () => {
    const tree = arrange({
      unions: [union("first", "thabo", "dineo"), union("second", "thabo", "sara")],
      links: [...childrenOf(["thabo"], ["named"], "second"), ...childrenOf(["thabo"], ["alone"])],
    });
    const source = (child: string) => tree.lines.find((line) => line.to === child)?.from;
    expect(source("named")).toBe("union:second");
    expect(source("alone")).toBe("thabo");
  });

  it("draws one mark when the same two people came together twice", () => {
    const tree = arrange({
      unions: [union("then", "a", "b"), union("again", "b", "a")],
      links: childrenOf(["a", "b"], ["c"], "again"),
    });
    expect(tree.junctions).toHaveLength(1);
    expect(tree.junctions[0]?.unions.map((item) => item.id)).toEqual(["then", "again"]);
    expect(tree.lines.find((line) => line.to === "c")?.from).toBe("union:then");
  });

  it("never lets a line run through a card in a large family joined by marriage", () => {
    // The same made-up family every time: some marry twice, some marry in with their own parents.
    let seed = 7;
    const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const large: Family = { unions: [], links: [] };
    let generation = ["root-0", "root-1", "root-2"];
    for (let level = 0; level < 5; level += 1) {
      const next: string[] = [];
      for (const person of generation) {
        const marriages = chance() < 0.25 ? 2 : 1;
        for (let index = 0; index < marriages; index += 1) {
          const partner = `${person}-p${index}`;
          large.unions.push(union(`u-${partner}`, person, partner));
          if (level > 0 && chance() < 0.4)
            large.links.push(
              ...childrenOf([`${partner}-mum`, `${partner}-dad`], [partner, `${partner}-sib`]),
            );
          const children = Array.from(
            { length: Math.floor(chance() * 4) },
            (_, n) => `${partner}-c${n}`,
          );
          large.links.push(...childrenOf([person, partner], children));
          next.push(...children);
        }
      }
      generation = next;
    }
    const tree = arrange(large);
    expect(tree.positions.size).toBeGreaterThan(150);
    expect(linesThroughCards(tree)).toEqual([]);
    expect(overlappingCards(tree)).toEqual([]);
  });

  it("gives partners from different generations a line that also stays clear of cards", () => {
    const tree = arrange({
      unions: [union("across", "gogo", "me")],
      links: [...childrenOf(["gogo"], ["mum", "uncle"]), ...childrenOf(["mum"], ["me", "sister"])],
    });
    expect(tree.lines.some((line) => line.kind === "apart")).toBe(true);
    expect(linesThroughCards(tree)).toEqual([]);
  });

  it("places the parents of someone who married in on the row above them", () => {
    const { levels } = arrange({
      unions: [union("u", "grandson", "bride")],
      links: [
        ...childrenOf(["gogo"], ["mum"]),
        ...childrenOf(["mum"], ["grandson"]),
        ...childrenOf(["brides-mum"], ["bride", "brides-sister"]),
        ...childrenOf(["grandson", "bride"], ["baby"]),
      ],
    });
    expect(levels.get("brides-mum")).toBe(1);
    expect(levels.get("bride")).toBe(2);
    expect(levels.get("brides-sister")).toBe(2);
    expect(levels.get("baby")).toBe(3);
  });
});

describe("Focus view", () => {
  const graph = buildFamilyGraph(
    ["gogo", "thabo", "dineo", "sara", "d1", "s1", "alone"].map((id) => ({ id })),
    [
      ...childrenOf(["gogo"], ["thabo"]),
      ...childrenOf(["thabo", "dineo"], ["d1"]),
      ...childrenOf(["thabo", "sara"], ["s1"]),
      ...childrenOf(["thabo"], ["alone"]),
    ],
    [union("first", "thabo", "dineo"), union("second", "thabo", "sara")],
  );

  it("sorts someone's children by the partnership they belong to", () => {
    const family = focusFamily(graph, "thabo");
    expect(family.parents).toEqual(["gogo"]);
    expect(family.unions.map(({ partners, children }) => [partners, children])).toEqual([
      [["dineo"], ["d1"]],
      [["sara"], ["s1"]],
    ]);
    expect(family.otherChildren).toEqual(["alone"]);
  });

  it("opens on the person with the most close family", () => {
    expect(bestConnected([{ id: "gogo" }, { id: "thabo" }, { id: "s1" }], graph)?.id).toBe("thabo");
    expect(bestConnected([], graph)).toBeUndefined();
  });

  it("opens in Focus view on a narrow screen until someone chooses otherwise", () => {
    expect(treeViewFor(undefined, true)).toBe("focus");
    expect(treeViewFor(undefined, false)).toBe("canvas");
    expect(treeViewFor("canvas", true)).toBe("canvas");
    expect(treeViewFor("focus", false)).toBe("focus");
  });

  it("keeps the search when the view changes and ends it when someone is chosen", () => {
    const start = { family: "f", personSearch: "Din" };
    expect(changeTreeSearch(start, { view: "canvas" })).toEqual({ ...start, treeView: "canvas" });
    expect(changeTreeSearch(start, { focus: "dineo" })).toEqual({ family: "f", focus: "dineo" });
    expect(changeFamilySearch({ family: "f", focus: "dineo", treeView: "focus" }, "g")).toEqual({
      family: "g",
      treeView: "focus",
    });
  });

  it("finds names however they are typed, and knows who stands close to them", () => {
    const people = [{ full_name: "Dineo Mokoena" }, { full_name: "Thabo" }];
    expect(findByName(people, " dineo ")).toEqual([people[0]]);
    expect(findByName(people, "  ")).toEqual([]);
    expect(closeFamily(graph, "thabo")).toEqual(
      expect.arrayContaining(["thabo", "gogo", "dineo", "sara", "d1", "s1", "alone"]),
    );
  });
});
