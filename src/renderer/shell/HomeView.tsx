import React, { useEffect, useState } from 'react';
import { AudioQuality, PlaylistSummary, Track } from '@core/types/media';
import { DEMO_KARAOKE_TTML, SEED_PLAYLISTS, SEED_TRACKS } from '@renderer/data/seedCatalog';
import { SfIcon } from '@renderer/components/glasmio/SfIcons';
import { formatTrackArtists, mapMeisourcePlaylist, mapMeisourceTrack } from '@renderer/utils/mediaMap';

interface GreetingCard {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  artworkUrl?: string;
  gradient: string;
  reflectionColor: string;
  playlist?: PlaylistSummary;
}

const FALLBACK_GRADIENTS = [
  { g: 'linear-gradient(135deg, #FF3B30 0%, #FF6B4A 45%, #FF9F0A 100%)', r: 'rgba(255, 79, 58, 0.85)' },
  { g: 'linear-gradient(135deg, #5E5CE6 0%, #7D7AFF 48%, #32ADE6 100%)', r: 'rgba(94, 92, 230, 0.86)' },
  { g: 'linear-gradient(135deg, #0A84FF 0%, #30D158 55%, #64D2FF 100%)', r: 'rgba(10, 132, 255, 0.84)' },
  { g: 'linear-gradient(135deg, #BF5AF2 0%, #FF2D55 60%, #FF9F0A 100%)', r: 'rgba(191, 90, 242, 0.85)' },
  { g: 'linear-gradient(135deg, #FF9500 0%, #FF375F 55%, #AF52DE 100%)', r: 'rgba(255, 102, 74, 0.85)' },
];

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export interface HomeViewProps {
  activeSource: string;
  onSelectTrack: (track: Track, list?: Track[]) => void;
  onOpenPlaylist: (pl: PlaylistSummary) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  activeSource,
  onSelectTrack,
  onOpenPlaylist,
}) => {
  const [heroCards, setHeroCards] = useState<GreetingCard[]>(() =>
    SEED_PLAYLISTS.slice(0, 5).map((pl, idx) => ({
      id: pl.id,
      badge: pl.isToplist ? '官方精选' : '推荐歌单',
      title: pl.title,
      subtitle: pl.description || '根据你的听歌口味推荐',
      artworkUrl: pl.coverUrl,
      gradient: FALLBACK_GRADIENTS[idx % FALLBACK_GRADIENTS.length].g,
      reflectionColor: FALLBACK_GRADIENTS[idx % FALLBACK_GRADIENTS.length].r,
      playlist: pl,
    })),
  );
  const [newSongs, setNewSongs] = useState<Track[]>(SEED_TRACKS);
  const [featuredPlaylists, setFeaturedPlaylists] = useState<PlaylistSummary[]>(SEED_PLAYLISTS);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    const loadFeed = async () => {
      setLoading(true);
      try {
        if (activeSource === 'qqmusic' && window.qoreDesktop?.invokeSource) {
          // 1. Fetch live QQ Music home feed via .meisource
          const feed: any = await window.qoreDesktop.invokeSource('qqmusic', 'feed.home', {}).catch(() => null);
          const sections: any[] = Array.isArray(feed?.sections) ? feed.sections : [];

          const parsedHero: GreetingCard[] = [];
          const parsedTracks: Track[] = [];
          const parsedPlaylists: PlaylistSummary[] = [];

          for (const sec of sections) {
            if (Array.isArray(sec.cards)) {
              for (const card of sec.cards) {
                const g = FALLBACK_GRADIENTS[parsedHero.length % FALLBACK_GRADIENTS.length];
                parsedHero.push({
                  id: String(card.id ?? parsedHero.length),
                  badge: card.subtitle || '为你推荐',
                  title: card.title || '每日推荐',
                  subtitle: card.subtitle || 'QQ 音乐个性化推荐',
                  artworkUrl: card.artworkUrl || '',
                  gradient: g.g,
                  reflectionColor: g.r,
                  playlist: card.target?.contentRef?.contentId
                    ? {
                        id: String(card.target.contentRef.contentId),
                        providerId: 'qqmusic',
                        title: card.title || '推荐歌单',
                        coverUrl: card.artworkUrl || '',
                      }
                    : undefined,
                });
              }
            }
            if (Array.isArray(sec.items)) {
              for (const item of sec.items) {
                if (item.type === 'track' && item.track) {
                  const mappedTrack = mapMeisourceTrack(item.track, 'qqmusic');
                  if (mappedTrack) parsedTracks.push(mappedTrack);
                } else if (item.type === 'playlist' && item.playlist) {
                  const mappedPl = mapMeisourcePlaylist(item.playlist, 'qqmusic');
                  if (mappedPl) parsedPlaylists.push(mappedPl);
                }
              }
            }
          }

          // Also fetch official toplists if home feed had fewer cards (e.g., anonymous guest session)
          if (parsedHero.length < 3 || parsedPlaylists.length < 4) {
            const topRes: any = await window.qoreDesktop
              .invokeSource('qqmusic', 'feature.invoke', { feature: 'discovery', action: 'topLists', parameters: {} })
              .catch(() => null);
            const list: any[] = Array.isArray(topRes?.list) ? topRes.list : [];
            if (list.length > 0) {
              if (parsedHero.length < 3) {
                list.slice(0, 6).forEach((item, idx) => {
                  const g = FALLBACK_GRADIENTS[idx % FALLBACK_GRADIENTS.length];
                  const pl: PlaylistSummary = {
                    id: String(item.id),
                    providerId: 'qqmusic',
                    title: item.name,
                    description: (item.description || '').replace(/<br\s*\/?>/gi, ' '),
                    coverUrl: item.coverImgUrl || '',
                    isToplist: true,
                  };
                  parsedHero.push({
                    id: pl.id,
                    badge: '巅峰官方榜',
                    title: pl.title,
                    subtitle: pl.description || 'QQ 音乐实时更新',
                    artworkUrl: pl.coverUrl,
                    gradient: g.g,
                    reflectionColor: g.r,
                    playlist: pl,
                  });
                });
              }
              if (parsedPlaylists.length < 4) {
                list.slice(0, 10).forEach((item) => {
                  parsedPlaylists.push({
                    id: String(item.id),
                    providerId: 'qqmusic',
                    title: item.name,
                    description: (item.description || '').replace(/<br\s*\/?>/gi, ' '),
                    coverUrl: item.coverImgUrl || '',
                    isToplist: true,
                  });
                });
              }
            }
          }

          if (alive) {
            if (parsedHero.length > 0) setHeroCards(parsedHero.slice(0, 6));
            if (parsedTracks.length > 0) setNewSongs(parsedTracks.slice(0, 12));
            if (parsedPlaylists.length > 0) setFeaturedPlaylists(parsedPlaylists.slice(0, 12));
          }
        } else if (activeSource === 'netease' && window.qoreDesktop?.neteaseToplists) {
          const list: PlaylistSummary[] = await window.qoreDesktop.neteaseToplists();
          if (alive && Array.isArray(list) && list.length > 0) {
            setHeroCards(
              list.slice(0, 5).map((pl, idx) => ({
                id: pl.id,
                badge: '网易云官方榜',
                title: pl.title,
                subtitle: pl.description || '每日实时更新',
                artworkUrl: pl.coverUrl,
                gradient: FALLBACK_GRADIENTS[idx % FALLBACK_GRADIENTS.length].g,
                reflectionColor: FALLBACK_GRADIENTS[idx % FALLBACK_GRADIENTS.length].r,
                playlist: pl,
              })),
            );
            setFeaturedPlaylists(list.slice(0, 12));
          }
        }
      } catch {
        // Keep clean seed data on network failure
      }
      if (alive) setLoading(false);
    };
    loadFeed();
    return () => {
      alive = false;
    };
  }, [activeSource]);

  return (
    <div style={{ padding: '0 24px 168px' }}>
      {/* Large iOS Title */}
      <div style={{ padding: '4px 0 6px', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontSize: '34px', fontWeight: 800, letterSpacing: '0.2px' }}>首页</h1>
        <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
          {loading ? '正在同步在线音源…' : activeSource === 'netease' ? '网易云音乐' : 'QQ 音乐'}
        </span>
      </div>

      {/* Time-of-day greeting heading (matches Android HomeScreen "下午好 / 晚上好") */}
      <h2 style={{ margin: '6px 0 14px', fontSize: '22px', fontWeight: 700 }}>{getTimeGreeting()}</h2>

      {/* Greeting Carousel — RecommendCardWidth=240px, Height=300px, Radius=14px */}
      <div
        style={{
          display: 'flex',
          gap: '18px',
          overflowX: 'auto',
          paddingBottom: '8px',
          marginBottom: '26px',
        }}
      >
        {heroCards.map((card) => (
          <div
            key={card.id}
            onClick={() => {
              if (card.playlist) {
                onOpenPlaylist(card.playlist);
              } else {
                onSelectTrack({
                  ...SEED_TRACKS[0],
                  id: `hero-${card.id}`,
                  title: card.title,
                  coverUrl: card.artworkUrl || '',
                  lyricHint: DEMO_KARAOKE_TTML,
                });
              }
            }}
            style={{
              width: '240px',
              height: '300px',
              borderRadius: '14px',
              overflow: 'hidden',
              flexShrink: 0,
              position: 'relative',
              background: card.artworkUrl
                ? `url("${card.artworkUrl}") center/cover no-repeat`
                : card.gradient,
              boxShadow: '0 10px 26px rgba(0,0,0,0.16)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ padding: '14px 16px' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: 'rgba(255,255,255,0.95)',
                  background: 'rgba(0,0,0,0.28)',
                  backdropFilter: 'blur(8px)',
                  padding: '4px 10px',
                  borderRadius: '999px',
                }}
              >
                {card.badge}
              </span>
            </div>

            <div
              style={{
                padding: '22px 16px 16px',
                background: `linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.58) 45%, rgba(0,0,0,0.82) 100%)`,
                color: '#FFFFFF',
              }}
            >
              <div style={{ fontSize: '18px', fontWeight: 700, lineHeight: 1.25 }}>{card.title}</div>
              <div
                style={{
                  fontSize: '12px',
                  opacity: 0.88,
                  marginTop: '4px',
                  lineHeight: 1.35,
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {card.subtitle}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 3-Row Horizontal Swipeable "新歌" Section */}
      <section style={{ marginBottom: '28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
          <h2 style={{ margin: 0, fontSize: '21px', fontWeight: 700 }}>新歌</h2>
          <span style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '2px' }}>
            查看全部 <SfIcon name="chevronRight" size={14} />
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridAutoFlow: 'column',
            gridTemplateRows: 'repeat(3, 60px)',
            gridAutoColumns: '320px',
            gap: '8px 20px',
            overflowX: 'auto',
            paddingBottom: '4px',
          }}
        >
          {newSongs.map((song, idx) => (
            <div
              key={`${song.id}-${idx}`}
              onClick={() => onSelectTrack(song, newSongs)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '6px 8px',
                borderRadius: '10px',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '6px',
                  background: song.coverUrl
                    ? `url("${song.coverUrl}") center/cover no-repeat`
                    : FALLBACK_GRADIENTS[idx % FALLBACK_GRADIENTS.length].g,
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 3px 10px rgba(0,0,0,0.14)',
                }}
              >
                {!song.coverUrl && <SfIcon name="musicNote" size={18} color="rgba(255,255,255,0.88)" />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '14.5px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {song.title}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span
                    style={{
                      fontSize: '9.5px',
                      fontWeight: 700,
                      color: 'var(--accent)',
                      background: 'var(--accent-soft)',
                      padding: '1px 5px',
                      borderRadius: '4px',
                    }}
                  >
                    {song.quality === 'hires' ? 'Hi-Res' : 'SQ'}
                  </span>
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {formatTrackArtists(song) || song.album.title || '未知歌手'}
                  </span>
                </div>
              </div>
              <SfIcon name="ellipsis" size={16} color="var(--text-tertiary)" />
            </div>
          ))}
        </div>
      </section>

      {/* Featured Charts & Playlists Grid */}
      <section>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
          <h2 style={{ margin: 0, fontSize: '21px', fontWeight: 700 }}>精选歌单与榜单</h2>
          <span style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '2px' }}>
            更多 <SfIcon name="chevronRight" size={14} />
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
            gap: '18px',
          }}
        >
          {featuredPlaylists.map((pl, idx) => (
            <div key={`${pl.providerId}-${pl.id}`} onClick={() => onOpenPlaylist(pl)} style={{ cursor: 'pointer' }}>
              <div
                style={{
                  width: '100%',
                  aspectRatio: '1 / 1',
                  borderRadius: '12px',
                  background: pl.coverUrl
                    ? `url("${pl.coverUrl}") center/cover no-repeat`
                    : FALLBACK_GRADIENTS[idx % FALLBACK_GRADIENTS.length].g,
                  boxShadow: '0 8px 20px rgba(0,0,0,0.14)',
                  marginBottom: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {!pl.coverUrl && <SfIcon name="sparkles" size={32} color="rgba(255,255,255,0.82)" />}
              </div>
              <div style={{ fontSize: '14px', fontWeight: 600, lineHeight: 1.3 }}>{pl.title}</div>
              <div
                style={{
                  fontSize: '12px',
                  color: 'var(--text-secondary)',
                  marginTop: '2px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {pl.description || pl.creatorName || '精选歌单'}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
