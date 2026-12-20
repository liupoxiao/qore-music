import zlib from 'node:zlib';

/**
 * QQ Music QRC word-by-word lyric Triple-DES decryption + zlib decompression.
 * Key: "!@#)(*$%123ZXC!@!@#)(NHL" (3 x 8-byte DES keys in QQ's custom endian schedule).
 * Safely returns `null` if input is empty or non-standard so LRC (`lyr.text`) fallback always works.
 */

const QRC_KEY = Buffer.from('!@#)(*$%123ZXC!@!@#)(NHL', 'ascii');

const IP = [
  58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4,
  62, 54, 46, 38, 30, 22, 14, 6, 64, 56, 48, 40, 32, 24, 16, 8,
  57, 49, 41, 33, 25, 17,  9, 1, 59, 51, 43, 35, 27, 19, 11, 3,
  61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7,
];

const FP = [
  40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31,
  38, 6, 46, 14, 54, 22, 62, 30, 37, 5, 45, 13, 53, 21, 61, 29,
  36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27,
  34, 2, 42, 10, 50, 18, 58, 26, 33, 1, 41,  9, 49, 17, 57, 25,
];

const E_TABLE = [
  32,  1,  2,  3,  4,  5,  4,  5,  6,  7,  8,  9,
   8,  9, 10, 11, 12, 13, 12, 13, 14, 15, 16, 17,
  16, 17, 18, 19, 20, 21, 20, 21, 22, 23, 24, 25,
  24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32,  1,
];

const P_TABLE = [
  16,  7, 20, 21, 29, 12, 28, 17,  1, 15, 23, 26,  5, 18, 31, 10,
   2,  8, 24, 14, 32, 27,  3,  9, 19, 13, 30,  6, 22, 11,  4, 25,
];

const PC1 = [
  57, 49, 41, 33, 25, 17,  9,  1, 58, 50, 42, 34, 26, 18,
  10,  2, 59, 51, 43, 35, 27, 19, 11,  3, 60, 52, 44, 36,
  63, 55, 47, 39, 31, 23, 15,  7, 62, 54, 46, 38, 30, 22,
  14,  6, 61, 53, 45, 37, 29, 21, 13,  5, 28, 20, 12,  4,
];

const PC2 = [
  14, 17, 11, 24,  1,  5,  3, 28, 15,  6, 21, 10,
  23, 19, 12,  4, 26,  8, 16,  7, 27, 20, 13,  2,
  41, 52, 31, 37, 47, 55, 30, 40, 51, 45, 33, 48,
  44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32,
];

const SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];

const SBOX = [
  [
    14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7,
    0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8,
    4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0,
    15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13,
  ],
  [
    15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10,
    3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5,
    0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15,
    13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9,
  ],
  [
    10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8,
    13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1,
    13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7,
    1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12,
  ],
  [
    7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15,
    13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9,
    10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4,
    3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14,
  ],
  [
    2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9,
    14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6,
    4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14,
    11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3,
  ],
  [
    12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11,
    10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8,
    9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6,
    4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13,
  ],
  [
    4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1,
    13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6,
    1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2,
    6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12,
  ],
  [
    13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7,
    1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2,
    7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8,
    2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11,
  ],
];

function getBit(bytes: Uint8Array, pos1Based: number): number {
  const idx = pos1Based - 1;
  return (bytes[idx >> 3] >> (7 - (idx & 7))) & 1;
}

function buildSubKeys(key8: Uint8Array, decrypt: boolean): Uint8Array[] {
  const cd = new Uint8Array(56);
  for (let i = 0; i < 56; i++) cd[i] = getBit(key8, PC1[i]);

  const c = cd.slice(0, 28);
  const d = cd.slice(28, 56);
  const rotLeft28 = (arr: Uint8Array, n: number) => {
    const out = new Uint8Array(28);
    for (let i = 0; i < 28; i++) out[i] = arr[(i + n) % 28];
    return out;
  };

  let curC: Uint8Array = c;
  let curD: Uint8Array = d;
  const subKeys: Uint8Array[] = [];
  for (let r = 0; r < 16; r++) {
    curC = rotLeft28(curC, SHIFTS[r]);
    curD = rotLeft28(curD, SHIFTS[r]);
    const merged = new Uint8Array(56);
    merged.set(curC, 0);
    merged.set(curD, 28);
    const sk = new Uint8Array(48);
    for (let i = 0; i < 48; i++) sk[i] = merged[PC2[i] - 1];
    subKeys.push(sk);
  }
  return decrypt ? subKeys.reverse() : subKeys;
}

