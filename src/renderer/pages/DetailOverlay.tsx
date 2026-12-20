import React, { useEffect, useMemo, useState } from 'react';
import {
  AlbumRef,
  ArtistRef,
  CommentItem,
  PlaylistSummary,
  Track,
} from '@core/types/media';
import { SEED_TRACKS } from '@renderer/data/seedCatalog';
import { GlasmioGroupedList, GlasmioListRow } from '@renderer/components/glasmio/GlasmioGroupedList';
import { SfIcon } from '@renderer/components/glasmio/SfIcons';
import { formatTrackArtists, formatTrackSubtitle, mapMeisourceTrack } from '@renderer/utils/mediaMap';
import { AccountSummaryInfo } from './LibraryPage';

export type DetailViewState =
  | { kind: 'playlist'; playlist: PlaylistSummary }
  | { kind: 'album'; album: AlbumRef & { providerId: string; artistName?: string } }
  | { kind: 'artist'; artist: ArtistRef & { providerId: string } }
  | { kind: 'comments'; track: Track; comments: CommentItem[] }
  | { kind: 'account' }
  | { kind: 'recognition' }
  | { kind: 'listen_together' }
  | null;

export interface DetailOverlayProps {
  detail: DetailViewState;
  localPlaylistTracks: Record<string, Track[]>;
  accountInfo: AccountSummaryInfo;
  syncingLibrary: boolean;
  isTrackLiked: (track: Track) => boolean;
  onToggleLikeTrack: (track: Track) => void;
  onClose: () => void;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onPlayNext: (track: Track) => void;
  onOpenWebLogin: (provider: 'qqmusic' | 'netease') => void;
  onLogoutProvider: (provider: 'qqmusic' | 'netease') => void;
  onSyncLibrary: () => void;
}

