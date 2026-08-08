/** App 冒烟测试（SPEC：外壳渲染、Tab 切换、播种流程、关键组件）。 */

import { describe, expect, it, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '../app/App'
import { useGameStore } from '../store/gameStore'

beforeEach(() => {
  localStorage.clear()
  // 清空跨测试残留的 UI 状态（toasts）
  useGameStore.setState({ toasts: [] })
})

describe('App 外壳（FR-001/FR-002）', () => {
  it('渲染顶部状态栏与 4 个底部 Tab', async () => {
    render(<App />)
    expect(await screen.findByText('Lv.1')).toBeInTheDocument()
    expect(screen.getByLabelText('金币 300')).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: '主导航' })
    for (const label of ['农场', /牧场/, '商店', '邻居']) {
      expect(within(nav).getByRole('button', { name: label })).toBeInTheDocument()
    }
  })

  it('农场渲染 12 块地，其中 6 块可种植', async () => {
    render(<App />)
    const plots = await screen.findAllByRole('button', { name: /空地|未解锁地块|白萝卜地块/ })
    expect(plots).toHaveLength(12)
    expect(screen.getAllByRole('button', { name: '空地' })).toHaveLength(6)
    expect(screen.getAllByRole('button', { name: '未解锁地块' })).toHaveLength(6)
  })

  it('Tab 切换不重置状态', async () => {
    const user = userEvent.setup()
    render(<App />)
    const nav = screen.getByRole('navigation', { name: '主导航' })
    await user.click(within(nav).getByRole('button', { name: /牧场/ }))
    expect(await screen.findByText('牧场未解锁')).toBeInTheDocument()
    await user.click(within(nav).getByRole('button', { name: '商店' }))
    expect(await screen.findByRole('heading', { name: /商店/ })).toBeInTheDocument()
    await user.click(within(nav).getByRole('button', { name: '邻居' }))
    expect(await screen.findByText('邻居们')).toBeInTheDocument()
    expect(screen.getAllByText(/Lv\./).length).toBeGreaterThanOrEqual(4)
    await user.click(within(nav).getByRole('button', { name: '农场' }))
    expect((await screen.findAllByRole('button', { name: '空地' })).length).toBe(6)
  })
})

describe('播种闭环（US-001/FR-101）', () => {
  it('点击空地 → 选择种子 → 播种 → 地块出现作物', async () => {
    const user = userEvent.setup()
    render(<App />)
    const empty = (await screen.findAllByRole('button', { name: '空地' }))[0]
    await user.click(empty)
    // 种子抽屉
    const sheet = await screen.findByRole('dialog', { name: '空地' })
    const radishOption = within(sheet).getByRole('button', { name: '选择白萝卜种子' })
    await user.click(radishOption)
    await user.click(within(sheet).getByRole('button', { name: /播种/ }))
    // 地块变为作物
    expect(await screen.findByRole('button', { name: '白萝卜地块' })).toBeInTheDocument()
  })

  it('新手引导 3 步可跳过', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText(/点击一块空土地/)
    await user.click(screen.getByRole('button', { name: '跳过' }))
    expect(screen.queryByText(/点击一块空土地/)).not.toBeInTheDocument()
  })
})

describe('仓库（FR-003）', () => {
  it('打开仓库显示初始物品，可出售作物', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(await screen.findByLabelText('仓库'))
    const sheet = await screen.findByRole('dialog', { name: '仓库' })
    expect(within(sheet).getAllByText(/白萝卜/).length).toBeGreaterThan(0)
    expect(within(sheet).getByText(/肥料/)).toBeInTheDocument()
    const sellBtn = within(sheet).getByRole('button', { name: '出售1个白萝卜' })
    await user.click(sellBtn)
    expect(within(sheet).getByText(/×5/)).toBeInTheDocument() // 6 → 5
  })
})
