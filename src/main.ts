import * as THREE from 'three';
import { Game } from './core/Game';
import { Input } from './core/Input';
import { Metrics } from './core/Metrics';
import { ChunkManager } from './world/ChunkManager';
import { ChunkStreamer } from './world/ChunkStreamer';
import { isCollidable, collisionBoxes, blockDef } from './world/BlockRegistry';
import { Chunk } from './world/Chunk';
import { IslandGenerator, ISLANDS, SPAWN_POINT, SPAWN_YAW, VOID_Y } from './terrain/IslandGenerator';
import { buildAtlasTexture } from './rendering/TextureAtlas';
import { ChunkRenderer } from './rendering/ChunkRenderer';
import { DayNightCycle } from './rendering/DayNightCycle';
import { Sky } from './rendering/Sky';
import { Ambience } from './core/Ambience';
import { QUALITY } from './core/Quality';
import { Labels } from './ui/Labels';
import { Player } from './player/Player';
import { Interaction } from './player/Interaction';
import { DebugOverlay } from './ui/DebugOverlay';
import { Menu } from './ui/Menu';
import { Panel } from './ui/Panel';
import { panelFor, PanelContent } from './content/panels';
import { getContent } from './content/store';
import { Hud } from './ui/Hud';
import { Settings } from './ui/Settings';
import { buildMapPanel } from './ui/MapView';
import { destinationById, DESTINATIONS } from './world/destinations';
import interactions from './world/interactions.json';

const app = document.getElementById('app')!;
const game = new Game(app);
const input = new Input(game.renderer.domElement);
// The start/pause overlay owns clicks while it is shown; only its buttons capture the mouse.
input.lockEnabled = false;
const metrics = new Metrics(game.renderer);
// Settings (kept in this browser) come first: the quality level decides how the sky and the world are built.
const settings = new Settings();
const quality = () => QUALITY[settings.data.quality];
game.setMaxPixelRatio(quality().maxPixelRatio);

// Lights + sky. The day/night cycle is frozen at a fixed morning time.
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
game.scene.add(sun);
game.scene.add(sun.target);
const ambient = new THREE.AmbientLight(0xffffff, 0.6);
game.scene.add(ambient);
const dayNight = new DayNightCycle(game.scene, sun, ambient);
dayNight.paused = true;
dayNight.setTheme(settings.data.theme, true);
const sky = new Sky(game.scene, quality());
const ambience = new Ambience();

// World = deterministic island + pre-converted structures, stored as ordinary chunks.
const world = new ChunkManager();
const atlas = buildAtlasTexture();
const chunkRenderer = new ChunkRenderer(game.scene, world, atlas);
dayNight.chunkUniforms = chunkRenderer.uniforms;
dayNight.glow = chunkRenderer.glow;
const streamer = new ChunkStreamer(world, new IslandGenerator(), chunkRenderer, quality().renderDistance);

const spawnPoint = new THREE.Vector3(SPAWN_POINT.x, SPAWN_POINT.y, SPAWN_POINT.z);
const player = new Player(world);

/** Would the player's AABB at feet position `p` overlap any solid block? */
function blockedAt(p: THREE.Vector3): boolean {
  const half = 0.3;
  for (let by = Math.floor(p.y); by <= Math.floor(p.y + 1.8 - 1e-7); by++) {
    for (let bz = Math.floor(p.z - half); bz <= Math.floor(p.z + half - 1e-7); bz++) {
      for (let bx = Math.floor(p.x - half); bx <= Math.floor(p.x + half - 1e-7); bx++) {
        if (isCollidable(world.getBlock(bx, by, bz))) return true;
      }
    }
  }
  return false;
}

/** Spawn point, raised above anything that might occupy it. */
function safeSpawn(): THREE.Vector3 {
  const p = spawnPoint.clone();
  while (blockedAt(p) && p.y < 126) p.y += 1;
  return p;
}

/** Return to the spawn point, facing the village, with all motion cleared. */
function returnToSpawn(): void {
  player.respawn(safeSpawn());
  player.yaw = SPAWN_YAW;
  player.pitch = 0;
}

// Pre-generate around the spawn point (synchronously) so the first frame already has an island.
streamer.pregenerate(spawnPoint.x, spawnPoint.z);
returnToSpawn();

// HUD: interaction prompt, panel, debug overlay
const prompt = document.createElement('div');
prompt.id = 'prompt';
prompt.className = 'hud';
prompt.style.display = 'none';
document.body.appendChild(prompt);

// Shown after Esc closes a panel: browsers only allow re-capturing the mouse on a click, not on a key press.
const continueHint = document.createElement('div');
continueHint.id = 'continue-hint';
continueHint.className = 'hud';
continueHint.textContent = 'Click to continue';
continueHint.style.display = 'none';
document.body.appendChild(continueHint);
function setContinueHint(on: boolean): void {
  continueHint.style.display = on ? 'block' : 'none';
  input.lockEnabled = on; // while shown, a click on the world re-captures the mouse
}

