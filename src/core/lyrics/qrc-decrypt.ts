import { decryptQrcHex } from '@applemusic-like-lyrics/lyric'
import { inflate } from 'pako'

/**
 * Pure TypeScript QRC / encrypted lyric payload decoder.
 * Uses @applemusic-like-lyrics/lyric's Tencent custom-S-box 3DES-ECB + zlib decryptor
 * for encrypted hex strings returned by QQ Music's GetPlayLyricInfo API,
 * while also handling plaintext XML/QRC/LRC and Base64 payloads gracefully.
 */
export function decodeQrcPayload(rawPayload: string): string | null {
  if (!rawPayload) return null
  const trimmed = rawPayload.trim()
  if (!trimmed) return null

  // 1. Already plaintext QRC, XML, or LRC
  if (trimmed.startsWith('<?xml') || trimmed.startsWith('<QrcInfos') || trimmed.startsWith('[')) {
    return trimmed
  }

  // 2. Hex-encoded payload (standard output of GetPlayLyricInfo with crypt=1)
  if (/^[0-9a-fA-F]+$/.test(trimmed) && trimmed.length % 2 === 0) {
    try {
      const decrypted = decryptQrcHex(trimmed)
      if (decrypted && (decrypted.includes('[') || decrypted.includes('<QrcInfos'))) {
        return decrypted
      }
    } catch {
      // Fall through to raw zlib inflate attempt
    }

    try {
      const bytes = hexToBytes(trimmed)
      if (bytes.length >= 2 && bytes[0] === 0x78) {
        return inflate(bytes, { to: 'string' })
      }
    } catch {
      // Ignore
    }
    return null
  }

  // 3. Base64-encoded payload (e.g. fcg_query_lyric_new.fcg)
  try {
    const decoded = base64ToUtf8(trimmed)
    if (decoded.includes('[') || decoded.includes('<QrcInfos')) {
      return decoded
    }
  } catch {
    // Not valid base64 plaintext
  }

  return null
}

function hexToBytes(hex: string): Uint8Array {
  const len = Math.floor(hex.length / 2)
  const out = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

function base64ToUtf8(b64: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(b64, 'base64').toString('utf-8')
  }
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder('utf-8').decode(bytes)
}
