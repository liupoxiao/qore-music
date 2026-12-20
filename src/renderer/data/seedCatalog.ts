import { PlaylistSummary, Track } from '@core/types/media';

/**
 * Rich AMLL TTML demo karaoke lyrics showcasing every v1.1.0 PR #3 feature:
 * - Per-word timing for smooth horizontal sweep + 250ms first-word early lift
 * - Independent harmony lines (`ttm:role="x-bg"`)
 * - Parallel overlapping lines (anchored to earliest unfinished line)
 * - Translation (`x-translation`) + Romanization (`x-roman`)
 */
export const DEMO_KARAOKE_TTML = `<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata">
<body><div>
  <p begin="00:01.000" end="00:06.200">
    <span begin="00:01.000" end="00:01.600">故</span><span begin="00:01.600" end="00:02.150">事</span><span begin="00:02.150" end="00:02.700">的</span><span begin="00:02.700" end="00:03.300">小</span><span begin="00:03.300" end="00:03.950">黄</span><span begin="00:03.950" end="00:05.800">花</span>
    <span ttm:role="x-roman">gù shì de xiǎo huáng huā</span>
    <span ttm:role="x-translation">The little yellow flower of our story</span>
  </p>
  <p begin="00:06.400" end="00:11.600">
    <span begin="00:06.400" end="00:07.000">从</span><span begin="00:07.000" end="00:07.550">出</span><span begin="00:07.550" end="00:08.150">生</span><span begin="00:08.150" end="00:08.800">那</span><span begin="00:08.800" end="00:09.400">年</span><span begin="00:09.400" end="00:10.000">就</span><span begin="00:10.000" end="00:10.700">飘</span><span begin="00:10.700" end="00:11.400">着</span>
    <span ttm:role="x-roman">cóng chū shēng nà nián jiù piāo zhe</span>
    <span ttm:role="x-translation">Has been drifting since the year we were born</span>
  </p>
  <p begin="00:12.000" end="00:16.800">
    <span begin="00:12.000" end="00:12.600">童</span><span begin="00:12.600" end="00:13.200">年</span><span begin="00:13.200" end="00:13.750">的</span><span begin="00:13.750" end="00:14.350">荡</span><span begin="00:14.350" end="00:15.050">秋</span><span begin="00:15.050" end="00:16.400">千</span>
    <span ttm:role="x-roman">tóng nián de dàng qiū qiān</span>
    <span ttm:role="x-translation">The swings of childhood days</span>
    <span ttm:role="x-bg" begin="00:14.800" end="00:17.200">(随记忆一直晃到现在)</span>
  </p>
  <p begin="00:17.000" end="00:22.400">
    <span begin="00:17.000" end="00:17.650">吹</span><span begin="00:17.650" end="00:18.250">着</span><span begin="00:18.250" end="00:18.900">前</span><span begin="00:18.900" end="00:19.550">奏</span><span begin="00:19.550" end="00:20.200">望</span><span begin="00:20.200" end="00:20.850">着</span><span begin="00:20.850" end="00:22.100">天空</span>
    <span ttm:role="x-roman">chuī zhe qián zòu wàng zhe tiān kōng</span>
    <span ttm:role="x-translation">Humming the prelude while gazing at the sky</span>
  </p>
  <p begin="00:21.400" end="00:26.500" ttm:agent="v2">
    <span begin="00:21.400" end="00:22.200">我想起</span><span begin="00:22.200" end="00:23.100">花瓣</span><span begin="00:23.100" end="00:24.100">试着</span><span begin="00:24.100" end="00:26.200">掉落</span>
    <span ttm:role="x-roman">wǒ xiǎng qǐ huā bàn shì zhe diào luò</span>
    <span ttm:role="x-translation">I recall the petals gently trying to fall</span>
  </p>
  <p begin="00:26.800" end="00:32.200">
    <span begin="00:26.800" end="00:27.500">为你</span><span begin="00:27.500" end="00:28.200">翘课</span><span begin="00:28.200" end="00:28.800">的</span><span begin="00:28.800" end="00:29.500">那</span><span begin="00:29.500" end="00:30.200">一</span><span begin="00:30.200" end="00:31.800">天</span>
    <span ttm:role="x-roman">wèi nǐ qiào kè de nà yī tiān</span>
    <span ttm:role="x-translation">The day I skipped class just for you</span>
  </p>
  <p begin="00:32.500" end="00:38.400">
    <span begin="00:32.500" end="00:33.300">花落</span><span begin="00:33.300" end="00:34.000">的</span><span begin="00:34.000" end="00:34.800">那</span><span begin="00:34.800" end="00:35.600">一</span><span begin="00:35.600" end="00:38.000">天</span>
    <span ttm:role="x-roman">huā luò de nà yī tiān</span>
    <span ttm:role="x-translation">The day the blossoms softly fell</span>
  </p>
</div></body>
</tt>`;

