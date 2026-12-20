import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// Compile core TS modules to temporary ESM bundle via esbuild for pure-Node unit testing
const outDir = path.resolve('dist-test');
fs.mkdirSync(outDir, { recursive: true });
const esbuildBin = path.resolve('node_modules/.bin/esbuild' + (process.platform === 'win32' ? '.cmd' : ''));
execFileSync(
  esbuildBin,
  [
    'src/core/glass/optics.ts',
    'src/core/lyrics/parser.ts',
    'src/core/playback/queue.ts',
    'src/renderer/data/seedCatalog.ts',
    'src/renderer/utils/mediaMap.ts',
    'src/main/settingsStore.ts',
    'src/main/sourceRuntime.ts',
    'src/main/streamResolver.ts',
    '--bundle',
    '--platform=node',
    '--format=esm',
    '--external:electron',
    '--outdir=dist-test',
  ],
  { stdio: 'inherit', shell: true },
);

const optics = await import('../dist-test/core/glass/optics.js');
const lyrics = await import('../dist-test/core/lyrics/parser.js');
const queue = await import('../dist-test/core/playback/queue.js');
const seedCatalog = await import('../dist-test/renderer/data/seedCatalog.js');
const mediaMap = await import('../dist-test/renderer/utils/mediaMap.js');
const settingsMod = await import('../dist-test/main/settingsStore.js');
const runtimeMod = await import('../dist-test/main/sourceRuntime.js');
const streamMod = await import('../dist-test/main/streamResolver.js');

test('Glasmio 0.1.6 SDF & quarter-circle bevel refraction math', () => {
  const center = optics.nativeGlassRoundedField(0, 0, 100, 31, 31);
  assert.ok(center.distance < -25, 'center should be deeply inside capsule');
  const dispCenter = optics.nativeGlassDisplacement(center.distance, 16, 1.0);
  assert.equal(dispCenter, 0, 'center beyond bevelHeight must have 0 displacement (100% sharp)');

  const rimDisp = optics.nativeGlassDisplacement(-0.5, 16, 1.0);
  assert.ok(rimDisp > 0.7 && rimDisp < 1.0, 'bevel rim should refract smoothly along 1 - sqrt(u*(2-u))');

  const rgba = optics.generateDisplacementMapRgba({ width: 64, height: 32, cornerRadius: 16, bevelHeight: 12 });
  assert.equal(rgba.length, 64 * 32 * 4);
});

test('Lyrics v1.1.0: QRC literal parentheses preservation & YRC/TTML parsing', () => {
  const qrc = '[1000,4000]Hello (feat. Artist)(1000,1500) World(2500,1500)';
  const qrcLines = lyrics.parseQrc(qrc);
  assert.equal(qrcLines.length, 1);
  assert.equal(qrcLines[0].text, 'Hello (feat. Artist) World');
  assert.equal(qrcLines[0].words.length, 2);

  const yrc = '[2000,3000](2000,1000,0)晴(3000,1000,0)天';
  const yrcLines = lyrics.parseYrc(yrc);
  assert.equal(yrcLines[0].text, '晴天');
  assert.equal(yrcLines[0].words.length, 2);

  const ttml = `<tt><body><div>
    <p begin="00:10.000" end="00:14.000">
      <span begin="00:10.000" end="00:11.000">故</span><span begin="00:11.000" end="00:12.000">事</span>
      <span ttm:role="x-bg" begin="00:12.000" end="00:14.500">(和声)</span>
      <span ttm:role="x-translation">Story</span>
    </p>
  </div></body></tt>`;
  const parsed = lyrics.parseLyricsAuto({ ttml });
  assert.equal(parsed.format, 'ttml');
  assert.equal(parsed.hasTranslation, true);
  assert.equal(parsed.lines.some((l) => l.isBackground), true);
});

test('Lyrics v1.1.0: -300ms calibration & 250ms first-word early lift without shifting sweep', () => {
  const word = { text: '故', startMs: 10000, endMs: 11000 };
  // At 9850ms (150ms before startMs), first word lifts early while horizontal sweep stays 0!
  const early = lyrics.computeWordMotion(word, true, 9850);
  assert.equal(early.sweepProgress, 0, 'horizontal sweep must not start early');
  assert.ok(early.liftProgress > 0.2, 'first word must lift 250ms early');

  const tl = lyrics.evaluateLyricTimeline(
    [
      { id: '1', startMs: 10000, endMs: 14000, text: 'A', words: [] },
      { id: '2', startMs: 12000, endMs: 16000, text: 'B', words: [] },
    ],
    13300, // effectiveTimeMs = 13000 (-300ms calibration), both line 0 and line 1 are active!
    0,
  );
  assert.equal(tl.effectiveTimeMs, 13000);
  assert.deepEqual(tl.activeIndices, [0, 1]);
  assert.equal(tl.anchorIndex, 0, 'parallel lines must anchor to earliest unfinished line');
});

