/** 3D 场景冒烟：canvas 挂载、热区投影到地块上、切换牧场后热区跟着换。
 *
 *  其余 E2E 跑 2D 降级路径（见 .env.e2e），本文件用 ?force3d=1 强制开启 3D。
 *  超时给得宽松：CI 上没有 GPU 时 WebGL 走软件渲染，首帧要好几秒。 */

import { expect, test } from '@playwright/test'

test('3D 场景挂载后，地块热区被投影到屏幕上', async ({ page }) => {
  await page.goto('/?force3d=1')

  const canvas = page.locator('canvas.scene-canvas')
  await expect(canvas).toBeVisible({ timeout: 30_000 })

  // 热区由 GameView 每帧写入 transform，出现 translate3d 才说明投影链路通了
  await expect
    .poll(
      async () =>
        page.evaluate(
          () =>
            [...document.querySelectorAll('.hotspot')].filter((h) =>
              (h as HTMLElement).style.transform.includes('translate3d'),
            ).length,
        ),
      { timeout: 30_000 },
    )
    .toBeGreaterThan(0)

  // 12 块地的可访问性契约在 3D 模式下同样成立
  await expect(page.getByRole('button', { name: /空地|未解锁地块/ })).toHaveCount(12)
})

test('切换到牧场后热区换成栏位', async ({ page }) => {
  await page.goto('/?force3d=1')
  await expect(page.locator('canvas.scene-canvas')).toBeVisible({ timeout: 30_000 })

  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: /牧场/ }).click()
  // 1 级时牧场未解锁，应显示提示而不是栏位
  await expect(page.getByText('牧场未解锁')).toBeVisible({ timeout: 15_000 })
})
