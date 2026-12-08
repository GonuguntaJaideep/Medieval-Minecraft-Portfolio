import type { PanelContent } from '../content/panels';
import { DESTINATIONS, ISLAND_DEFS, BRIDGES, islandAt } from '../world/destinations';
import { edgeRadius } from '../../world/islandShape.mjs';

const SIZE = 520;
const RANGE = 100; // world blocks shown on each side of the origin
const KIND_COLOR: Record<string, string> = { main: '#7aa35a', exhibition: '#8bb06a', portrait: '#a3b87a', scenery: '#9fb58a' };

const toPx = (v: number): number => ((v + RANGE) / (2 * RANGE)) * SIZE;

/** Builds the map panel: a drawn plan of every island and bridge, numbered destinations, and the visitor's position. */
export function buildMapPanel(player: { x: number; z: number; yaw: number }): PanelContent {
  const here = islandAt(player.x, player.z, edgeRadius);
  let nearest = DESTINATIONS[0], best = Infinity;
  for (const d of DESTINATIONS) {
    const dd = Math.hypot(d.position[0] - player.x, d.position[2] - player.z);
    if (dd < best) { best = dd; nearest = d; }
  }
  const rows = DESTINATIONS.map((d, i) =>
    `<li><button type="button" data-dest="${d.id}"><span class="num">${i + 1}</span> ${d.name}</button></li>`).join('');
  return {
    title: 'Village map',
    html: `
      <div class="map-wrap">
        <canvas id="map-canvas" width="${SIZE}" height="${SIZE}" aria-label="Plan of the village islands, bridges and destinations"></canvas>
        <div class="map-side">
          <p class="here">You are on <b>${here ? here.name : 'open sky'}</b>${best < 40 ? `, near <b>${nearest.name}</b>` : ''}.</p>
          <ol class="dest-list">${rows}</ol>
          <p class="hint">Choose a place to travel there. North is up.</p>
        </div>
      </div>`,
    onOpen(body) {
      const cv = body.querySelector<HTMLCanvasElement>('#map-canvas')!;
      const g = cv.getContext('2d')!;
      g.fillStyle = '#cfe3ef'; g.fillRect(0, 0, SIZE, SIZE);
      g.strokeStyle = 'rgba(0,0,0,0.08)'; g.lineWidth = 1;
      for (let k = -100; k <= 100; k += 20) { g.beginPath(); g.moveTo(toPx(k), 0); g.lineTo(toPx(k), SIZE); g.moveTo(0, toPx(k)); g.lineTo(SIZE, toPx(k)); g.stroke(); }
      // bridges
      g.strokeStyle = '#8a5f35'; g.lineWidth = 5; g.lineCap = 'butt';
      for (const b of BRIDGES) {
        g.beginPath();
        if (b.axis === 'x') { g.moveTo(toPx(b.from_coord), toPx(b.line)); g.lineTo(toPx(b.to_coord), toPx(b.line)); }
        else { g.moveTo(toPx(b.line), toPx(b.from_coord)); g.lineTo(toPx(b.line), toPx(b.to_coord)); }
        g.stroke();
      }
      // islands
      for (const i of ISLAND_DEFS) {
        g.beginPath();
        for (let k = 0; k <= 72; k++) {
          const a = (k / 72) * Math.PI * 2, r = edgeRadius(i, a);
          const x = toPx(i.center[0] + Math.cos(a) * r), y = toPx(i.center[1] + Math.sin(a) * r);
          if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.closePath();
        g.fillStyle = KIND_COLOR[i.kind ?? 'scenery'] ?? '#8bb06a'; g.fill();
        g.strokeStyle = '#4d6b3a'; g.lineWidth = 2; g.stroke();
      }
      // plaza
      g.fillStyle = '#b9b2a4'; g.fillRect(toPx(-10), toPx(-10), toPx(10) - toPx(-10), toPx(10) - toPx(-10));
      // destinations
      g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      DESTINATIONS.forEach((d, i) => {
        const x = toPx(d.position[0]), y = toPx(d.position[2]);
        g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fillStyle = '#7a3b2e'; g.fill();
        g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
        g.fillStyle = '#fff'; g.fillText(String(i + 1), x, y + 1);
      });
      // the visitor: a red arrow pointing the way they look (yaw 0 = north = up)
      const px = toPx(player.x), py = toPx(player.z);
      g.save(); g.translate(px, py); g.rotate(-player.yaw);
      g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath();
      g.fillStyle = '#e02020'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
      g.restore();
    },
  };
}
