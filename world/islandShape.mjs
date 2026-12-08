// Island outline, shared by the engine (src/terrain/IslandGenerator.ts) and the design tools (tools/village-design.mjs),
// so bridges and the map are computed from exactly the same shape the game builds.
/** Radius of an island's outline at angle `a` (deterministic wobble, no noise library). */
export function edgeRadius(island, a) {
  const s = island.seed ?? 0;
  return island.radius * (1 + 0.09 * Math.sin(3 * a + 0.7 + s * 1.3) + 0.05 * Math.sin(5 * a + 2.1 + s * 0.7));
}
/** Is the column (wx, wz) inside the top surface outline of `island`? */
export function insideIsland(island, wx, wz) {
  const dx = wx - island.center[0], dz = wz - island.center[1];
  return Math.hypot(dx, dz) <= edgeRadius(island, Math.atan2(dz, dx));
}