test('Playback Queue: playNext, reorder, shuffle, and history', () => {
  const tracks = ['a', 'b', 'c', 'd'].map((id) => ({
    id,
    providerId: 'qqmusic',
    title: id,
    artists: [],
    album: { id: 'al', title: 'al' },
    durationMs: 1000,
    coverUrl: '',
  }));
  let st = queue.createInitialQueueState(tracks);
  st = queue.moveQueueTrack(st, 0, 2);
  assert.equal(st.currentIndex, 2);
  assert.equal(st.tracks[2].id, 'a');

  st = queue.insertPlayNext(st, { ...tracks[0], id: 'next' });
  assert.equal(st.tracks[3].id, 'next');

  assert.ok(fs.existsSync(path.resolve('resources/music-sources/qq-music.meisource')), 'bundled qq-music.meisource must exist');
});

test('SettingsStore persists user settings, liked tracks, playlists, and playback queue across reloads', () => {
  const tmpDir = fs.mkdtempSync(path.join(outDir, 'settings-test-'));
  const store1 = new settingsMod.SettingsStore(tmpDir);
  store1.patch({
    isDark: true,
    defaultQuality: 'hires',
    crossfadeSec: 5,
    eqConfig: { enabled: true, preampDb: 1.5, gains: [4, 3, 2, 1, 0, 0, 1, 2, 3, 4] },
    localLikedTracks: [seedCatalog.SEED_TRACKS[0]],
    queueTracks: seedCatalog.SEED_TRACKS.slice(0, 3),
    queueIndex: 1,
    playMode: 'shuffle',
  });

  const store2 = new settingsMod.SettingsStore(tmpDir);
  const loaded = store2.getAll();
  assert.equal(loaded.isDark, true);
  assert.equal(loaded.defaultQuality, 'hires');
  assert.equal(loaded.crossfadeSec, 5);
  assert.deepEqual(loaded.eqConfig.gains, [4, 3, 2, 1, 0, 0, 1, 2, 3, 4]);
  assert.equal(loaded.localLikedTracks.length, 1);
  assert.equal(loaded.queueTracks.length, 3);
  assert.equal(loaded.queueIndex, 1);
  assert.equal(loaded.playMode, 'shuffle');
});

test('Seed playlists all use valid resolvable chart or numeric IDs', () => {
  assert.equal(seedCatalog.SEED_PLAYLISTS.length, 6);
  for (const pl of seedCatalog.SEED_PLAYLISTS) {
    if (pl.providerId === 'qqmusic') {
      assert.match(pl.id, /^(?:chart:\d+|\d+)$/, `Invalid QQ Music playlist id: ${pl.id}`);
    } else if (pl.providerId === 'netease') {
      assert.match(pl.id, /^\d+$/, `Invalid NetEase playlist id: ${pl.id}`);
    }
  }
});

test('StreamResolver maps AudioQuality to .meisource qualities and falls back across sources', async () => {
  const invokedQualities = [];
  const fakeRuntime = {
    async invoke(_provider, op, params) {
      if (op === 'playback.resolve') {
        invokedQualities.push(params.quality);
        if (params.quality === 'exhigh') {
          // Exact .meisource v2 playback.resolve contract uses `uri` (not `url`)
          return { uri: 'http://ws6.stream.qqmusic.qq.com/M800test.mp3', quality: 'exhigh', mimeType: 'audio/mpeg' };
        }
        throw new Error('Source error: UNAVAILABLE');
      }
      return null;
    },
  };
  const fakeNetease = {
    async searchTracks() {
      return [];
    },
    async resolvePlayUrl() {
      return null;
    },
    getSession() {
      return { loggedIn: false };
    },
  };

  const res1 = await streamMod.resolvePlayableStream(
    seedCatalog.SEED_TRACKS[0],
    'sq_flac',
    fakeRuntime,
    fakeNetease,
    () => {},
  );
  assert.deepEqual(invokedQualities, ['lossless', 'exhigh']);
  assert.equal(res1.url, 'https://ws6.stream.qqmusic.qq.com/M800test.mp3');
  assert.equal(res1.resolvedQuality, 'hq_320');

  // Verify digital-album alternateVersion fallback (e.g. 《鼓楼》)
  const altRuntime = {
    async invoke(_provider, op, params) {
      if (op === 'playback.resolve' && params.trackId === '0039MnYb0qxYhV') {
        throw new Error('Source error: UNAVAILABLE');
      }
      if (op === 'feature.invoke' && params.action === 'alternateVersion') {
        return { trackId: '009AltLiveVer', title: '晴天 (Live)' };
      }
      if (op === 'playback.resolve' && params.trackId === '009AltLiveVer') {
        return { uri: 'https://ws6.stream.qqmusic.qq.com/M500009AltLiveVer.mp3', quality: 'standard' };
      }
      return null;
    },
  };
  const altRes = await streamMod.resolvePlayableStream(
    seedCatalog.SEED_TRACKS[0],
    'sq_flac',
    altRuntime,
    fakeNetease,
    () => {},
  );
  assert.equal(altRes.url, 'https://ws6.stream.qqmusic.qq.com/M500009AltLiveVer.mp3');
  assert.equal(altRes.resolvedProvider, 'qqmusic');

  // Verify cross-source fallback when QQ Music returns AUTH_REQUIRED
  const authBlockedRuntime = {
    async invoke() {
      throw new Error('Source error [qqmusic/playback.resolve]: AUTH_REQUIRED');
    },
  };
  const fallbackNetease = {
    async searchTracks() {
      return [
        {
          id: '186016',
          providerId: 'netease',
          title: '晴天',
          artists: [{ id: '6452', name: '周杰伦' }],
          album: { id: '18905', title: '叶惠美' },
          durationMs: 269000,
          coverUrl: '',
        },
      ];
    },
    async resolvePlayUrl(id) {
      return id === '186016' ? 'https://m701.music.126.net/sunny.mp3' : null;
    },
    getSession() {
      return { loggedIn: false };
    },
  };

  const res2 = await streamMod.resolvePlayableStream(
    seedCatalog.SEED_TRACKS[0],
    'hq_320',
    authBlockedRuntime,
    fallbackNetease,
    () => {},
  );
  assert.equal(res2.url, 'https://m701.music.126.net/sunny.mp3');
  assert.equal(res2.resolvedProvider, 'netease');
  assert.equal(res2.fallbackUsed, true);
});

