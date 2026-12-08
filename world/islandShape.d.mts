export interface IslandDef { id: string; name: string; center: [number, number]; radius: number; surfaceY: number; depth: number; seed?: number; kind?: string }
export function edgeRadius(island: IslandDef, a: number): number;
export function insideIsland(island: IslandDef, wx: number, wz: number): boolean;
