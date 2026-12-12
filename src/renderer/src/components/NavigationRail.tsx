import React from 'react'
import { Clock, Compass, Library, Search, Settings, Sparkles } from 'lucide-react'
import { usePlayerStore, type NavTab } from '@renderer/store/player-store'

const RAIL_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Compass }> = [
  { id: 'discover', label: '发现', icon: Compass },
  { id: 'search', label: '搜索', icon: Search },
  { id: 'library', label: '曲库', icon: Library },
  { id: 'recent', label: '最近', icon: Clock },
  { id: 'settings', label: '设置', icon: Settings }
]

/**
 * Compact Navigation Rail for Medium WindowSizeClass (600–839dp: unfolded foldables / small tablets).
 */
export const NavigationRail: React.FC = () => {
  const activeTab = usePlayerStore((s) => s.activeTab)
  const setActiveTab = usePlayerStore((s) => s.setActiveTab)
  const playDemo = usePlayerStore((s) => s.playDemo)

  return (
    <aside
      className="w-[calc(var(--qore-sal)+76px)] shrink-0 border-r safe-pl py-3 flex flex-col items-center justify-between gap-2 overflow-y-auto overflow-x-hidden no-scrollbar transition-colors"
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border-subtle)'
      }}
    >
      <div className="w-full px-1.5 space-y-1.5 flex flex-col items-center">
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`w-full py-2.5 rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors ${
                active
                  ? 'bg-[#fa2d48]/15 text-[#fa2d48] font-semibold'
                  : 'hover:bg-black/5 dark:hover:bg-white/[0.06]'
              }`}
              style={!active ? { color: 'var(--text-secondary)' } : undefined}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[11px] leading-none">{item.label}</span>
            </button>
          )
        })}
      </div>

      <button
        type="button"
        onClick={() => void playDemo()}
        title="AMLL 动效演示"
        className="w-[62px] py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-colors hover:bg-black/5 dark:hover:bg-white/[0.06]"
        style={{
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)'
        }}
      >
        <Sparkles className="w-4 h-4 text-[#fa2d48]" />
        <span className="text-[10px] leading-none">演示</span>
      </button>
    </aside>
  )
}