export const DetailOverlay: React.FC<DetailOverlayProps> = ({
  detail,
  localPlaylistTracks,
  accountInfo,
  syncingLibrary,
  isTrackLiked,
  onToggleLikeTrack,
  onClose,
  onPlayTrack,
  onPlayNext,
  onOpenWebLogin,
  onLogoutProvider,
  onSyncLibrary,
}) => {
  const [filterText, setFilterText] = useState('');
  const [roomCode, setRoomCode] = useState('QORE-8842');
  const [recognizing, setRecognizing] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [liveComments, setLiveComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    setFilterText('');
    if (!detail) return;

    if (detail.kind === 'playlist') {
      if (detail.playlist.providerId === 'local') {
        setTracks(localPlaylistTracks[detail.playlist.id] ?? []);
        setLoading(false);
        return;
      }

      setTracks([]);
      setLoading(true);
      const loadPl = async () => {
        try {
          if (detail.playlist.providerId === 'netease' && window.qoreDesktop?.neteasePlaylist) {
            const res = await window.qoreDesktop.neteasePlaylist(detail.playlist.id);
            if (alive && Array.isArray(res?.tracks) && res.tracks.length > 0) {
              setTracks(res.tracks);
              setLoading(false);
              return;
            }
          } else if (detail.playlist.providerId === 'qqmusic' && window.qoreDesktop?.invokeSource) {
            // Stream ALL pages of the playlist (up to 100 pages = 3,000 songs) without truncating at 60!
            const accumulated: Track[] = [];
            const seenIds = new Set<string>();
            let cursor: string | undefined;

            for (let page = 0; page < 100; page++) {
              if (!alive) return;
              const res: any = await window.qoreDesktop.invokeSource(
                'qqmusic',
                'playlist.tracks',
                cursor
                  ? { playlistId: detail.playlist.id, cursor, limit: 30 }
                  : { playlistId: detail.playlist.id, offset: 0, limit: 30 },
              );
              const items: any[] = res?.items ?? res?.tracks ?? [];
              for (const raw of items) {
                const mapped = mapMeisourceTrack(raw, 'qqmusic');
                if (mapped && !seenIds.has(mapped.id)) {
                  seenIds.add(mapped.id);
                  accumulated.push(mapped);
                }
              }
              if (alive && accumulated.length > 0) {
                setTracks([...accumulated]);
              }
              if (!res?.hasMore || !res?.nextCursor || items.length === 0) {
                break;
              }
              cursor = String(res.nextCursor);
            }

            if (alive && accumulated.length > 0) {
              setLoading(false);
              return;
            }
          }
        } catch {
          if (alive && detail.playlist.isToplist) {
            setTracks(SEED_TRACKS);
          }
        }
        if (alive) setLoading(false);
      };
      loadPl();
    } else if (detail.kind === 'album') {
      setTracks([]);
      setLoading(true);
      const loadAlbum = async () => {
        try {
          if (detail.album.providerId === 'netease' && window.qoreDesktop?.neteaseAlbumDetail) {
            const res = await window.qoreDesktop.neteaseAlbumDetail(detail.album.id);
            if (alive && Array.isArray(res?.tracks)) {
              setTracks(res.tracks);
            }
          } else if (detail.album.providerId === 'qqmusic' && window.qoreDesktop?.invokeSource) {
            const accumulated: Track[] = [];
            let cursor: string | undefined;
            for (let page = 0; page < 20; page++) {
              if (!alive) return;
              const res: any = await window.qoreDesktop.invokeSource(
                'qqmusic',
                'album.tracks',
                cursor ? { albumId: detail.album.id, cursor, limit: 30 } : { albumId: detail.album.id, offset: 0, limit: 30 },
              );
              const items: any[] = res?.items ?? [];
              const mapped = items
                .map((raw) => mapMeisourceTrack(raw, 'qqmusic'))
                .filter((t): t is Track => Boolean(t));
              accumulated.push(...mapped);
              if (alive) setTracks([...accumulated]);
              if (!res?.hasMore || !res?.nextCursor || items.length === 0) break;
              cursor = String(res.nextCursor);
            }
          }
        } catch {}
        if (alive) setLoading(false);
      };
      loadAlbum();
    } else if (detail.kind === 'artist') {
      setTracks([]);
      setLoading(true);
      const loadArtist = async () => {
        try {
          if (detail.artist.providerId === 'netease' && window.qoreDesktop?.neteaseArtistDetail) {
            const res = await window.qoreDesktop.neteaseArtistDetail(detail.artist.id);
            if (alive && Array.isArray(res?.hotTracks)) {
              setTracks(res.hotTracks);
            }
          } else if (detail.artist.providerId === 'qqmusic' && window.qoreDesktop?.invokeSource) {
            const res: any = await window.qoreDesktop.invokeSource('qqmusic', 'artist.tracks', {
              artistId: detail.artist.id,
              offset: 0,
              limit: 30,
            });
            const mapped = (res?.items ?? [])
              .map((raw: any) => mapMeisourceTrack(raw, 'qqmusic'))
              .filter((t: Track | null): t is Track => Boolean(t));
            if (alive) setTracks(mapped);
          }
        } catch {}
        if (alive) setLoading(false);
      };
      loadArtist();
    } else if (detail.kind === 'comments') {
      setLiveComments(detail.comments);
      setLoading(true);
      const loadComments = async () => {
        try {
          if (detail.track.providerId === 'netease' && window.qoreDesktop?.neteaseComments) {
            const res = await window.qoreDesktop.neteaseComments(detail.track.id);
            const combined = [...(res?.hot ?? []), ...(res?.latest ?? [])];
            if (alive && combined.length > 0) {
              setLiveComments(combined);
              setLoading(false);
              return;
            }
          } else if (detail.track.providerId === 'qqmusic' && window.qoreDesktop?.invokeSource) {
            const res: any = await window.qoreDesktop.invokeSource('qqmusic', 'feature.invoke', {
              feature: 'social',
              action: 'comments',
              parameters: { contentType: 'track', contentId: detail.track.id, sortType: 'hot', pageNo: 1, pageSize: 25 },
            });
            if (alive && Array.isArray(res?.comments) && res.comments.length > 0) {
              setLiveComments(
                res.comments.map((c: any) => ({
                  id: String(c.commentId),
                  userNickname: c.user?.nickname ?? '音乐听众',
                  userAvatarUrl: c.user?.avatarUrl ?? '',
                  content: c.content ?? '',
                  timeMs: Number(c.time ?? Date.now()),
                  likedCount: Number(c.likedCount ?? 0),
                  liked: Boolean(c.liked),
                  replyCount: Number(c.replyCount ?? 0),
                })),
              );
              setLoading(false);
              return;
            }
          }
        } catch {}
        if (alive) setLoading(false);
      };
      loadComments();
    }

    return () => {
      alive = false;
    };
  }, [detail, localPlaylistTracks]);

  const filteredTracks = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artists.some((a) => a.name.toLowerCase().includes(q)) ||
        t.album.title.toLowerCase().includes(q),
    );
  }, [filterText, tracks]);

  if (!detail) return null;

  const isCollectionKind = detail.kind === 'playlist' || detail.kind === 'album' || detail.kind === 'artist';
  const collectionTitle =
    detail.kind === 'playlist'
      ? detail.playlist.title
      : detail.kind === 'album'
        ? detail.album.title
        : detail.kind === 'artist'
          ? detail.artist.name
          : '';
  const collectionSubtitle =
    detail.kind === 'playlist'
      ? detail.playlist.description || 'Qore Music 精选曲目'
      : detail.kind === 'album'
        ? detail.album.artistName || '收藏专辑'
        : detail.kind === 'artist'
          ? '热门代表曲目'
          : '';
  const collectionCover =
    detail.kind === 'playlist'
      ? detail.playlist.coverUrl || tracks[0]?.coverUrl
      : detail.kind === 'album'
        ? detail.album.coverUrl || tracks[0]?.coverUrl
        : detail.kind === 'artist'
          ? detail.artist.avatarUrl
          : '';
  const expectedTotal =
    detail.kind === 'playlist' && detail.playlist.trackCount ? detail.playlist.trackCount : undefined;
  const collectionBadge =
    detail.kind === 'playlist'
      ? `${detail.playlist.isToplist ? '官方排行榜' : '歌单'} · ${detail.playlist.providerId.toUpperCase()}`
      : detail.kind === 'album'
        ? `专辑 · ${detail.album.providerId.toUpperCase()}`
        : detail.kind === 'artist'
          ? `歌手 · ${detail.artist.providerId.toUpperCase()}`
          : '';

  return (
    <div style={{ padding: '4px 24px 168px' }}>
      <div style={{ marginBottom: '16px' }}>
        <button
          onClick={onClose}
          style={{
            padding: '7px 14px',
            borderRadius: '999px',
            background: 'var(--bg-surface)',
            border: '1px solid var(--divider)',
            fontSize: '13px',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <SfIcon name="chevronBack" size={14} /> 返回
        </button>
      </div>

      {isCollectionKind && (
        <>
          <div style={{ display: 'flex', gap: '22px', alignItems: 'flex-end', marginBottom: '24px', flexWrap: 'wrap' }}>
            <div
              style={{
                width: '180px',
                height: '180px',
                borderRadius: detail.kind === 'artist' ? '999px' : '18px',
                background: collectionCover
                  ? `url("${collectionCover}") center/cover no-repeat`
                  : 'linear-gradient(135deg, #FF3B30, #5E5CE6)',
                boxShadow: '0 14px 30px rgba(0,0,0,0.18)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {!collectionCover && <SfIcon name="library" size={56} color="rgba(255,255,255,0.88)" />}
            </div>
            <div style={{ flex: 1, minWidth: '240px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent)', marginBottom: '6px' }}>
                {collectionBadge}
              </div>
              <h1 style={{ margin: '0 0 8px', fontSize: '30px', fontWeight: 800 }}>{collectionTitle}</h1>
              <div style={{ fontSize: '13.5px', color: 'var(--text-secondary)', marginBottom: '14px' }}>
                {collectionSubtitle}
              </div>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  disabled={filteredTracks.length === 0}
                  onClick={() => filteredTracks[0] && onPlayTrack(filteredTracks[0], filteredTracks)}
                  style={{
                    padding: '9px 22px',
                    borderRadius: '999px',
                    background: 'var(--accent)',
                    color: '#FFFFFF',
                    fontSize: '14px',
                    fontWeight: 700,
                    opacity: filteredTracks.length === 0 ? 0.5 : 1,
                  }}
                >
                  ▶ 播放全部 ({filteredTracks.length})
                </button>
                <input
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="列表内搜索定位…"
                  style={{
                    padding: '8px 14px',
                    borderRadius: '999px',
                    border: '1px solid var(--divider)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                    fontSize: '13px',
                    outline: 'none',
                  }}
                />
                {loading && (
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    正在拉取完整曲目 ({tracks.length}
                    {expectedTotal ? ` / ${expectedTotal}` : ''} 首)…
                  </span>
                )}
              </div>
            </div>
          </div>

          {filteredTracks.length > 0 ? (
            <GlasmioGroupedList header={`曲目列表 (${filteredTracks.length} 首)`}>
              {filteredTracks.map((track, idx) => {
                const liked = isTrackLiked(track);
                return (
                  <GlasmioListRow
                    key={`${track.providerId}-${track.id}-${idx}`}
                    icon="musicNote"
                    iconBg="linear-gradient(135deg, #FF3B30, #FF9F0A)"
                    coverUrl={track.coverUrl}
                    title={track.title}
                    subtitle={formatTrackSubtitle(track)}
                    trailing={
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} onClick={(e) => e.stopPropagation()}>
                        <button
                          aria-label={liked ? '取消喜欢' : '喜欢'}
                          onClick={() => onToggleLikeTrack(track)}
                          style={{
                            width: '30px',
                            height: '30px',
                            borderRadius: '999px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <SfIcon name="heart" size={16} color={liked ? '#FF2D55' : 'var(--text-tertiary)'} filled={liked} />
                        </button>
                        <button
                          onClick={() => onPlayNext(track)}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '999px',
                            background: 'var(--bg-surface-subtle)',
                            fontSize: '12px',
                          }}
                        >
                          插播
                        </button>
                      </div>
                    }
                    isLast={idx === filteredTracks.length - 1}
                    onClick={() => onPlayTrack(track, filteredTracks)}
                  />
                );
              })}
            </GlasmioGroupedList>
          ) : (
            <GlasmioGroupedList>
              <GlasmioListRow
                icon="info"
                iconBg="#8E8E93"
                title={loading ? '正在加载歌单曲目…' : '暂无曲目'}
                subtitle={loading ? '请稍候，正在从音源服务器同步完整列表' : '该歌单尚未添加歌曲，或需要登录对应音源账号后查看'}
                isLast
              />
            </GlasmioGroupedList>
          )}
        </>
      )}

      {detail.kind === 'comments' && (
        <>
          <h1 style={{ margin: '0 0 6px', fontSize: '28px', fontWeight: 800 }}>歌曲评论与百科</h1>
          <div style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '20px' }}>
            {detail.track.title} — {formatTrackArtists(detail.track) || '未知歌手'}
          </div>
          <GlasmioGroupedList header="歌曲百科（SongWiki）">
            <GlasmioListRow icon="info" iconBg="#5856D6" title="专辑" value={detail.track.album.title || '单曲'} />
            <GlasmioListRow icon="sparkles" iconBg="#FF9500" title="音源与音质" value={`${detail.track.providerId.toUpperCase()} · ${detail.track.quality ?? 'SQ'}`} isLast />
          </GlasmioGroupedList>
          <GlasmioGroupedList header={`精彩热评 (${liveComments.length})${loading ? ' · 加载中…' : ''}`}>
            {liveComments.map((c, idx) => (
              <GlasmioListRow
                key={c.id}
                icon="person"
                iconBg="#0A84FF"
                coverUrl={c.userAvatarUrl}
                title={c.userNickname}
                subtitle={c.content}
                value={`♥ ${c.likedCount}`}
                isLast={idx === liveComments.length - 1}
              />
            ))}
          </GlasmioGroupedList>
        </>
      )}

      {detail.kind === 'account' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
            <h1 style={{ margin: 0, fontSize: '30px', fontWeight: 800 }}>账号中心与 VIP 会员状态</h1>
            <button
              onClick={onSyncLibrary}
              disabled={syncingLibrary}
              style={{
                padding: '7px 15px',
                borderRadius: '999px',
                background: 'var(--accent)',
                color: '#FFFFFF',
                fontSize: '13px',
                fontWeight: 700,
              }}
            >
              {syncingLibrary ? '正在全量同步曲库…' : '↻ 刷新 VIP 与全量歌单'}
            </button>
          </div>

          <GlasmioGroupedList header="音源账号与会员权益（支持无损 FLAC / Hi-Res 与全量歌单同步）">
            <GlasmioListRow
              icon="person"
              iconBg="#34C759"
              coverUrl={accountInfo.qqAvatarUrl}
              title={
                accountInfo.qqLoggedIn
                  ? `QQ 音乐 · ${accountInfo.qqNickname || '已登录'}`
                  : 'QQ 音乐账号（未登录）'
              }
              subtitle={
                accountInfo.qqLoggedIn
                  ? accountInfo.qqVipLabel
                    ? `已识别会员权益：${accountInfo.qqVipLabel} · 支持 VIP 完整曲长与无损音质`
                    : '已登录普通账号 · 若刚开通绿钻/超级会员可点击「重新登录」刷新 Cookie'
                  : '支持 QQ / 微信扫码登录，自动识别绿钻豪华版 / 超级会员'
              }
              trailing={
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} onClick={(e) => e.stopPropagation()}>
                  {accountInfo.qqLoggedIn && accountInfo.qqVipLabel && (
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        background: 'linear-gradient(135deg, #28C76F, #11998E)',
                        color: '#FFFFFF',
                        fontSize: '11.5px',
                        fontWeight: 800,
                      }}
                    >
                      {accountInfo.qqVipLabel}
                    </span>
                  )}
                  <button
                    onClick={() => onOpenWebLogin('qqmusic')}
                    style={{
                      padding: '6px 13px',
                      borderRadius: '999px',
                      background: 'var(--accent)',
                      color: '#FFFFFF',
                      fontSize: '12.5px',
                      fontWeight: 700,
                    }}
                  >
                    {accountInfo.qqLoggedIn ? '重新登录' : '扫码登录'}
                  </button>
                  {accountInfo.qqLoggedIn && (
                    <button
                      onClick={() => onLogoutProvider('qqmusic')}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '999px',
                        background: 'var(--bg-surface-subtle)',
                        fontSize: '12.5px',
                        fontWeight: 600,
                      }}
                    >
                      退出
                    </button>
                  )}
                </div>
              }
            />
            <GlasmioListRow
              icon="person"
              iconBg="#FF3B30"
              coverUrl={accountInfo.neteaseAvatarUrl}
              title={
                accountInfo.neteaseLoggedIn
                  ? `网易云音乐 · ${accountInfo.neteaseNickname || '已登录'}`
                  : '网易云音乐账号（未登录）'
              }
              subtitle={
                accountInfo.neteaseLoggedIn
                  ? accountInfo.neteaseVipLabel
                    ? `已识别会员权益：${accountInfo.neteaseVipLabel} · 支持黑胶 VIP 完整曲长与无损音质`
                    : '已登录普通账号 · 自动同步红心曲目、全部歌单与云盘'
                  : '支持二维码 / 手机号 / QQ / 微信登录，自动识别黑胶 VIP / SVIP'
              }
              trailing={
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} onClick={(e) => e.stopPropagation()}>
                  {accountInfo.neteaseLoggedIn && accountInfo.neteaseVipLabel && (
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        background: 'linear-gradient(135deg, #FF512F, #DD2476)',
                        color: '#FFFFFF',
                        fontSize: '11.5px',
                        fontWeight: 800,
                      }}
                    >
                      {accountInfo.neteaseVipLabel}
                    </span>
                  )}
                  <button
                    onClick={() => onOpenWebLogin('netease')}
                    style={{
                      padding: '6px 13px',
                      borderRadius: '999px',
                      background: 'var(--accent)',
                      color: '#FFFFFF',
                      fontSize: '12.5px',
                      fontWeight: 700,
                    }}
                  >
                    {accountInfo.neteaseLoggedIn ? '重新登录' : '网页登录'}
                  </button>
                  {accountInfo.neteaseLoggedIn && (
                    <button
                      onClick={() => onLogoutProvider('netease')}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '999px',
                        background: 'var(--bg-surface-subtle)',
                        fontSize: '12.5px',
                        fontWeight: 600,
                      }}
                    >
                      退出
                    </button>
                  )}
                </div>
              }
              isLast
            />
          </GlasmioGroupedList>
        </>
      )}

      {detail.kind === 'recognition' && (
        <div style={{ maxWidth: '520px' }}>
          <h1 style={{ margin: '0 0 16px', fontSize: '30px', fontWeight: 800 }}>听歌识曲</h1>
          <GlasmioGroupedList>
            <GlasmioListRow
              icon="sparkles"
              iconBg="#FF3B30"
              title={recognizing ? '正在聆听环境音频…' : '点击开始识别周围正在播放的歌曲'}
              subtitle="支持麦克风与系统音频指纹识别入口"
              trailing={
                <button
                  onClick={() => setRecognizing((r) => !r)}
                  style={{
                    padding: '7px 16px',
                    borderRadius: '999px',
                    background: 'var(--accent)',
                    color: '#FFFFFF',
                    fontSize: '13px',
                    fontWeight: 700,
                  }}
                >
                  {recognizing ? '停止' : '开始识曲'}
                </button>
              }
              isLast
            />
          </GlasmioGroupedList>
        </div>
      )}

      {detail.kind === 'listen_together' && (
        <div style={{ maxWidth: '520px' }}>
          <h1 style={{ margin: '0 0 16px', fontSize: '30px', fontWeight: 800 }}>一起听</h1>
          <GlasmioGroupedList header="房间同步">
            <GlasmioListRow
              icon="heart"
              iconBg="#FF2D55"
              title="当前房间邀请码"
              subtitle="将邀请码发给好友即可实时同步歌单与进度"
              value={roomCode}
              trailing={
                <button
                  onClick={() => setRoomCode(`QORE-${Math.floor(1000 + Math.random() * 9000)}`)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '999px',
                    background: 'var(--bg-surface-subtle)',
                    fontSize: '12.5px',
                    fontWeight: 600,
                  }}
                >
                  刷新房间
                </button>
              }
              isLast
            />
          </GlasmioGroupedList>
        </div>
      )}
    </div>
  );
};