function desBlock(block8: Uint8Array, subKeys: Uint8Array[]): Uint8Array {
  const bits = new Uint8Array(64);
  for (let i = 0; i < 64; i++) bits[i] = getBit(block8, IP[i]);

  let L = bits.slice(0, 32);
  let R = bits.slice(32, 64);

  for (let round = 0; round < 16; round++) {
    const sk = subKeys[round];
    const exp = new Uint8Array(48);
    for (let i = 0; i < 48; i++) exp[i] = R[E_TABLE[i] - 1] ^ sk[i];

    const sOut = new Uint8Array(32);
    for (let box = 0; box < 8; box++) {
      const off = box * 6;
      const row = (exp[off] << 1) | exp[off + 5];
      const col = (exp[off + 1] << 3) | (exp[off + 2] << 2) | (exp[off + 3] << 1) | exp[off + 4];
      const val = SBOX[box][row * 16 + col];
      sOut[box * 4] = (val >> 3) & 1;
      sOut[box * 4 + 1] = (val >> 2) & 1;
      sOut[box * 4 + 2] = (val >> 1) & 1;
      sOut[box * 4 + 3] = val & 1;
    }

    const fOut = new Uint8Array(32);
    for (let i = 0; i < 32; i++) fOut[i] = L[i] ^ sOut[P_TABLE[i] - 1];
    L = R;
    R = fOut;
  }

  const rl = new Uint8Array(64);
  rl.set(R, 0);
  rl.set(L, 32);

  const out = new Uint8Array(8);
  for (let i = 0; i < 64; i++) {
    if (rl[FP[i] - 1]) {
      out[i >> 3] |= 1 << (7 - (i & 7));
    }
  }
  return out;
}

const SCHED_K1_DEC = buildSubKeys(QRC_KEY.subarray(0, 8), true);
const SCHED_K2_ENC = buildSubKeys(QRC_KEY.subarray(8, 16), false);
const SCHED_K3_DEC = buildSubKeys(QRC_KEY.subarray(16, 24), true);

function swap32Words(block8: Uint8Array): Uint8Array {
  // QQ Music QRC DES reverses bytes within each 32-bit half-block compared to standard big-endian DES
  const out = new Uint8Array(8);
  out[0] = block8[3];
  out[1] = block8[2];
  out[2] = block8[1];
  out[3] = block8[0];
  out[4] = block8[7];
  out[5] = block8[6];
  out[6] = block8[5];
  out[7] = block8[4];
  return out;
}

function tryInflateQrc(buf: Buffer): string | null {
  try {
    const raw = zlib.inflateSync(buf).toString('utf8');
    return extractQrcContent(raw);
  } catch {
    try {
      const raw = zlib.inflateRawSync(buf).toString('utf8');
      return extractQrcContent(raw);
    } catch {
      return null;
    }
  }
}

function extractQrcContent(xmlOrText: string): string | null {
  if (!xmlOrText) return null;
  const m = /LyricContent="([\s\S]*?)"\s*\/?>/i.exec(xmlOrText);
  const content = (m ? m[1] : xmlOrText)
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
  if (/\[\d+,\d+\]/.test(content)) {
    return content;
  }
  return null;
}

export function decryptQqQrcHex(hexStr: string): string | null {
  if (!hexStr || typeof hexStr !== 'string' || hexStr.length < 16 || hexStr.length % 16 !== 0) {
    return null;
  }
  if (!/^[0-9a-fA-F]+$/.test(hexStr)) return null;

  const encrypted = Buffer.from(hexStr, 'hex');

  // Attempt 1: Standard big-endian 3DES decrypt (K3_dec -> K2_enc -> K1_dec)
  const outStandard = Buffer.alloc(encrypted.length);
  for (let off = 0; off < encrypted.length; off += 8) {
    const slice = encrypted.subarray(off, off + 8);
    const s1 = desBlock(slice, SCHED_K3_DEC);
    const s2 = desBlock(s1, SCHED_K2_ENC);
    const s3 = desBlock(s2, SCHED_K1_DEC);
    outStandard.set(s3, off);
  }
  const hit1 = tryInflateQrc(outStandard);
  if (hit1) return hit1;

  // Attempt 2: QQ little-endian 32-bit word-swapped 3DES schedule
  const k1Swap = buildSubKeys(swap32Words(QRC_KEY.subarray(0, 8)), true);
  const k2Swap = buildSubKeys(swap32Words(QRC_KEY.subarray(8, 16)), false);
  const k3Swap = buildSubKeys(swap32Words(QRC_KEY.subarray(16, 24)), true);
  const outSwapped = Buffer.alloc(encrypted.length);
  for (let off = 0; off < encrypted.length; off += 8) {
    const slice = swap32Words(encrypted.subarray(off, off + 8));
    const s1 = desBlock(slice, k3Swap);
    const s2 = desBlock(s1, k2Swap);
    const s3 = swap32Words(desBlock(s2, k1Swap));
    outSwapped.set(s3, off);
  }
  return tryInflateQrc(outSwapped);
}