// Persistent HUD and the visible effects of the settings.
let reducedMotion = false;
let animateLight = false;
let lastQuality = settings.data.quality;
const toast = document.createElement('div');
toast.id = 'toast';
toast.className = 'hud';
toast.setAttribute('role', 'status');
document.body.appendChild(toast);
let toastTimer = 0;
function showToast(text: string): void {
  toast.textContent = text;
  toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2200);
}
function applySettings(): void {
  const d = settings.data;
  if (d.quality !== lastQuality) {
    lastQuality = d.quality;
    game.setMaxPixelRatio(quality().maxPixelRatio);
    streamer.renderDistance = quality().renderDistance;
    sky.setQuality(quality());
  }
  animateLight = quality().animatedLight && !d.reducedMotion;
  chunkRenderer.uniforms.animate.value = animateLight ? 1 : 0;
  if (d.theme !== dayNight.theme) {
    dayNight.setTheme(d.theme, d.reducedMotion);
    ambience.chime(d.theme === 'night');
    showToast(d.theme === 'night' ? 'Night falls over the village' : 'The sun rises over the village');
  }
  labels.enabled = d.labels;
  ambience.setEnabled(d.sound);
  player.sensitivity = d.sensitivity;
  hud.hintsVisible = d.hints;
  reducedMotion = d.reducedMotion;
  document.documentElement.classList.toggle('large-text', d.largeText);
  document.documentElement.classList.toggle('reduce-motion', d.reducedMotion);
}
const hud = new Hud(document.body, getContent().profile, {
  map: () => openPanel(contentFor('map')!),
  resume: () => openPanel(contentFor('records_tower')!),
  contact: () => openPanel(contentFor('raven_post')!),
  settings: () => openPanel(contentFor('settings')!),
  browse: () => { location.hash = '#/browse'; location.reload(); },
});
settings.onChange = applySettings;

const interaction = new Interaction(game.scene, world, player);
const labels = new Labels(document.body, world);
const debug = new DebugOverlay(document.body);
const reg = interactions as unknown as Record<string, { title: string; prompt: string; panel: string; action?: string }>;

let panelEventAt = -1e9;
const panel = new Panel(document.body, {
  onReturnToSpawn: returnToSpawn,
  onTeleport: (id) => teleportTo(id),
  onOpenPanel: (name) => { const c = contentFor(name); if (c) panel.open(c); },
  onGoto: (hash) => { location.hash = hash; location.reload(); },
  onClose: (viaButton) => {
    panelEventAt = performance.now();
    // A click is a user gesture, so the pointer can be re-captured straight away.
    // After Esc it cannot; fall back to the pause screen.
    if (viaButton) {
      input.requestLock(() => { menu.visible = true; });
    } else {
      // Esc closes only the panel (no pause menu). Do NOT request the lock here: the Esc key press itself is
      // still being handled by the browser (it can release a lock taken during that press), and a key press is
      // not a click anyway. Ask for a click instead.
      setContinueHint(true);
      // Chrome often allows re-locking after a script-released lock once the Esc key is up. Try that; if the
      // browser refuses, the "Click to continue" hint stays and a click does it.
      const retry = (): void => {
        window.removeEventListener('keyup', retry);
        window.setTimeout(() => { if (!input.isLocked && !panel.isOpen) input.requestLock(); }, 80);
      };
      window.addEventListener('keyup', retry);
    }
  },
});

interaction.onHover = (id) => {
  if (id && reg[id]) {
    const text = reg[id].action === 'toggle_theme' ? `Turn the shrine: switch to ${dayNight.theme === 'day' ? 'night' : 'day'}` : reg[id].prompt;
    prompt.innerHTML = `<kbd>E</kbd> ${text}`;
    prompt.style.display = 'block';
  } else {
    prompt.style.display = 'none';
  }
  hoverId = id;
};
let hoverId: string | null = null;

/** Show a panel over the paused world (frees the mouse; same flow for signs and the map). */
function openPanel(content: PanelContent): void {
  panelEventAt = performance.now();
  panel.open(content);
  interaction.clear();
  input.unlock();
}
function contentFor(panelName: string): PanelContent | undefined {
  if (panelName === 'map') return buildMapPanel({ x: player.position.x, z: player.position.z, yaw: player.yaw });
  if (panelName === 'settings') return settings.panel();
  return panelFor(panelName, getContent());
}
interaction.onActivate = (id) => {
  const entry = reg[id];
  if (entry?.action === 'toggle_theme') {
    // No panel: the world itself changes. The shrine stays in focus so it can be switched back at once.
    settings.set('theme', dayNight.theme === 'day' ? 'night' : 'day');
    prompt.style.display = 'none';
    hoverId = null;
    interaction.clear();
    return;
  }
  const content = entry && contentFor(entry.panel);
  if (!content) { console.error(`interaction "${id}" has no panel content`); return; }
  openPanel(content);
};

