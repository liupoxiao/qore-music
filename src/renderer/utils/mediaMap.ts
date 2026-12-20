import { AudioQuality, PlaylistSummary, Track } from '@core/types/media';

/**
 * Robust mapper for `.meisource` v1 & v2 track payloads so artist, album, duration, and cover art are never lost.
 */
export function mapMeisourceTrack(raw: any, providerId = 'qqmusic'): Track | null {
  const t = raw?.track ?? raw?.song ?? raw;
  if (!t || typeof t !== 'object') return null;
  const id = String(t.trackId ?? t.id ?? t.mid ?? t.songmid ?? '').trim();
  const title = String(t.title ?? t.name ?? t.songname ?? '').trim();
  if (!id || !title) return null;

  // Artists: support v2 [{ artistId, name }], string arrays ["Sweety"], raw singer arrays, or artistName/singerName strings
  let artists: Array<{ id: string; name: string }> = [];
  const rawArtists = t.artists ?? t.singer ?? t.singers ?? t.ar;
  if (Array.isArray(rawArtists) && rawArtists.length > 0) {
    artists = rawArtists
      .map((a: any) => {
        if (typeof a === 'string') return { id: '', name: a.trim() };
        return {
          id: String(a?.artistId ?? a?.id ?? a?.mid ?? a?.singerMID ?? ''),
          name: String(a?.name ?? a?.title ?? a?.singerName ?? '').trim(),
        };
      })
      .filter((a) => Boolean(a.name));
  }
  if (artists.length === 0) {
    const flatArtist = String(t.artistName ?? t.singerName ?? t.artist ?? t.author ?? '').trim();
    if (flatArtist) {
      artists = flatArtist
        .split(/\s*[/、,&]\s*/)
        .filter(Boolean)
        .map((name) => ({ id: '', name }));
    }
  }

  // Album: support v2 { albumId, title } or flat albumTitle / albumName
  const rawAlbum = t.album ?? t.al;
  const albumId =
    rawAlbum && typeof rawAlbum === 'object'
      ? String(rawAlbum.albumId ?? rawAlbum.id ?? rawAlbum.mid ?? '')
      : String(t.albumId ?? t.albummid ?? '');
  const albumTitle =
    rawAlbum && typeof rawAlbum === 'object'
      ? String(rawAlbum.title ?? rawAlbum.name ?? '').trim()
      : typeof rawAlbum === 'string'
        ? rawAlbum.trim()
        : String(t.albumTitle ?? t.albumName ?? t.albumname ?? '').trim();

  const rawCover = String(
    t.artworkUrl ??
      t.coverUrl ??
      (rawAlbum && typeof rawAlbum === 'object' ? rawAlbum.artworkUrl ?? rawAlbum.coverUrl ?? rawAlbum.picUrl : '') ??
      '',
  )
    .trim()
    .replace(/^http:\/\//i, 'https://');

  const rawDur = Number(t.durationMs ?? (t.interval ? Number(t.interval) * 1000 : 0));

  return {
    id,
    providerId,
    title,
    artists,
    album: {
      id: albumId,
      title: albumTitle,
      ...(rawCover ? { coverUrl: rawCover } : {}),
    },
    durationMs: Number.isFinite(rawDur) && rawDur > 0 ? rawDur : 0,
    coverUrl: rawCover,
    quality: (t.quality as AudioQuality) || 'sq_flac',
  };
}

export function mapMeisourcePlaylist(raw: any, providerId = 'qqmusic'): PlaylistSummary | null {
  const p = raw?.playlist ?? raw;
  if (!p || typeof p !== 'object') return null;
  const id = String(p.playlistId ?? p.id ?? p.tid ?? p.dissid ?? '').trim();
  const title = String(p.title ?? p.name ?? p.dissname ?? '').trim();
  if (!id || !title) return null;

  const trackCountRaw = p.trackCount ?? p.songnum ?? p.song_cnt ?? p.song_num;
  const trackCount =
    trackCountRaw !== undefined && trackCountRaw !== null && Number.isFinite(Number(trackCountRaw))
      ? Number(trackCountRaw)
      : undefined;

  return {
    id,
    providerId,
    title,
    description: String(p.description ?? p.desc ?? p.creatorName ?? '').trim(),
    coverUrl: String(p.artworkUrl ?? p.coverUrl ?? p.coverImgUrl ?? p.logo ?? '')
      .trim()
      .replace(/^http:\/\//i, 'https://'),
    trackCount,
    creatorName: String(p.creatorName ?? p.nickname ?? p.host_nick ?? '').trim(),
    isToplist: Boolean(p.isToplist || id.startsWith('chart:')),
  };
}

export function formatTrackArtists(track: Pick<Track, 'artists'>): string {
  const names = (track.artists ?? []).map((a) => (a?.name ?? '').trim()).filter(Boolean);
  return names.join(' / ');
}

export function formatTrackSubtitle(track: Pick<Track, 'artists' | 'album'>, separator = ' · '): string {
  const artistStr = formatTrackArtists(track);
  const albumStr = (track.album?.title ?? '').trim();
  if (artistStr && albumStr) return `${artistStr}${separator}${albumStr}`;
  if (artistStr) return artistStr;
  if (albumStr) return albumStr;
  return '未知歌手';
}

export function isTrackMetadataIncomplete(track: Track): boolean {
  const hasArtist = (track.artists ?? []).some((a) => Boolean(a?.name?.trim()));
  return !hasArtist || (!track.coverUrl && track.providerId === 'qqmusic');
}
