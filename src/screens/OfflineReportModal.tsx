/** 离线报告（§24.4）：只展示一次，关闭后消费（pendingOfflineReport 置空）。 */

import { useGameStore } from '../store/gameStore'

export function OfflineReportModal() {
  const report = useGameStore((s) => s.pendingOfflineReport)
  const dismissReport = useGameStore((s) => s.dismissReport)
  if (!report) return null

  return (
    <div className="confirm-overlay">
      <div className="confirm-box report-box" role="dialog" aria-modal="true" aria-label="离线报告">
        <div className="report-title">🌙 离开期间发生了什么</div>
        <ul>
          {report.maturedCropCount > 0 && <li>{report.maturedCropCount} 块地的作物已成熟</li>}
          {report.collectableProductCount > 0 && <li>{report.collectableProductCount} 只动物有产物可收取</li>}
          {report.animalsBecameHungry > 0 && <li>{report.animalsBecameHungry} 只动物开始饿了，记得喂食</li>}
          {report.animalsEscaped.length > 0 && (
            <li style={{ color: 'var(--danger)' }}>
              {report.animalsEscaped.map((a) => `${a.animalName}（栏位${a.penIndex + 1}）`).join('、')} 饿得逃走了
            </li>
          )}
          {report.stolenCrops.length > 0 && (
            <li style={{ color: 'var(--warn)' }}>
              邻居偷走了：{report.stolenCrops.map((c) => `${c.cropName}×${c.amount}`).join('、')}
            </li>
          )}
          {report.caughtAnimals.length > 0 && (
            <li style={{ color: 'var(--warn)' }}>邻居抓走了：{report.caughtAnimals.map((a) => a.animalName).join('、')}</li>
          )}
          {report.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
          {report.maturedCropCount === 0 &&
            report.collectableProductCount === 0 &&
            report.animalsBecameHungry === 0 &&
            report.animalsEscaped.length === 0 &&
            report.stolenCrops.length === 0 &&
            report.caughtAnimals.length === 0 && <li>一切如常</li>}
        </ul>
        <div className="sheet-actions">
          <button className="btn btn-primary btn-lg btn-block" onClick={dismissReport}>
            知道了
          </button>
        </div>
      </div>
    </div>
  )
}
