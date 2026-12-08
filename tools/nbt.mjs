// Minimal NBT reader/writer (big-endian, uncompressed payload) covering the tag
// types Sponge .schem files use. Hand-written to avoid a dependency.
// Values: byte/short/int/long -> {t, v}; we expose a small typed API instead of raw tags.
export const T = { End: 0, Byte: 1, Short: 2, Int: 3, Long: 4, Float: 5, Double: 6, ByteArray: 7, String: 8, List: 9, Compound: 10, IntArray: 11, LongArray: 12 };

/** Parse an NBT buffer. Returns { name, value } where compounds are plain objects, byte arrays Uint8Array. */
export function readNbt(buf) {
  let p = 0;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const u8 = () => dv.getUint8(p++);
  const i16 = () => { const v = dv.getInt16(p); p += 2; return v; };
  const u16 = () => { const v = dv.getUint16(p); p += 2; return v; };
  const i32 = () => { const v = dv.getInt32(p); p += 4; return v; };
  const str = () => { const n = u16(); const s = new TextDecoder().decode(buf.subarray(p, p + n)); p += n; return s; };
  function payload(type) {
    switch (type) {
      case T.Byte: return dv.getInt8(p++);
      case T.Short: return i16();
      case T.Int: return i32();
      case T.Long: { const v = dv.getBigInt64(p); p += 8; return v; }
      case T.Float: { const v = dv.getFloat32(p); p += 4; return v; }
      case T.Double: { const v = dv.getFloat64(p); p += 8; return v; }
      case T.ByteArray: { const n = i32(); const a = buf.subarray(p, p + n); p += n; return a; }
      case T.String: return str();
      case T.List: { const et = u8(); const n = i32(); const out = []; for (let i = 0; i < n; i++) out.push(payload(et)); return out; }
      case T.Compound: {
        const o = {};
        for (;;) { const t = u8(); if (t === T.End) break; const k = str(); o[k] = payload(t); }
        return o;
      }
      case T.IntArray: { const n = i32(); const a = new Int32Array(n); for (let i = 0; i < n; i++) a[i] = i32(); return a; }
      case T.LongArray: { const n = i32(); p += n * 8; return null; }
      default: throw new Error(`NBT: unknown tag type ${type} at byte ${p}`);
    }
  }
  const type = u8();
  if (type !== T.Compound) throw new Error('NBT: root is not a compound');
  const name = str();
  return { name, value: payload(T.Compound) };
}

/** Writer. Build with helpers: byte(v) short(v) int(v) str(v) bytes(u8) ints(arr) compound(obj). */
export const byte = (v) => ({ t: T.Byte, v });
export const short = (v) => ({ t: T.Short, v });
export const int = (v) => ({ t: T.Int, v });
export const str = (v) => ({ t: T.String, v });
export const bytes = (v) => ({ t: T.ByteArray, v });
export const ints = (v) => ({ t: T.IntArray, v });
export const compound = (v) => ({ t: T.Compound, v });

export function writeNbt(name, root) {
  const out = [];
  const push = (...b) => out.push(Buffer.from(b));
  const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); out.push(b); };
  const i32 = (n) => { const b = Buffer.alloc(4); b.writeInt32BE(n); out.push(b); };
  const s = (x) => { const e = Buffer.from(x, 'utf8'); u16(e.length); out.push(e); };
  function payload(tag) {
    switch (tag.t) {
      case T.Byte: push(tag.v & 0xff); break;
      case T.Short: { const b = Buffer.alloc(2); b.writeInt16BE(tag.v); out.push(b); break; }
      case T.Int: i32(tag.v); break;
      case T.String: s(tag.v); break;
      case T.ByteArray: i32(tag.v.length); out.push(Buffer.from(tag.v)); break;
      case T.IntArray: i32(tag.v.length); for (const n of tag.v) i32(n); break;
      case T.Compound:
        for (const [k, v] of Object.entries(tag.v)) { push(v.t); s(k); payload(v); }
        push(T.End);
        break;
      default: throw new Error('NBT writer: unsupported tag ' + tag.t);
    }
  }
  push(T.Compound); s(name); payload(root);
  return Buffer.concat(out);
}