export const SEED_TRACKS: Track[] = [
  {
    id: '0039MnYb0qxYhV',
    providerId: 'qqmusic',
    title: '晴天 (Remastered)',
    artists: [{ id: '0025NhlN2yWrP4', name: '周杰伦' }],
    album: { id: '000MkMni19ClKG', title: '叶惠美' },
    durationMs: 269_000,
    coverUrl: '',
    quality: 'hires',
    availableQualities: ['standard_128', 'hq_320', 'sq_flac', 'hires'],
    liked: true,
    lyricHint: DEMO_KARAOKE_TTML,
  },
  {
    id: '001zMQr71F1Qo8',
    providerId: 'qqmusic',
    title: '夜曲',
    artists: [{ id: '0025NhlN2yWrP4', name: '周杰伦' }],
    album: { id: '0024bjiL2aocxT', title: '十一月的萧邦' },
    durationMs: 226_000,
    coverUrl: '',
    quality: 'sq_flac',
    availableQualities: ['standard_128', 'hq_320', 'sq_flac'],
    lyricHint: DEMO_KARAOKE_TTML,
  },
  {
    id: '002B2EAA3brD5b',
    providerId: 'qqmusic',
    title: '修炼爱情',
    artists: [{ id: '001BLpXF2DyJe2', name: '林俊杰' }],
    album: { id: '000f01724fd7bd', title: '因你而在' },
    durationMs: 287_000,
    coverUrl: '',
    quality: 'hires',
    availableQualities: ['standard_128', 'hq_320', 'sq_flac', 'hires'],
    liked: true,
    lyricHint: DEMO_KARAOKE_TTML,
  },
  {
    id: '000aHmbL2aPXWH',
    providerId: 'qqmusic',
    title: '泡沫',
    artists: [{ id: '001fNHEf1SFEFN', name: 'G.E.M. 邓紫棋' }],
    album: { id: '003RMaRI1iFoYd', title: 'Xposed' },
    durationMs: 258_000,
    coverUrl: '',
    quality: 'sq_flac',
    availableQualities: ['standard_128', 'hq_320', 'sq_flac'],
    lyricHint: DEMO_KARAOKE_TTML,
  },
  {
    id: '001J5QJL1pRQYB',
    providerId: 'qqmusic',
    title: '特别的人',
    artists: [{ id: '000CK5xN3yZDJt', name: '方大同' }],
    album: { id: '002fRO0N4FjpQ5', title: '危险世界' },
    durationMs: 259_000,
    coverUrl: '',
    quality: 'sq_flac',
    availableQualities: ['standard_128', 'hq_320', 'sq_flac'],
    lyricHint: DEMO_KARAOKE_TTML,
  },
  {
    id: '004Z8Ihr0JIu5s',
    providerId: 'qqmusic',
    title: '光年之外',
    artists: [{ id: '001fNHEf1SFEFN', name: 'G.E.M. 邓紫棋' }],
    album: { id: '001234567890ab', title: '太空旅客' },
    durationMs: 235_000,
    coverUrl: '',
    quality: 'hires',
    availableQualities: ['standard_128', 'hq_320', 'sq_flac', 'hires'],
    lyricHint: DEMO_KARAOKE_TTML,
  },
];

export const SEED_PLAYLISTS: PlaylistSummary[] = [
  {
    id: 'chart:4',
    providerId: 'qqmusic',
    title: '流行指数榜',
    description: 'QQ 音乐巅峰榜 · 每日实时更新',
    coverUrl: '',
    trackCount: 100,
    isToplist: true,
  },
  {
    id: 'chart:26',
    providerId: 'qqmusic',
    title: '热歌榜',
    description: '全网热度最高华语与流行单曲',
    coverUrl: '',
    trackCount: 100,
    isToplist: true,
  },
  {
    id: 'chart:27',
    providerId: 'qqmusic',
    title: '新歌榜',
    description: '近期发行潜力新歌速递',
    coverUrl: '',
    trackCount: 100,
    isToplist: true,
  },
  {
    id: 'chart:62',
    providerId: 'qqmusic',
    title: '飙升榜',
    description: 'QQ 音乐近期热度飙升最快单曲',
    coverUrl: '',
    trackCount: 100,
    isToplist: true,
  },
  {
    id: 'chart:57',
    providerId: 'qqmusic',
    title: '电音榜',
    description: '潮流电子与律动合成器精选',
    coverUrl: '',
    trackCount: 100,
    isToplist: true,
  },
  {
    id: '19723756',
    providerId: 'netease',
    title: '云音乐飙升榜',
    description: '网易云音乐每日实时更新飙升曲目',
    coverUrl: '',
    trackCount: 100,
    isToplist: true,
  },
];
