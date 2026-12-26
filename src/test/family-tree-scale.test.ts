// @vitest-environment node
import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import {
  TREE_CARD_HEIGHT,
  TREE_CARD_WIDTH,
  arrangeFamilyTree,
  getGenerationDepth,
  getRelatives,
  type ParentLink,
} from "@/lib/heritage-data";

type ScalePerson = { id: string; generation: number };
type ScaleUnion = { id: string; union_partners: { person_id: string }[] };

/** No randomness, wall-clock dates, real records, or database access. */
function syntheticFamily(size: number) {
  const width = size / 10;
  const people: ScalePerson[] = Array.from({ length: size }, (_, index) => ({
    id: `generation-${Math.floor(index / width)}-person-${index % width}`,
    generation: Math.floor(index / width),
  }));
  const at = (generation: number, slot: number) => {
    const person = people[generation * width + slot];
    if (!person) throw new Error("Invalid synthetic family slot");
    return person.id;
  };
  const links: ParentLink[] = [];
  const unions: ScaleUnion[] = [];
  for (let generation = 0; generation < 10; generation += 1) {
    // Each three-person group is one descendant and two unrelated, marrying-in spouses.
    // Ten people across ten generations can only be a chain; 100+ include two marriages.
    for (let hub = 0; hub < width; hub += 3) {
      for (const offset of [1, 2]) {
        if (hub + offset >= width) continue;
        unions.push({
          id: `union-${generation}-${hub}-${offset}`,
          union_partners: [at(generation, hub), at(generation, hub + offset)].map((person_id) => ({
            person_id,
          })),
        });
      }
      if (generation === 0) continue;
      const parent = at(generation - 1, hub);
      const offset = generation % 2 === 0 && hub + 2 < width ? 2 : 1;
      const spouse = hub + offset < width ? at(generation - 1, hub + offset) : null;
      const unionId = spouse ? `union-${generation - 1}-${hub}-${offset}` : null;
      for (const parent_person_id of spouse ? [parent, spouse] : [parent]) {
        links.push({
          id: `${parent_person_id}>${at(generation, hub)}`,
          parent_person_id,
          child_person_id: at(generation, hub),
          parentage_type_code: "biological",
          union_id: unionId,
        });
      }
    }
  }
  return { people, links, unions };
}

/** Warm once, then use a fixed five-run median to reduce isolated scheduling/GC noise. */
function benchmark<T>(work: () => T) {
  const samples: number[] = [];
  let result = work();
  for (let run = 0; run < 5; run += 1) {
    const start = performance.now();
    result = work();
    samples.push(performance.now() - start);
  }
  const medianMs = [...samples].sort((a, b) => a - b)[2];
  if (medianMs === undefined) throw new Error("Missing benchmark sample");
  return { result, medianMs };
}

function assertClearCards(tree: ReturnType<typeof arrangeFamilyTree>, size: number) {
  expect(tree.positions.size).toBe(size);
  const rows = new Map<number, number[]>();
  for (const { x, y } of tree.positions.values()) {
    expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
    rows.set(y, [...(rows.get(y) ?? []), x]);
  }
  expect(rows.size).toBe(10);
  const heights = [...rows.keys()].sort((a, b) => a - b);
  for (let row = 1; row < heights.length; row += 1)
    expect((heights[row] ?? 0) - (heights[row - 1] ?? 0)).toBeGreaterThanOrEqual(TREE_CARD_HEIGHT);
  for (const xs of rows.values()) {
    xs.sort((a, b) => a - b);
    for (let column = 1; column < xs.length; column += 1)
      expect((xs[column] ?? 0) - (xs[column - 1] ?? 0)).toBeGreaterThanOrEqual(TREE_CARD_WIDTH);
  }
  for (const line of tree.lines)
    for (const point of line.points)
      expect(Number.isFinite(point.x) && Number.isFinite(point.y)).toBe(true);
}

describe("ten-generation family tree scale (Node; median budget 200 ms per helper)", () => {
  it.each([10, 100, 500, 1_000])(
    "lays out %i people without overlapping cards or looping",
    (size) => {
      const family = syntheticFamily(size);
      expect(family.people).toHaveLength(size);
      expect(new Set(family.people.map(({ id }) => id)).size).toBe(size);
      expect(getGenerationDepth(family.people, family.links, family.unions)).toBe(9);
      if (size > 10) {
        const marriages = family.unions.filter((union) =>
          union.union_partners.some(({ person_id }) => person_id === family.people[0]?.id),
        );
        expect(marriages).toHaveLength(2);
      } else expect(family.unions).toHaveLength(0);
      const layout = benchmark(() => arrangeFamilyTree(family.people, family.links, family.unions));
      assertClearCards(layout.result, size);
      for (const person of family.people)
        expect(layout.result.levels.get(person.id)).toBe(person.generation);
      // Repeated output must be identical; timing itself is not claimed to be deterministic.
      const repeat = arrangeFamilyTree(family.people, family.links, family.unions);
      expect([...repeat.positions]).toEqual([...layout.result.positions]);
      expect(repeat.lines).toEqual(layout.result.lines);
      expect(layout.medianMs).toBeLessThan(200);

      const oldest = family.people[0];
      const youngest = family.people.find(({ generation }) => generation === 9);
      if (!oldest || !youngest) throw new Error("Missing benchmark relatives");
      const relatives = benchmark(() => ({
        oldest: getRelatives(oldest.id, family.people, family.links, family.unions),
        youngest: getRelatives(youngest.id, family.people, family.links, family.unions),
      }));
      expect(relatives.result.oldest.parents).toEqual([]);
      expect(relatives.result.oldest.children).toHaveLength(1);
      expect(relatives.result.oldest.partners).toHaveLength(size === 10 ? 0 : 2);
      expect(relatives.result.youngest.parents).toHaveLength(size === 10 ? 1 : 2);
      expect(relatives.result.youngest.children).toEqual([]);
      expect(relatives.medianMs).toBeLessThan(200);
      console.info(
        `Tree ${size}: layout median ${layout.medianMs.toFixed(2)} ms; two relative queries median ${relatives.medianMs.toFixed(2)} ms`,
      );
    },
  );
});
