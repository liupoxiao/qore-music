import React, { useState } from 'react';
import {
  AlbumRef,
  ArtistRef,
  DownloadTask,
  HistoryEntry,
  PlaylistSummary,
  Track,
} from '@core/types/media';
import { GlasmioGroupedList, GlasmioListRow } from '@renderer/components/glasmio/GlasmioGroupedList';
import { SfIcon } from '@renderer/components/glasmio/SfIcons';
import { formatTrackSubtitle } from '@renderer/utils/mediaMap';

export type LibrarySubPage =
  | 'root'
  | 'liked'
  | 'playlists'
  | 'albums'
  | 'artists'
  | 'podcasts'
  | 'downloads'
  | 'cloud'
  | 'history'
  | 'local';

export interface AccountSummaryInfo {
  qqLoggedIn: boolean;
  qqNickname?: string;
  qqAvatarUrl?: string;
  qqIsVip?: boolean;
  qqVipLabel?: string;
  neteaseLoggedIn: boolean;
  neteaseNickname?: string;
  neteaseAvatarUrl?: string;
  neteaseIsVip?: boolean;
  neteaseVipLabel?: string;
}

export interface LibraryPageProps {
  subPage: LibrarySubPage;
  onChangeSubPage: (page: LibrarySubPage) => void;
  likedTracks: Track[];
  playlists: PlaylistSummary[];
  savedAlbums: Array<AlbumRef & { providerId: string; artistName?: string; trackCount?: number }>;
  followedArtists: Array<ArtistRef & { providerId: string }>;
  cloudTracks: Track[];
  history: HistoryEntry[];
  downloads: DownloadTask[];
  localFolders: string[];
  localTracks: Track[];
  syncingLibrary: boolean;
  accountInfo: AccountSummaryInfo;
  isTrackLiked: (track: Track) => boolean;
  onToggleLikeTrack: (track: Track) => void;
  onSyncLibrary: () => void;
  onCreateLocalPlaylist: (title: string) => void;
  onDeleteLocalPlaylist: (playlistId: string) => void;
  onAddLocalFolder: () => void;
  onRescanLocal: () => void;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onPlayNext: (track: Track) => void;
  onOpenPlaylist: (pl: PlaylistSummary) => void;
  onOpenAlbum: (album: AlbumRef & { providerId: string; artistName?: string }) => void;
  onOpenArtist: (artist: ArtistRef & { providerId: string }) => void;
  onRemoveDownload: (id: string) => void;
  onOpenSpecialRoute: (route: 'account' | 'recognition' | 'listen_together') => void;
}

const COVER_GRADIENTS = [
  'linear-gradient(135deg, #FF3B30, #5E5CE6)',
  'linear-gradient(135deg, #0A84FF, #30D158)',
  'linear-gradient(135deg, #BF5AF2, #FF375F)',
  'linear-gradient(135deg, #FF9500, #FF2D55)',
  'linear-gradient(135deg, #5856D6, #32ADE6)',
  'linear-gradient(135deg, #34C759, #00C7BE)',
];

function providerBadge(providerId: string): string {
  if (providerId === 'qqmusic') return 'QQ 音乐';
  if (providerId === 'netease') return '网易云';
  if (providerId === 'local') return '本地';
  return providerId.toUpperCase();
}

