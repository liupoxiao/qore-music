import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

export interface MeisourceManifest {
  id: string;
  providerId: string;
  name: string;
  author?: string;
  version: string;
  apiVersion?: number;
  entry: string;
  description?: string;
  capabilities?: string[];
  permissions?: {
    network?: string[];
    storage?: boolean;
  };
}

export interface LoadedPlugin {
  manifest: MeisourceManifest;
  script: string;
  builtIn: boolean;
  enabled: boolean;
  filePath: string;
  config: Record<string, string>;
  storage: Record<string, string>;
}

/**
 * Minimal pure-Node ZIP reader supporting Stored (0) and Deflate (8) entries.
 * Reads `.meisource` archives with zero external dependencies.
 */
export function readZipEntries(zipBuffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= Math.max(0, zipBuffer.length - 65558); i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Invalid .meisource ZIP archive (missing EOCD)');

  const cdSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  let ptr = cdOffset;
  const cdEnd = cdOffset + cdSize;

  while (ptr < cdEnd && ptr + 46 <= zipBuffer.length) {
    if (zipBuffer.readUInt32LE(ptr) !== 0x02014b50) break;
    const method = zipBuffer.readUInt16LE(ptr + 10);
    const compSize = zipBuffer.readUInt32LE(ptr + 20);
    const nameLen = zipBuffer.readUInt16LE(ptr + 28);
    const extraLen = zipBuffer.readUInt16LE(ptr + 30);
    const commentLen = zipBuffer.readUInt16LE(ptr + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(ptr + 42);
    const name = zipBuffer.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    ptr += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue;
    const lhNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const rawSlice = zipBuffer.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      entries.set(name, Buffer.from(rawSlice));
    } else if (method === 8) {
      entries.set(name, zlib.inflateRawSync(rawSlice));
    }
  }
  return entries;
}

