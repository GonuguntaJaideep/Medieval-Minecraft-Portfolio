import { IslandGenerator } from './IslandGenerator';

/**
 * Chunk generation worker: receives chunk coordinates, returns the filled
 * block array as a transferable ArrayBuffer (zero-copy back to the main thread).
 */
type InMsg = { type: 'gen'; cx: number; cz: number };

const generator = new IslandGenerator();

self.onmessage = (e: MessageEvent<InMsg>) => {
  const msg = e.data;
  if (msg.type !== 'gen') return;
  const chunk = generator.generateChunk(msg.cx, msg.cz);
  (self as unknown as Worker).postMessage(
    { cx: msg.cx, cz: msg.cz, buffer: chunk.blocks.buffer },
    [chunk.blocks.buffer],
  );
};