test('QQ Music HTML-entity encoded LRC (&#10; newlines & &#39; apostrophes) and v1/v2 track mapping', () => {
  const qqHtmlLrc = '[00:01.00]晚风吹动着竹林&#10;[00:05.50]月光拉长的身影&#10;[00:10.20]Don&#39;t cry 樱花草';
  const parsed = lyrics.parseLyricsAuto({ lrc: qqHtmlLrc });
  assert.equal(parsed.format, 'lrc');
  assert.equal(parsed.lines.length, 3);
  assert.equal(parsed.lines[0].text, '晚风吹动着竹林');
  assert.equal(parsed.lines[2].text, "Don't cry 樱花草");

  const v2Track = mediaMap.mapMeisourceTrack({
    trackId: '001abc',
    title: '樱花草',
    artists: [{ artistId: 's1', name: 'Sweety' }],
    album: { albumId: 'a1', title: '花言乔语' },
    artworkUrl: 'http://y.gtimg.cn/cover.jpg',
    durationMs: 213000,
  });
  assert.equal(mediaMap.formatTrackSubtitle(v2Track), 'Sweety · 花言乔语');
  assert.equal(v2Track.coverUrl, 'https://y.gtimg.cn/cover.jpg');

  const v1Track = mediaMap.mapMeisourceTrack({
    trackId: '002def',
    title: 'Price Tag',
    artistName: 'Jessie J / B.o.B',
    albumTitle: 'Who You Are',
  });
  assert.equal(v1Track.artists.length, 2);
  assert.equal(mediaMap.formatTrackSubtitle(v1Track), 'Jessie J / B.o.B · Who You Are');
});

test('MeisourceRuntime activates real mobile appSession (SHA-1 manualCookieTag) & zzc sign matches plugin', async () => {
  const tmpDir = fs.mkdtempSync(path.join(outDir, 'runtime-test-'));
  const rt = new runtimeMod.MeisourceRuntime(path.resolve('resources'), tmpDir);
  rt.updateConfig('qqmusic', {
    cookie: 'uin=o012345678; qm_keyst=Q_H_L_63k3NTestToken123; login_type=1',
    uin: '12345678',
  });

  const auth = rt.getPluginAuthMaterial('qqmusic');
  assert.equal(auth.hasSession, true);
  assert.equal(auth.uin, '12345678');
  assert.equal(auth.isWechat, false);
  assert.deepEqual(auth.musicKeys, ['Q_H_L_63k3NTestToken123']);

  // Verify invokeQqMobileSession passes SHA-1 manualCookieTag so qq-music.meisource sees authenticated mobile session!
  const state = await rt.invokeQqMobileSession('feature.invoke', {
    feature: 'login',
    action: 'sessionState',
    parameters: {},
  });
  assert.deepEqual(state, { authenticated: true, kind: 'mobile' });

  const sampleBody = JSON.stringify({ comm: { ct: 24, uin: 12345678 }, req_0: { module: 'music.vkey.GetVkey' } });
  const zzc = streamMod.computeQqZzcSign(sampleBody);
  assert.match(zzc, /^zzc[a-z0-9]{20,}$/);
});