function normalizeCookieString(cookie: string): string {
  if (!cookie || !cookie.trim()) return '';
  // Keep later non-empty values so domain-specific y.qq.com cookies override earlier generic .qq.com cookies
  const map = new Map<string, string>();
  for (const part of cookie.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!name || !val) continue;
    map.set(name, val);
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function hostAllowed(urlStr: string, patterns: string[] = []): boolean {
  if (patterns.length === 0) return true;
  let hostname = '';
  try {
    hostname = new URL(urlStr).hostname.toLowerCase();
  } catch {
    return false;
  }
  return patterns.some((pat) => {
    const p = pat.toLowerCase().trim();
    if (p.startsWith('*.')) {
      const suffix = p.slice(1);
      return hostname === p.slice(2) || hostname.endsWith(suffix);
    }
    return hostname === p;
  });
}

export class MeisourceRuntime {
  private plugins = new Map<string, LoadedPlugin>();
  private stateDir: string;
  private installationId: string;

  constructor(private resourcesDir: string, userDataDir?: string) {
    let base = userDataDir;
    if (!base) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const electron = require('electron');
        base = electron?.app?.getPath?.('userData');
      } catch {}
    }
    this.stateDir = path.join(base || path.join(os.tmpdir(), 'qore-music-desktop'), 'meisource-state');
    fs.mkdirSync(this.stateDir, { recursive: true });
    this.installationId = this.loadOrCreateInstallId();
    this.loadBundledSources();
    this.loadUserImportedSources();
  }

  private loadOrCreateInstallId(): string {
    const idFile = path.join(this.stateDir, 'install-id.txt');
    if (fs.existsSync(idFile)) {
      const val = fs.readFileSync(idFile, 'utf8').trim();
      if (/^[a-f0-9]{32}$/.test(val)) return val;
    }
    const fresh = crypto.randomBytes(16).toString('hex');
    fs.writeFileSync(idFile, fresh, 'utf8');
    return fresh;
  }

  private statePathFor(pluginId: string): string {
    const safe = pluginId.replace(/[^a-zA-Z0-9._-]/g, '_');
    return path.join(this.stateDir, `${safe}.json`);
  }

  private loadSavedState(pluginId: string): { enabled?: boolean; config?: Record<string, string>; storage?: Record<string, string> } {
    const p = this.statePathFor(pluginId);
    if (!fs.existsSync(p)) return {};
    try {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch {
      return {};
    }
  }

  private persistState(plugin: LoadedPlugin): void {
    const p = this.statePathFor(plugin.manifest.id);
    fs.writeFileSync(
      p,
      JSON.stringify(
        {
          enabled: plugin.enabled,
          config: plugin.config,
          storage: plugin.storage,
        },
        null,
        2,
      ),
      'utf8',
    );
  }

  private loadArchive(filePath: string, builtIn: boolean): LoadedPlugin {
    const buf = fs.readFileSync(filePath);
    const entries = readZipEntries(buf);
    const manifestBuf = entries.get('manifest.json');
    if (!manifestBuf) throw new Error('Missing manifest.json in .meisource');
    const manifest = JSON.parse(manifestBuf.toString('utf8')) as MeisourceManifest;
    const entryBuf = entries.get(manifest.entry || 'index.js');
    if (!entryBuf) throw new Error(`Missing entry ${manifest.entry} in .meisource`);

    const saved = this.loadSavedState(manifest.id);
    const savedConfig = { ...(saved.config ?? {}) };
    const savedStorage = { ...(saved.storage ?? {}) };
    if (savedConfig.cookie) {
      savedConfig.cookie = normalizeCookieString(savedConfig.cookie);
    }
    if (savedStorage.cookie) {
      savedStorage.cookie = normalizeCookieString(savedStorage.cookie);
    }
    const plugin: LoadedPlugin = {
      manifest,
      script: entryBuf.toString('utf8'),
      builtIn,
      enabled: saved.enabled ?? true,
      filePath,
      config: savedConfig,
      storage: savedStorage,
    };
    this.plugins.set(manifest.providerId, plugin);
    return plugin;
  }

  private loadBundledSources(): void {
    const dir = path.join(this.resourcesDir, 'music-sources');
    if (!fs.existsSync(dir)) return;
    for (const file of fs.readdirSync(dir)) {
      if (file.endsWith('.meisource')) {
        try {
          this.loadArchive(path.join(dir, file), true);
        } catch (err) {
          console.error('[MeisourceRuntime] Failed to load bundled source:', file, err);
        }
      }
    }
  }

  private loadUserImportedSources(): void {
    const dir = path.join(this.stateDir, 'imported');
    if (!fs.existsSync(dir)) return;
    for (const file of fs.readdirSync(dir)) {
      if (file.endsWith('.meisource')) {
        try {
          this.loadArchive(path.join(dir, file), false);
        } catch (err) {
          console.error('[MeisourceRuntime] Failed to load imported source:', file, err);
        }
      }
    }
  }

  listPlugins() {
    return Array.from(this.plugins.values()).map((p) => ({
      id: p.manifest.id,
      providerId: p.manifest.providerId,
      name: p.manifest.name,
      author: p.manifest.author ?? 'Community',
      version: p.manifest.version,
      description: p.manifest.description ?? '',
      enabled: p.enabled,
      builtIn: p.builtIn,
      capabilities: p.manifest.capabilities ?? [],
      hasSession: Boolean(p.config.cookie || p.storage.cookie || p.storage.musicKey || p.storage.appSession),
    }));
  }

  getPluginAuthMaterial(providerId: string): {
    cookie: string;
    uin: string;
    musicKeys: string[];
    isWechat: boolean;
    hasSession: boolean;
  } {
    const plugin = this.plugins.get(providerId);
    if (!plugin) return { cookie: '', uin: '', musicKeys: [], isWechat: false, hasSession: false };

    if (plugin.storage.appSession) {
      try {
        const appSess = JSON.parse(plugin.storage.appSession);
        if (appSess?.musicId && appSess?.musicKey) {
          const uin = String(appSess.musicId).replace(/^[oO]0*/, '');
          const mk = String(appSess.musicKey).trim();
          const cookie = `uin=${uin}; qqmusic_uin=${uin}; qqmusic_key=${mk}; qm_keyst=${mk}`;
          return {
            cookie,
            uin,
            musicKeys: [mk],
            isWechat: Number(appSess.loginType) === 1 || mk.startsWith('W_X'),
            hasSession: true,
          };
        }
      } catch {}
    }

    const cookie = normalizeCookieString(plugin.storage.cookie || plugin.config.cookie || '');
    const map: Record<string, string> = {};
    for (const part of cookie.split(';')) {
      const eq = part.indexOf('=');
      if (eq <= 0) continue;
      const k = part.slice(0, eq).trim();
      const v = part.slice(eq + 1).trim();
      if (k && v) map[k] = v;
    }

    const cleanDigits = (raw?: string): string => {
      if (!raw) return '';
      let s = raw;
      try {
        s = decodeURIComponent(raw);
      } catch {}
      const stripped = s.trim().replace(/^[oO]0*/, '').replace(/^0+/, '');
      return /^\d+$/.test(stripped) ? stripped : '';
    };

    const musicKeys = Array.from(
      new Set([map.qqmusic_key, map.qm_keyst].map((k) => (k ?? '').trim()).filter(Boolean)),
    );
    const primaryKey = musicKeys[0] || '';
    const loginType = (map.login_type ?? '').trim();
    const uUin = cleanDigits(map.uin);
    const pUin = uUin || cleanDigits(map.p_uin);
    const wxUin = cleanDigits(map.wxuin);
    const qmUin = cleanDigits(map.qqmusic_uin);
    const cfgUin = cleanDigits(plugin.config.uin);

    const isWechat =
      loginType === '2' ||
      (loginType !== '1' &&
        (primaryKey.startsWith('W_X') || Boolean(wxUin && (map.wxopenid || !pUin))));

    const uin =
      (isWechat ? wxUin || qmUin || (primaryKey.startsWith('W_X') ? uUin : '') : pUin || qmUin) ||
      cfgUin ||
      wxUin ||
      pUin ||
      '';

    return {
      cookie,
      uin,
      musicKeys,
      isWechat,
      hasSession: Boolean(uin && (musicKeys.length > 0 || map.p_skey || map.skey || map.p_lskey)),
    };
  }

  importMeisource(sourcePath: string) {
    const importedDir = path.join(this.stateDir, 'imported');
    fs.mkdirSync(importedDir, { recursive: true });
    const dest = path.join(importedDir, path.basename(sourcePath));
    fs.copyFileSync(sourcePath, dest);
    const plugin = this.loadArchive(dest, false);
    return this.listPlugins().find((p) => p.providerId === plugin.manifest.providerId);
  }

  setPluginEnabled(providerId: string, enabled: boolean): boolean {
    const plugin = this.plugins.get(providerId);
    if (!plugin) return false;
    plugin.enabled = enabled;
    this.persistState(plugin);
    return true;
  }

  removePlugin(providerId: string): boolean {
    const plugin = this.plugins.get(providerId);
    if (!plugin || plugin.builtIn) return false;
    try {
      if (fs.existsSync(plugin.filePath)) fs.unlinkSync(plugin.filePath);
    } catch {}
    this.plugins.delete(providerId);
    return true;
  }

  updateConfig(providerId: string, patch: Record<string, string>): boolean {
    const plugin = this.plugins.get(providerId);
    if (!plugin) return false;
    const normalizedPatch = { ...patch };
    if (typeof normalizedPatch.cookie === 'string') {
      normalizedPatch.cookie = normalizeCookieString(normalizedPatch.cookie);
    }
    plugin.config = { ...plugin.config, ...normalizedPatch };
    this.persistState(plugin);
    return true;
  }

  /**
   * Executes an operation on a `.meisource` plugin using the exact Android ScriptRuntime multi-hop protocol.
   */
  async invoke(
    providerId: string,
    operation: string,
    params: Record<string, unknown> = {},
    overrideContext?: { config?: Record<string, string>; storage?: Record<string, string>; persistStorage?: boolean },
  ): Promise<unknown> {
    const plugin = this.plugins.get(providerId);
    if (!plugin) throw new Error(`Source plugin not found: ${providerId}`);
    if (!plugin.enabled) throw new Error(`Source plugin disabled: ${providerId}`);

    // Use a clean vm realm so Object.prototype / Uint8Array match inside the sandbox (fixes noble crypto plain-object check)
    const vmContext = vm.createContext({
      console: { log: () => {}, warn: () => {}, error: () => {} },
    });
    vm.runInContext(plugin.script, vmContext, { timeout: 5000 });

    let state: unknown = null;
    let lastResponse: unknown = null;
    let workingStorage: Record<string, string> = {
      ...plugin.storage,
      ...(overrideContext?.storage ?? {}),
    };
    const effectiveConfig: Record<string, string> = {
      ...plugin.config,
      ...(overrideContext?.config ?? {}),
    };
    const shouldPersist = overrideContext?.persistStorage ?? !overrideContext;

    for (let hop = 0; hop < 10; hop++) {
      const ctxObj = {
        pluginId: plugin.manifest.id,
        providerId: plugin.manifest.providerId,
        apiVersion: plugin.manifest.apiVersion ?? 2,
        config: { ...effectiveConfig },
        storage: { ...workingStorage },
        now: Date.now(),
        secureRandomBase64: crypto.randomBytes(256).toString('base64'),
        device: {
          installationId: this.installationId,
          resolution: '1920x1080',
          osVersion: '14',
          model: 'QoreDesktop',
          brand: 'Qore',
        },
      };

      const expr =
        lastResponse === null
          ? `(function(){ const __p = typeof sourcePlugin !== "undefined" ? sourcePlugin : globalThis.sourcePlugin; if (!__p || typeof __p[${JSON.stringify(operation)}] !== "function") return JSON.stringify({ error: "UNSUPPORTED" }); return JSON.stringify(__p[${JSON.stringify(operation)}](${JSON.stringify(params)}, ${JSON.stringify(ctxObj)})); })()`
          : `(function(){ const __p = typeof sourcePlugin !== "undefined" ? sourcePlugin : globalThis.sourcePlugin; return JSON.stringify(__p.onResponse(${JSON.stringify(operation)}, ${JSON.stringify(lastResponse)}, ${JSON.stringify(state)}, ${JSON.stringify(ctxObj)})); })()`;

      const raw = vm.runInContext(expr, vmContext, { timeout: 5000 }) as string;
      const envelope = raw ? JSON.parse(raw) : null;

      if (envelope && typeof envelope === 'object' && envelope.storage && typeof envelope.storage === 'object') {
        workingStorage = { ...workingStorage, ...envelope.storage };
        if (shouldPersist) {
          plugin.storage = { ...plugin.storage, ...envelope.storage };
          this.persistState(plugin);
        } else if (envelope.storage.androidSession) {
          // Persist reusable Android anonymous/device session token safely without overwriting web cookie
          plugin.storage = { ...plugin.storage, androidSession: String(envelope.storage.androidSession) };
          this.persistState(plugin);
        }
      }

      if (envelope && typeof envelope === 'object' && envelope.request) {
        const req = envelope.request as {
          url: string;
          method?: string;
          headers?: Record<string, string>;
          body?: string;
          responseEncoding?: string;
          errorResponse?: boolean;
        };
        if (!hostAllowed(req.url, plugin.manifest.permissions?.network)) {
          throw new Error(`Blocked network request to disallowed host: ${req.url}`);
        }
        try {
          const res = await fetch(req.url, {
            method: req.method || 'GET',
            headers: req.headers || {},
            body: req.method && req.method !== 'GET' && req.method !== 'HEAD' ? req.body : undefined,
          });
          const buf = Buffer.from(await res.arrayBuffer());
          const headersObj: Record<string, string> = {};
          res.headers.forEach((v, k) => {
            headersObj[k.toLowerCase()] = v;
          });
          lastResponse =
            req.responseEncoding === 'base64'
              ? { status: res.status, finalUrl: res.url, headers: headersObj, bodyBase64: buf.toString('base64') }
              : { status: res.status, finalUrl: res.url, headers: headersObj, body: buf.toString('utf8') };
        } catch (err) {
          if (req.errorResponse) {
            lastResponse = { status: 0, headers: {}, body: '', error: String(err) };
          } else {
            throw err;
          }
        }
        state = envelope.state ?? null;
        continue;
      }

      if (envelope && typeof envelope === 'object' && envelope.error) {
        throw new Error(`Source error [${providerId}/${operation}]: ${envelope.error}`);
      }
      return envelope && typeof envelope === 'object' && 'result' in envelope ? envelope.result : envelope;
    }

    throw new Error(`Source request hop limit exceeded for ${providerId}/${operation}`);
  }

  /**
   * Invokes an operation using synthesized mobile client `appSession` (`ct: "11"`) credentials derived
   * from the user's authenticated `qm_keyst`/`qqmusic_key` + `uin` when Web `platform: "20"` restricts VIP formats.
   * IMPORTANT: `qq-music.meisource`'s `y(t)` computes SHA-1 (40 hex chars) of `config.cookie`, NOT SHA-256!
   */
  async invokeQqMobileSession(operation: string, params: Record<string, unknown> = {}): Promise<unknown> {
    const auth = this.getPluginAuthMaterial('qqmusic');
    if (!auth.hasSession || !auth.uin || !/^[1-9]\d{0,18}$/.test(auth.uin) || auth.musicKeys.length === 0) {
      throw new Error('AUTH_REQUIRED');
    }

    const emptyCookieSha1 = crypto.createHash('sha1').update('').digest('hex');
    let lastErr: unknown = new Error('UNAVAILABLE');

    for (const musicKey of auth.musicKeys) {
      const primaryLoginType = auth.isWechat || musicKey.startsWith('W_X') ? 1 : 2;
      const altLoginType = primaryLoginType === 1 ? 2 : 1;

      for (const loginType of [primaryLoginType, altLoginType]) {
        try {
          return await this.invoke(
            'qqmusic',
            operation,
            params,
            {
              config: { cookie: '', uin: auth.uin },
              storage: {
                cookie: '',
                manualCookieTag: emptyCookieSha1,
                appSession: JSON.stringify({
                  musicId: auth.uin,
                  musicKey,
                  loginType,
                }),
              },
              persistStorage: false,
            },
          );
        } catch (err) {
          lastErr = err;
          const msg = String(err);
          if (!msg.includes('AUTH_EXPIRED') && !msg.includes('AUTH_REQUIRED')) {
            // Non-auth error (e.g., UNAVAILABLE for this specific quality), no need to flip loginType
            break;
          }
        }
      }
    }
    throw lastErr;
  }
}
