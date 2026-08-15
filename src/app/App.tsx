/** App Shell（§28）：顶部状态栏 + 主内容滚动区 + 抽屉/弹层 + 底部导航。 */

import { useEffect, useState } from 'react'
import { useGameStore } from '../store/gameStore'
import { toSaveGame } from '../store/actions'
import { getRuntimeConfig } from '../game/config'
import { persistSave } from '../persistence/storage'
import { unlockAudio, startBgm } from '../audio/sfx'
import { TopStatusBar } from '../components/TopStatusBar'
import { BottomNav } from '../components/BottomNav'
import { ToastHost } from '../components/Toast'
import { SceneProvider } from '../components/SceneProvider'
import { FarmScreen } from '../screens/FarmScreen'
import { RanchScreen } from '../screens/RanchScreen'
import { ShopScreen } from '../screens/ShopScreen'
import { NeighborsScreen } from '../screens/NeighborsScreen'
import { InventoryScreen } from '../screens/InventoryScreen'
import { QuestSheet } from '../screens/QuestSheet'
import { SettingsSheet } from '../screens/SettingsSheet'
import { OfflineReportModal } from '../screens/OfflineReportModal'
import { TutorialOverlay } from '../screens/TutorialOverlay'

export type Tab = 'farm' | 'ranch' | 'shop' | 'neighbors'

export function App() {
  const [tab, setTab] = useState<Tab>('farm')
  const [showInventory, setShowInventory] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showQuests, setShowQuests] = useState(false)
  const runtimeMode = useGameStore((s) => s.runtimeMode)

  // 音效：首次用户交互解锁 AudioContext，并按设置播放 BGM（P2）
  useEffect(() => {
    const unlock = () => {
      unlockAudio()
      if (useGameStore.getState().settings.sound) startBgm()
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  // 启动 + 页面生命周期结算（§24.2）
  useEffect(() => {
    const store = useGameStore.getState()
    store.init()

    const onVisibility = () => {
      if (document.visibilityState === 'visible') useGameStore.getState().catchUp()
      else persistSave(toSaveGame(useGameStore.getState())) // 隐藏时最终保存（NFR-002）
    }
    const onFocus = () => useGameStore.getState().catchUp()
    const onPageHide = () => persistSave(toSaveGame(useGameStore.getState()))
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onFocus)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [])

  // UI 刷新定时器：只负责刷新展示，不推进进度（§3.1）
  useEffect(() => {
    const config = getRuntimeConfig(runtimeMode)
    const timer = setInterval(() => useGameStore.getState().tick(), config.uiTickMs)
    return () => clearInterval(timer)
  }, [runtimeMode])

  // 低频自动检查点（每 30 秒）
  useEffect(() => {
    const timer = setInterval(() => useGameStore.getState().catchUp(), 30_000)
    return () => clearInterval(timer)
  }, [])

  // 节流持久化（NFR-002：300~1000ms）
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const unsub = useGameStore.subscribe(() => {
      if (timer !== null) return
      timer = setTimeout(() => {
        timer = null
        persistSave(toSaveGame(useGameStore.getState()))
      }, 500)
    })
    return () => {
      unsub()
      if (timer !== null) clearTimeout(timer)
    }
  }, [])

  return (
    <SceneProvider>
      <div className="app-shell">
        <TopStatusBar
          onOpenInventory={() => setShowInventory(true)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenQuests={() => setShowQuests(true)}
        />
        <main className={`content${tab === 'farm' ? ' content-scene' : ''}`}>
          {tab === 'farm' && (
            <>
              <TutorialOverlay />
              <FarmScreen />
            </>
          )}
          {tab === 'ranch' && <RanchScreen />}
          {tab === 'shop' && <ShopScreen />}
          {tab === 'neighbors' && <NeighborsScreen />}
        </main>
        <BottomNav tab={tab} onChange={setTab} />
        {showInventory && <InventoryScreen onClose={() => setShowInventory(false)} />}
        <QuestSheet open={showQuests} onClose={() => setShowQuests(false)} />
        <SettingsSheet open={showSettings} onClose={() => setShowSettings(false)} />
        <OfflineReportModal />
        <ToastHost />
      </div>
    </SceneProvider>
  )
}

export default App
