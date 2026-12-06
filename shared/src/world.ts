import type { WorldMap } from "./types.js";
export const WORLD_NAMES: Record<WorldMap, string> = {
  office: "Retro Office",
  club: "Computer Club",
  apartment: "Cozy Apartment",
  chill: "Chill Room",
  studio: "Game Studio",
  house: "Cozy Apartment",
  garden: "Chill Room",
};
export const DESKS: Record<WorldMap, [number, number][]> = {
  office: [
    [-5, 2],
    [0, -4],
    [5, 3],
  ],
  club: [
    [-5, 2],
    [-1, -4],
    [3, -4],
    [5, 3],
  ],
  apartment: [[-5, 2]],
  chill: [
    [-5, 2],
    [5, 3],
  ],
  studio: [
    [-5, 2],
    [0, -4],
    [5, 3],
  ],
  house: [[-5, 2]],
  garden: [[-5, 2]],
};
export function blockedAt(map: WorldMap, x: number, z: number) {
  if (
    map === "office" &&
    [-0.8, 1.4].some((dx) => Math.abs(x - dx) < 0.3 && Math.abs(z + 4) < 1.1)
  )
    return true;
  if (map === "studio" && Math.abs(x - 6) < 0.9 && Math.abs(z + 4) < 0.65)
    return true;
  if (x > -6.3 && x < -2.3 && z > -4.7 && z < -2.7) return true;
  if (x > 1.3 && x < 4.7 && z > -2.4 && z < 0.4) return true;
  return DESKS[map].some(
    ([dx, dz]) => Math.abs(x - dx) < 1.2 && Math.abs(z - dz) < 0.75,
  );
}
export function spawnAt(map: WorldMap, index: number) {
  const candidates = [
    [-5, 4],
    [-2, 3],
    [0, 2],
    [3, 2],
    [6, 0],
    [-7, 0],
    [1, 4],
    [5, 4],
  ];
  const [x, z] = candidates[index % 8];
  return { x, z };
}
