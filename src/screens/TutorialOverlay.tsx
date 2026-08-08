/** 新手引导（FR-500）：3 步顶部横幅，可跳过；完成/跳过后不再出现。 */

import { useGameStore } from '../store/gameStore'

const STEPS = [
  '① 点击一块空土地，开始你的第一块地',
  '② 选择白萝卜种子（初始赠送 6 个）',
  '③ 点击「播种」，5 分钟（快速模式下 5 秒）后即可收获！',
]

export function TutorialOverlay() {
  const tutorial = useGameStore((s) => s.tutorial)
  const skip = useGameStore((s) => s.skipTutorial)
  if (tutorial.completed || tutorial.skipped || tutorial.step >= 3) return null
  return (
    <div className="tutorial-banner" role="status" aria-live="polite">
      <span>🌱</span>
      <span>{STEPS[Math.min(tutorial.step, STEPS.length - 1)]}</span>
      <button className="skip" onClick={skip}>
        跳过
      </button>
    </div>
  )
}
