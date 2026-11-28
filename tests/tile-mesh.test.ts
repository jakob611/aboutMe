import assert from "node:assert/strict";
import test from "node:test";
import { flatTile, makeTileMesh, rippleTile, TILE_BASE, TILE_WIDTH, tileStl } from "../src/lib/tile-mesh";

test("flat, ripple and edited tiles have a closed, consistently wound mesh", () => {
  const edited = flatTile();
  edited[0] = edited[7] = 6;
  for (const design of [flatTile(), rippleTile, edited]) {
    const { vertices, triangles } = makeTileMesh(design);
    const edges = new Map<string, { faces: number; direction: number }>();
    for (const [a, b, c] of triangles) {
      assert.equal(new Set([a, b, c]).size, 3);
      for (const [from, to] of [[a, b], [b, c], [c, a]]) {
        const key = Math.min(from, to) + ":" + Math.max(from, to);
        const edge = edges.get(key) ?? { faces: 0, direction: 0 };
        edge.faces++;
        edge.direction += from < to ? 1 : -1;
        edges.set(key, edge);
      }
    }
    for (const edge of edges.values()) assert.deepEqual(edge, { faces: 2, direction: 0 });
    assert.ok(vertices.every(vertex => vertex.every(Number.isFinite)));
    assert.equal(Math.min(...vertices.map(vertex => vertex[1])), 0);
    assert.equal(Math.max(...vertices.map(vertex => vertex[0])), TILE_WIDTH / 2);
  }
  assert.equal(Math.max(...makeTileMesh(flatTile()).vertices.map(vertex => vertex[1])), TILE_BASE);
});

test("STL export in millimeters includes the edited height and a horizontal base", () => {
  const levels = flatTile();
  levels[0] = 6;
  const mesh = makeTileMesh(levels);
  const stl = tileStl(mesh);
  assert.match(stl, /^solid tile-studio\n/);
  assert.equal([...stl.matchAll(/^  facet normal /gm)].length, mesh.triangles.length);
  assert.doesNotMatch(stl, /NaN|Infinity/);
  assert.match(stl, /vertex -24\.0000 24\.0000 10\.5000/);
  assert.match(stl, /facet normal 0\.000000 0\.000000 -1\.000000/);
  assert.notEqual(stl, tileStl(makeTileMesh(flatTile())));
});
