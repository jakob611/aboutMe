export const TILE_WIDTH = 48;
export const TILE_BASE = 2.4;
export const EDITOR_SIZE = 6;
export const MAX_LEVEL = 6;
const LEVEL_HEIGHT = 1.35;
const subdivisions = (EDITOR_SIZE - 1) * 6;

export const rippleTile = [
  0, 0, 1, 2, 1, 0,
  1, 2, 5, 6, 3, 1,
  3, 5, 4, 2, 1, 2,
  2, 2, 1, 3, 5, 4,
  0, 1, 3, 5, 4, 1,
  0, 0, 1, 2, 1, 0,
] as const;

export function flatTile() {
  return Array<number>(EDITOR_SIZE ** 2).fill(0);
}

type Point = [number, number, number];

export type TileMesh = { vertices: Point[]; triangles: [number, number, number][] };

function interpolate(a: number, b: number, c: number, d: number, t: number) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

function levelAt(levels: readonly number[], x: number, z: number) {
  const left = Math.floor(x);
  const top = Math.floor(z);
  const limit = (i: number) => Math.min(EDITOR_SIZE - 1, Math.max(0, i));
  const rows = [-1, 0, 1, 2].map(dz => {
    const offset = limit(top + dz) * EDITOR_SIZE;
    const get = (dx: number) => levels[offset + limit(left + dx)];
    return interpolate(get(-1), get(0), get(1), get(2), x - left);
  });
  return Math.min(MAX_LEVEL, Math.max(0, interpolate(rows[0], rows[1], rows[2], rows[3], z - top)));
}

export function makeTileMesh(levels: readonly number[]): TileMesh {
  const vertices: Point[] = [];
  const triangles: TileMesh["triangles"] = [];
  const edge = subdivisions;
  const index = (x: number, z: number) => z * (edge + 1) + x;

  for (let z = 0; z <= edge; z++) {
    for (let x = 0; x <= edge; x++) {
      const u = x / edge;
      const v = z / edge;
      vertices.push([
        (u - 0.5) * TILE_WIDTH,
        TILE_BASE + LEVEL_HEIGHT * levelAt(levels, u * (EDITOR_SIZE - 1), v * (EDITOR_SIZE - 1)),
        (v - 0.5) * TILE_WIDTH,
      ]);
      if (x < edge && z < edge) {
        const a = index(x, z);
        const b = index(x + 1, z);
        const c = index(x, z + 1);
        triangles.push([a, c, b], [b, c, index(x + 1, z + 1)]);
      }
    }
  }

  // The walls and underside share the top surface's exact perimeter.
  const perimeter = [
    ...Array.from({ length: edge }, (_, i) => index(i, 0)),
    ...Array.from({ length: edge }, (_, i) => index(edge, i)),
    ...Array.from({ length: edge }, (_, i) => index(edge - i, edge)),
    ...Array.from({ length: edge }, (_, i) => index(0, edge - i)),
  ];
  const underside = perimeter.map(top => {
    const [x, , z] = vertices[top];
    return vertices.push([x, 0, z]) - 1;
  });
  const center = vertices.push([0, 0, 0]) - 1;
  perimeter.forEach((a, i) => {
    const next = (i + 1) % perimeter.length;
    const b = perimeter[next];
    const c = underside[i];
    const d = underside[next];
    triangles.push([a, b, c], [b, d, c], [center, c, d]);
  });
  return { vertices, triangles };
}

export function tileStl(mesh: TileMesh) {
  // Three.js uses Y up. Slicers expect the flat base in the XY plane.
  const printVertices = mesh.vertices.map(([x, y, z]): Point => [x, -z, y]);
  const lines = ["solid tile-studio"];
  for (const [aIndex, bIndex, cIndex] of mesh.triangles) {
    const a = printVertices[aIndex];
    const b = printVertices[bIndex];
    const c = printVertices[cIndex];
    const u = b.map((value, i) => value - a[i]);
    const v = c.map((value, i) => value - a[i]);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...cross);
    lines.push(
      "  facet normal " + cross.map(value => (value / length).toFixed(6)).join(" "),
      "    outer loop",
      ...[a, b, c].map(vertex => "      vertex " + vertex.map(value => value.toFixed(4)).join(" ")),
      "    endloop",
      "  endfacet",
    );
  }
  return [...lines, "endsolid tile-studio", ""].join("\n");
}