/** Travel to a destination of the registry: load the ground there first so the visitor never falls through unloaded chunks. */
function teleportTo(id: string): boolean {
  const d = destinationById(id);
  if (!d) return false;
  streamer.pregenerate(d.landing[0], d.landing[2], 2);
  const p = new THREE.Vector3(d.landing[0], d.landing[1], d.landing[2]);
  while (blockedAt(p) && p.y < 126) p.y += 1;
  player.respawn(p);
  player.yaw = d.yaw;
  player.pitch = d.pitch;
  return true;
}

// Start / pause screens. Esc releases pointer lock (browser default) → pause.
const menu = new Menu(document.body, {
  play: () => input.requestLock(() => { menu.visible = true; }),
  returnToSpawn,
});
menu.visible = true;
document.addEventListener('pointerlockchange', () => {
  if (input.isLocked) {
    menu.started = true;
    menu.visible = false;
    setContinueHint(false);
  } else if (!panel.isOpen && continueHint.style.display === 'none') {
    // A lock release right after a panel opened/closed is part of that panel flow, not a pause request.
    if (performance.now() - panelEventAt < 1500) setContinueHint(true);
    else menu.visible = true;
  }
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyH' && input.isLocked) returnToSpawn();
  if (input.isLocked && !panel.isOpen) {
    if (e.code === 'KeyM') openPanel(contentFor('map')!);
    else if (e.code === 'KeyR') openPanel(contentFor('records_tower')!);
    else if (e.code === 'KeyP') openPanel(contentFor('raven_post')!);
    else if (e.code === 'KeyO') openPanel(contentFor('settings')!);
  }
});

let ready = false;
game.onUpdate((dt) => {
  // Paused while the pointer is free; drop input buffered during the pause.
  if (!input.isLocked) {
    input.clearTransient();
    return;
  }

  player.update(dt, input);
  interaction.update(input);

  // Fell off the island: back to spawn.
  if (player.position.y < VOID_Y) returnToSpawn();

  // One-shot input is consumed per fixed tick (the loop can tick twice per frame).
  input.endFrame();
});

game.onRender((_alpha, dt) => {
  metrics.frame(dt);
  streamer.update(player.position.x, player.position.z);
  chunkRenderer.update();
  player.applyToCamera(game.camera);
  if (animateLight) chunkRenderer.uniforms.time.value += dt;
  dayNight.update(dt, player.position, streamer.renderDistance);
  sky.update(reducedMotion ? 0 : dt, player.position, dayNight.sunDir, dayNight.daylight);
  ambience.update(dt, dayNight.daylight);
  labels.update(performance.now(), game.camera, player.eyePosition, input.isLocked && !panel.isOpen);
  debug.update(game, player, streamer, metrics, hoverId);
  hud.update(performance.now(), player.position.x, player.position.z);
  // "Ready" = the spawn area is fully meshed and has been drawn once.
  if (!ready && chunkRenderer.loadedMeshCount > 0 && ![...world.chunks.values()].some((c) => c.dirty)) {
    ready = true;
    requestAnimationFrame(() => { metrics.markReady(); metrics.resetSamples(); });
  }
});

applySettings();
player.applyToCamera(game.camera);
game.start();

// Console/dev hook for debugging and automated QA.
(window as unknown as Record<string, unknown>).vox = {
  getBlock: (x: number, y: number, z: number) => world.getBlock(x, y, z),
  respawn: returnToSpawn,
  metrics: () => metrics.snapshot(),
  resetMetrics: () => metrics.resetSamples(),
  settings,
  dayNight,
  sky,
  chunkRenderer,
  ambience,
  labels,
  player,
  interaction,
  world,
  teleportTo,
  collisionBoxes,
  blockDef,
  /** QA: a separate, fully generated copy of the whole village (no meshes) for walkability analysis. */
  buildStaticWorld: () => {
    const w = new ChunkManager();
    const gen = new IslandGenerator();
    const ext = Math.max(...ISLANDS.map((i) => Math.max(Math.abs(i.center[0]), Math.abs(i.center[1])) + i.radius * 1.2));
    const c = Math.ceil(ext / 16) + 1;
    for (let cz = -c; cz <= c; cz++) for (let cx = -c; cx <= c; cx++) w.setChunk(gen.generateChunk(cx, cz) as Chunk);
    return w;
  },
  destinations: DESTINATIONS,
  panel,
  streamer,
  menu,
  game,
  input,
};