export const LibraryPage: React.FC<LibraryPageProps> = ({
  subPage,
  onChangeSubPage,
  likedTracks,
  playlists,
  savedAlbums,
  followedArtists,
  cloudTracks,
  history,
  downloads,
  localFolders,
  localTracks,
  syncingLibrary,
  accountInfo,
  isTrackLiked,
  onToggleLikeTrack,
  onSyncLibrary,
  onCreateLocalPlaylist,
  onDeleteLocalPlaylist,
  onAddLocalFolder,
  onRescanLocal,
  onPlayTrack,
  onPlayNext,
  onOpenPlaylist,
  onOpenAlbum,
  onOpenArtist,
  onRemoveDownload,
  onOpenSpecialRoute,
}) => {
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');

  const anyLoggedIn = accountInfo.qqLoggedIn || accountInfo.neteaseLoggedIn;

  const renderTrackRows = (tracks: Track[], headerText: string) => (
    <GlasmioGroupedList header={headerText}>
      {tracks.map((track, idx) => {
        const liked = isTrackLiked(track);
        return (
          <GlasmioListRow
            key={`${track.providerId}-${track.id}-${idx}`}
            icon="musicNote"
            iconBg="linear-gradient(135deg, #FF3B30, #FF9F0A)"
            coverUrl={track.coverUrl}
            title={track.title}
            subtitle={formatTrackSubtitle(track)}
            value={track.localPath ? '本地' : providerBadge(track.providerId)}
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
                    fontWeight: 600,
                  }}
                >
                  插播
                </button>
              </div>
            }
            isLast={idx === tracks.length - 1}
            onClick={() => onPlayTrack(track, tracks)}
          />
        );
      })}
    </GlasmioGroupedList>
  );

  if (subPage !== 'root') {
    const titleMap: Record<Exclude<LibrarySubPage, 'root'>, string> = {
      liked: '我喜欢的歌曲',
      playlists: '自建与收藏歌单',
      albums: '收藏专辑与关注歌手',
      artists: '关注歌手',
      podcasts: '播客与电台',
      downloads: '已下载管理',
      cloud: '云盘音乐',
      history: '播放历史',
      local: '本地音乐库',
    };

    return (
      <div style={{ padding: '4px 24px 168px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              onClick={() => onChangeSubPage('root')}
              style={{
                padding: '6px 12px',
                borderRadius: '999px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--divider)',
                fontSize: '13px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <SfIcon name="chevronBack" size={14} /> 媒体库
            </button>
            <h1 style={{ margin: 0, fontSize: '28px', fontWeight: 800 }}>{titleMap[subPage]}</h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {(subPage === 'liked' || subPage === 'playlists' || subPage === 'albums' || subPage === 'cloud') && (
              <button
                onClick={onSyncLibrary}
                disabled={syncingLibrary}
                style={{
                  padding: '7px 14px',
                  borderRadius: '999px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--divider)',
                  fontSize: '12.5px',
                  fontWeight: 600,
                }}
              >
                {syncingLibrary ? '正在同步账号数据…' : '↻ 同步账号数据'}
              </button>
            )}
            {subPage === 'playlists' && (
              <button
                onClick={() => setCreatingPlaylist((v) => !v)}
                style={{
                  padding: '7px 14px',
                  borderRadius: '999px',
                  background: 'var(--accent)',
                  color: '#FFFFFF',
                  fontSize: '12.5px',
                  fontWeight: 700,
                }}
              >
                + 新建歌单
              </button>
            )}
          </div>
        </div>

        {/* Account sync prompt when not logged in */}
        {!anyLoggedIn && (subPage === 'liked' || subPage === 'playlists' || subPage === 'albums' || subPage === 'cloud') && (
          <GlasmioGroupedList>
            <GlasmioListRow
              icon="person"
              iconBg="#0A84FF"
              title="登录音源账号以同步云端曲库"
              subtitle="支持 QQ 音乐与网易云音乐扫码登录，自动同步红心歌曲、自建/收藏歌单、收藏专辑与云盘音乐"
              trailing={
                <button
                  onClick={() => onOpenSpecialRoute('account')}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '999px',
                    background: 'var(--accent)',
                    color: '#FFFFFF',
                    fontSize: '12.5px',
                    fontWeight: 700,
                  }}
                >
                  去登录
                </button>
              }
              isLast
            />
          </GlasmioGroupedList>
        )}

        {/* SUBPAGE: PLAYLISTS (歌单) */}
        {subPage === 'playlists' && (
          <>
            {creatingPlaylist && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const t = newPlaylistTitle.trim();
                  if (!t) return;
                  onCreateLocalPlaylist(t);
                  setNewPlaylistTitle('');
                  setCreatingPlaylist(false);
                }}
                style={{
                  display: 'flex',
                  gap: '10px',
                  padding: '12px 14px',
                  marginBottom: '18px',
                  borderRadius: '16px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--divider)',
                }}
              >
                <input
                  value={newPlaylistTitle}
                  onChange={(e) => setNewPlaylistTitle(e.target.value)}
                  placeholder="输入新歌单名称…"
                  autoFocus
                  style={{
                    flex: 1,
                    border: 'none',
                    outline: 'none',
                    background: 'transparent',
                    color: 'var(--text-primary)',
                    fontSize: '14px',
                  }}
                />
                <button
                  type="submit"
                  style={{
                    padding: '6px 14px',
                    borderRadius: '999px',
                    background: 'var(--accent)',
                    color: '#FFFFFF',
                    fontSize: '12.5px',
                    fontWeight: 700,
                  }}
                >
                  创建
                </button>
              </form>
            )}

            {playlists.length > 0 ? (
              <>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))',
                    gap: '16px',
                    marginBottom: '24px',
                  }}
                >
                  {playlists.map((pl, idx) => (
                    <div
                      key={`grid-${pl.providerId}-${pl.id}`}
                      onClick={() => onOpenPlaylist(pl)}
                      style={{ cursor: 'pointer' }}
                    >
                      <div
                        style={{
                          width: '100%',
                          aspectRatio: '1 / 1',
                          borderRadius: '14px',
                          background: pl.coverUrl
                            ? `url("${pl.coverUrl}") center/cover no-repeat`
                            : COVER_GRADIENTS[idx % COVER_GRADIENTS.length],
                          boxShadow: '0 8px 20px rgba(0,0,0,0.14)',
                          marginBottom: '8px',
                          position: 'relative',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                        }}
                      >
                        {!pl.coverUrl && <SfIcon name="library" size={34} color="rgba(255,255,255,0.88)" />}
                        <span
                          style={{
                            position: 'absolute',
                            left: '8px',
                            top: '8px',
                            fontSize: '10px',
                            fontWeight: 700,
                            color: '#FFFFFF',
                            background: 'rgba(0,0,0,0.38)',
                            backdropFilter: 'blur(6px)',
                            padding: '2px 7px',
                            borderRadius: '999px',
                          }}
                        >
                          {providerBadge(pl.providerId)}
                        </span>
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 600, lineHeight: 1.3 }}>{pl.title}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {pl.trackCount !== undefined ? `${pl.trackCount} 首` : pl.creatorName || '精选歌单'}
                      </div>
                    </div>
                  ))}
                </div>

                <GlasmioGroupedList header={`全部歌单 (${playlists.length} 个)`}>
                  {playlists.map((pl, idx) => (
                    <GlasmioListRow
                      key={`row-${pl.providerId}-${pl.id}`}
                      icon="library"
                      iconBg={COVER_GRADIENTS[idx % COVER_GRADIENTS.length]}
                      coverUrl={pl.coverUrl}
                      title={pl.title}
                      subtitle={pl.description || pl.creatorName || providerBadge(pl.providerId)}
                      value={pl.trackCount !== undefined ? `${pl.trackCount} 首` : providerBadge(pl.providerId)}
                      trailing={
                        pl.providerId === 'local' ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteLocalPlaylist(pl.id);
                            }}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '999px',
                              background: 'var(--bg-surface-subtle)',
                              fontSize: '12px',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            删除
                          </button>
                        ) : undefined
                      }
                      showChevron
                      isLast={idx === playlists.length - 1}
                      onClick={() => onOpenPlaylist(pl)}
                    />
                  ))}
                </GlasmioGroupedList>
              </>
            ) : (
              <GlasmioGroupedList>
                <GlasmioListRow
                  icon="info"
                  iconBg="#8E8E93"
                  title="暂无歌单"
                  subtitle="点击右上角「+ 新建歌单」或登录音源账号同步云端歌单"
                  isLast
                />
              </GlasmioGroupedList>
            )}
          </>
        )}

        {/* SUBPAGE: LIKED TRACKS (我喜欢的歌曲) */}
        {subPage === 'liked' && (
          <>
            {likedTracks.length > 0 && (
              <div style={{ marginBottom: '16px' }}>
                <button
                  onClick={() => onPlayTrack(likedTracks[0], likedTracks)}
                  style={{
                    padding: '9px 22px',
                    borderRadius: '999px',
                    background: 'var(--accent)',
                    color: '#FFFFFF',
                    fontSize: '14px',
                    fontWeight: 700,
                  }}
                >
                  ▶ 播放全部 ({likedTracks.length} 首)
                </button>
              </div>
            )}
            {likedTracks.length > 0 ? (
              renderTrackRows(likedTracks, `我喜欢的歌曲 (${likedTracks.length} 首)`)
            ) : (
              <GlasmioGroupedList>
                <GlasmioListRow
                  icon="heart"
                  iconBg="#FF2D55"
                  title="暂无喜欢的歌曲"
                  subtitle="在播放器或歌曲列表中点击红心即可收藏，或登录账号自动同步云端红心曲库"
                  isLast
                />
              </GlasmioGroupedList>
            )}
          </>
        )}

        {/* SUBPAGE: SAVED ALBUMS & FOLLOWED ARTISTS */}
        {(subPage === 'albums' || subPage === 'artists') && (
          <>
            {savedAlbums.length > 0 && (
              <GlasmioGroupedList header={`收藏专辑 (${savedAlbums.length} 张)`}>
                {savedAlbums.map((al, idx) => (
                  <GlasmioListRow
                    key={`${al.providerId}-al-${al.id}-${idx}`}
                    icon="sparkles"
                    iconBg="#5856D6"
                    coverUrl={al.coverUrl}
                    title={al.title}
                    subtitle={`${al.artistName || '专辑'} · ${providerBadge(al.providerId)}`}
                    value={al.trackCount ? `${al.trackCount} 首` : undefined}
                    showChevron
                    isLast={idx === savedAlbums.length - 1}
                    onClick={() => onOpenAlbum(al)}
                  />
                ))}
              </GlasmioGroupedList>
            )}

            {followedArtists.length > 0 && (
              <GlasmioGroupedList header={`关注歌手 (${followedArtists.length} 位)`}>
                {followedArtists.map((ar, idx) => (
                  <GlasmioListRow
                    key={`${ar.providerId}-ar-${ar.id}-${idx}`}
                    icon="person"
                    iconBg="#AF52DE"
                    coverUrl={ar.avatarUrl}
                    title={ar.name}
                    subtitle={providerBadge(ar.providerId)}
                    showChevron
                    isLast={idx === followedArtists.length - 1}
                    onClick={() => onOpenArtist(ar)}
                  />
                ))}
              </GlasmioGroupedList>
            )}

            {savedAlbums.length === 0 && followedArtists.length === 0 && (
              <GlasmioGroupedList>
                <GlasmioListRow
                  icon="info"
                  iconBg="#8E8E93"
                  title="暂无收藏专辑或关注歌手"
                  subtitle="登录 QQ 音乐或网易云账号后点击「同步账号数据」即可获取"
                  isLast
                />
              </GlasmioGroupedList>
            )}
          </>
        )}

        {/* SUBPAGE: LOCAL MUSIC */}
        {subPage === 'local' && (
          <>
            <GlasmioGroupedList header="本地扫描目录（支持 MP3 / FLAC / M4A / WAV / OGG / AAC / OPUS）">
              <GlasmioListRow
                icon="folder"
                iconBg="#34C759"
                title="添加本地音乐目录"
                subtitle={localFolders.length > 0 ? localFolders.join(' · ') : '尚未添加目录'}
                trailing={
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={onAddLocalFolder}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '999px',
                        background: 'var(--accent)',
                        color: '#FFFFFF',
                        fontSize: '12.5px',
                        fontWeight: 600,
                      }}
                    >
                      选择目录
                    </button>
                    {localFolders.length > 0 && (
                      <button
                        onClick={onRescanLocal}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '999px',
                          background: 'var(--bg-surface-subtle)',
                          fontSize: '12.5px',
                          fontWeight: 600,
                        }}
                      >
                        重新扫描
                      </button>
                    )}
                  </div>
                }
                isLast
              />
            </GlasmioGroupedList>
            {localTracks.length > 0 ? (
              renderTrackRows(localTracks, `共扫描到 ${localTracks.length} 首本地曲目`)
            ) : (
              <GlasmioGroupedList>
                <GlasmioListRow
                  icon="info"
                  iconBg="#8E8E93"
                  title="暂无本地曲目"
                  subtitle="选择本地音乐文件夹后将自动扫描并支持无损播放"
                  isLast
                />
              </GlasmioGroupedList>
            )}
          </>
        )}

        {/* SUBPAGE: CLOUD MUSIC */}
        {subPage === 'cloud' &&
          (cloudTracks.length > 0 ? (
            renderTrackRows(cloudTracks, `云盘音乐 (${cloudTracks.length} 首)`)
          ) : (
            <GlasmioGroupedList>
              <GlasmioListRow
                icon="cloud"
                iconBg="#32ADE6"
                title="暂无云盘曲目"
                subtitle={anyLoggedIn ? '当前登录账号的音乐云盘为空' : '登录网易云音乐或 QQ 音乐后自动加载个人云盘曲目'}
                isLast
              />
            </GlasmioGroupedList>
          ))}

        {/* SUBPAGE: DOWNLOADS */}
        {subPage === 'downloads' &&
          (downloads.length > 0 ? (
            <GlasmioGroupedList header={`下载任务 (${downloads.length} 项)`}>
              {downloads.map((task, idx) => {
                const statusText =
                  task.status === 'completed'
                    ? '已完成 · 点击播放'
                    : task.status === 'downloading'
                      ? `下载中 ${Math.round(task.progress * 100)}%`
                      : task.status === 'failed'
                        ? `失败：${task.error || '网络错误'}`
                        : '排队中';
                return (
                  <GlasmioListRow
                    key={task.id}
                    icon="download"
                    iconBg={task.status === 'completed' ? '#34C759' : task.status === 'failed' ? '#FF3B30' : '#007AFF'}
                    title={task.track.title}
                    subtitle={`${task.track.artists.map((a) => a.name).join(' / ')} · ${statusText}`}
                    trailing={
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveDownload(task.id);
                        }}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '999px',
                          background: 'var(--bg-surface-subtle)',
                          fontSize: '12px',
                        }}
                      >
                        移除
                      </button>
                    }
                    isLast={idx === downloads.length - 1}
                    onClick={() => {
                      if (task.status === 'completed') {
                        const playable: Track = task.filePath
                          ? { ...task.track, localPath: task.filePath }
                          : task.track;
                        onPlayTrack(playable);
                      }
                    }}
                  />
                );
              })}
            </GlasmioGroupedList>
          ) : (
            <GlasmioGroupedList>
              <GlasmioListRow
                icon="download"
                iconBg="#007AFF"
                title="暂无下载任务"
                subtitle="已下载的离线音频将保存在你配置的下载目录中"
                isLast
              />
            </GlasmioGroupedList>
          ))}

        {/* SUBPAGE: HISTORY */}
        {subPage === 'history' &&
          (history.length > 0 ? (
            renderTrackRows(
              history.map((h) => h.track),
              `最近播放 (${history.length} 首)`,
            )
          ) : (
            <GlasmioGroupedList>
              <GlasmioListRow
                icon="clock"
                iconBg="#FF9500"
                title="暂无播放历史"
                subtitle="播放过的歌曲将自动记录在这里"
                isLast
              />
            </GlasmioGroupedList>
          ))}

        {/* SUBPAGE: PODCASTS / RADIO */}
        {subPage === 'podcasts' && (
          <GlasmioGroupedList header="电台与榜单推荐">
            {playlists.slice(0, 6).map((pl, idx) => (
              <GlasmioListRow
                key={`pod-${pl.providerId}-${pl.id}`}
                icon="musicNote"
                iconBg="#AF52DE"
                title={pl.title}
                subtitle={pl.description || '精选音乐电台与节目'}
                showChevron
                isLast={idx === Math.min(playlists.length, 6) - 1}
                onClick={() => onOpenPlaylist(pl)}
              />
            ))}
          </GlasmioGroupedList>
        )}
      </div>
    );
  }

  const accountSubtitle = anyLoggedIn
    ? [
        accountInfo.qqLoggedIn
          ? `QQ 音乐：${accountInfo.qqNickname || '已登录'}${accountInfo.qqVipLabel ? ` (${accountInfo.qqVipLabel})` : ''}`
          : null,
        accountInfo.neteaseLoggedIn
          ? `网易云：${accountInfo.neteaseNickname || '已登录'}${accountInfo.neteaseVipLabel ? ` (${accountInfo.neteaseVipLabel})` : ''}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '点击登录 QQ 音乐 / 网易云账号以同步个人歌单、红心曲库与 VIP 权益';

  const vipBadges: string[] = [];
  if (accountInfo.qqLoggedIn && accountInfo.qqVipLabel) vipBadges.push(accountInfo.qqVipLabel);
  if (accountInfo.neteaseLoggedIn && accountInfo.neteaseVipLabel) vipBadges.push(accountInfo.neteaseVipLabel);

  return (
    <div style={{ padding: '4px 24px 168px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '18px' }}>
        <h1 style={{ margin: 0, fontSize: '34px', fontWeight: 800 }}>媒体库</h1>
        <button
          onClick={onSyncLibrary}
          disabled={syncingLibrary}
          style={{
            padding: '6px 13px',
            borderRadius: '999px',
            background: 'var(--bg-surface)',
            border: '1px solid var(--divider)',
            fontSize: '12.5px',
            fontWeight: 600,
          }}
        >
          {syncingLibrary ? '同步中…' : '↻ 同步曲库'}
        </button>
      </div>

      <GlasmioGroupedList header="我的曲库">
        <GlasmioListRow icon="heart" iconBg="#FF2D55" title="我喜欢的歌曲" value={`${likedTracks.length} 首`} showChevron onClick={() => onChangeSubPage('liked')} />
        <GlasmioListRow icon="library" iconBg="#FF3B30" title="歌单" value={`${playlists.length} 个`} showChevron onClick={() => onChangeSubPage('playlists')} />
        <GlasmioListRow
          icon="sparkles"
          iconBg="#5856D6"
          title="专辑与歌手"
          value={savedAlbums.length + followedArtists.length > 0 ? `${savedAlbums.length + followedArtists.length} 项` : '全部收藏'}
          showChevron
          onClick={() => onChangeSubPage('albums')}
        />
        <GlasmioListRow icon="musicNote" iconBg="#AF52DE" title="播客与电台" value="Podcast" showChevron onClick={() => onChangeSubPage('podcasts')} />
        <GlasmioListRow icon="download" iconBg="#007AFF" title="已下载" value={`${downloads.length} 项`} showChevron onClick={() => onChangeSubPage('downloads')} />
        <GlasmioListRow
          icon="cloud"
          iconBg="#32ADE6"
          title="云盘音乐"
          value={cloudTracks.length > 0 ? `${cloudTracks.length} 首` : '云盘'}
          showChevron
          onClick={() => onChangeSubPage('cloud')}
        />
        <GlasmioListRow icon="folder" iconBg="#34C759" title="本地音乐" value={`${localTracks.length} 首`} showChevron onClick={() => onChangeSubPage('local')} />
        <GlasmioListRow icon="clock" iconBg="#FF9500" title="播放历史" value={`${history.length} 条`} showChevron isLast onClick={() => onChangeSubPage('history')} />
      </GlasmioGroupedList>

      <GlasmioGroupedList header="账号与扩展功能">
        <GlasmioListRow
          icon="person"
          iconBg="#0A84FF"
          coverUrl={accountInfo.qqAvatarUrl || accountInfo.neteaseAvatarUrl}
          title="账号主页与登录管理"
          subtitle={accountSubtitle}
          trailing={
            vipBadges.length > 0 ? (
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {vipBadges.map((b) => (
                  <span
                    key={b}
                    style={{
                      padding: '3px 9px',
                      borderRadius: '999px',
                      background: 'linear-gradient(135deg, #F5A623, #FF5E3A)',
                      color: '#FFFFFF',
                      fontSize: '11px',
                      fontWeight: 800,
                      letterSpacing: '0.2px',
                    }}
                  >
                    VIP · {b}
                  </span>
                ))}
              </div>
            ) : undefined
          }
          showChevron
          onClick={() => onOpenSpecialRoute('account')}
        />
        <GlasmioListRow icon="sparkles" iconBg="#FF9500" title="听歌识曲" subtitle="环境音频识别入口" showChevron onClick={() => onOpenSpecialRoute('recognition')} />
        <GlasmioListRow icon="heart" iconBg="#FF375F" title="一起听" subtitle="创建或加入好友同步听歌房间" showChevron isLast onClick={() => onOpenSpecialRoute('listen_together')} />
      </GlasmioGroupedList>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '24px 0 12px' }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>最近收藏与精选歌单</h2>
        <button
          onClick={() => onChangeSubPage('playlists')}
          style={{ fontSize: '13px', color: 'var(--accent)', fontWeight: 600 }}
        >
          查看全部 ({playlists.length})
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: '16px' }}>
        {playlists.slice(0, 6).map((pl, idx) => (
          <div key={`${pl.providerId}-${pl.id}`} onClick={() => onOpenPlaylist(pl)} style={{ cursor: 'pointer' }}>
            <div
              style={{
                width: '100%',
                aspectRatio: '1 / 1',
                borderRadius: '12px',
                background: pl.coverUrl
                  ? `url("${pl.coverUrl}") center/cover no-repeat`
                  : COVER_GRADIENTS[idx % COVER_GRADIENTS.length],
                marginBottom: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 8px 20px rgba(0,0,0,0.12)',
              }}
            >
              {!pl.coverUrl && <SfIcon name="library" size={34} color="rgba(255,255,255,0.86)" />}
            </div>
            <div style={{ fontSize: '14px', fontWeight: 600 }}>{pl.title}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              {pl.trackCount !== undefined ? `${pl.trackCount} 首` : providerBadge(pl.providerId)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
