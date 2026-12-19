/**
 * 桌面端 E2E 冒烟测试（Playwright + Tauri/WebView2 CDP）。
 * 运行前先执行 npm run tauri:build:dir（或 npm run tauri:build）。
 * 测试会生成 artifacts/e2e/ 下的截图与导出文件。
 */
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { unzipSync, strFromU8 } from 'fflate'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const artifacts = path.join(root, 'artifacts', 'e2e')
const fmtPath = path.join(artifacts, 'e2e-project.fmt')
const exportDir = path.join(artifacts, 'export')
const samplePreview = path.resolve(root, '..', 'asset', '成品', 'z01md.png')
const sampleCustomBase = path.resolve(root, '..', 'asset', '成品', 'z01md.png')

// 当前工程位于中文目录时，MinGW 的 dlltool 需要短的英文目标目录，可通过
// CARGO_TARGET_DIR 指定；e2e 也支持显式给出 RA2_TAURI_EXE。
const targetRoots = [process.env.CARGO_TARGET_DIR, path.join(root, 'src-tauri', 'target')].filter(Boolean)
const exeCandidates = targetRoots.flatMap((target) => [
  path.join(target, 'x86_64-pc-windows-gnu', 'release', 'ra2-cover-maker-tauri.exe'),
  path.join(target, 'x86_64-pc-windows-gnu', 'release', 'RA2 Cover Maker Tauri.exe'),
  path.join(target, 'release', 'ra2-cover-maker-tauri.exe'),
  path.join(target, 'release', 'RA2 Cover Maker Tauri.exe')
])
if (process.env.RA2_TAURI_EXE) exeCandidates.unshift(process.env.RA2_TAURI_EXE)
const exePath = exeCandidates.find((candidate) => existsSync(candidate))
if (!exePath) {
  console.error('未找到 Tauri 构建产物，请先运行 npm run tauri:build:dir；如工程在中文目录，请先设置 CARGO_TARGET_DIR。')
  process.exit(1)
}

rmSync(artifacts, { recursive: true, force: true })
mkdirSync(exportDir, { recursive: true })

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => resolve(port))
    })
  })

const port = await freePort()
const devtoolsUrl = `http://127.0.0.1:${port}`

// WebView2 reads this environment variable and passes the extra arguments to Chromium.
// Remote debugging is enabled only for this test process.
const app = spawn(exePath, [], {
  cwd: path.dirname(exePath),
  env: {
    ...process.env,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --remote-allow-origins=*`
  },
  stdio: 'ignore'
})

let browser = null
let page = null
try {
  const deadline = Date.now() + 60000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${devtoolsUrl}/json/version`)
      if (response.ok) {
        if (!browser) browser = await chromium.connectOverCDP(devtoolsUrl)
        const pages = browser.contexts().flatMap((context) => context.pages())
        page = pages.find((candidate) => !candidate.url().startsWith('devtools://')) ?? null
        if (page) break
      }
    } catch {
      // WebView2/CDP not ready yet
    }
    await sleep(400)
  }
  assert(page, '未能连接到 Tauri WebView2 页面（请确认已运行 tauri:build:dir 且 WebView2 调试参数传递正常）')
  await page.waitForFunction(() => Boolean(window.ra2), undefined, { timeout: 60000 })

  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error))
  page.on('console', (message) => {
    if (message.type() === 'error') console.log('[renderer error]', message.text())
  })
  page.on('dialog', async (dialog) => {
    await dialog.accept()
  })

  const documentDir = await page.evaluate(() => window.ra2.getPath('documents'))
  assert.ok(typeof documentDir === 'string' && documentDir.length > 0, 'window.ra2.getPath(documents) 应可用')

  // 原 Electron 版在 main process 中替换 dialog.showSaveDialog；Tauri 版在页面中替换
  // window.ra2 的对话框方法，文件读写仍走真实 Rust 命令。
  await page.evaluate(
    (payload) => {
      window.ra2.showSaveProjectDialog = async () => payload.fmtPath
      window.ra2.showOpenProjectDialog = async () => payload.fmtPath
      window.ra2.chooseDirectory = async () => payload.exportDir
    },
    { fmtPath, exportDir }
  )

  const wait = (ms) => page.waitForTimeout(ms)
  const rows = (prefix = '') => page.locator(`[data-testid^="object-row-${prefix}"]`).count()
  const toPage = async (lx, ly) => {
    const box = await page.locator('[data-testid="overlay-canvas"]').boundingBox()
    assert(box, '画布必须可见')
    return { x: box.x + (lx / 800) * box.width, y: box.y + (ly / 520) * box.height }
  }
  const clickLogical = async (lx, ly, button = 'left') => {
    const p = await toPage(lx, ly)
    await page.mouse.click(p.x, p.y, { button })
  }
  const dragLogical = async (fromX, fromY, toX, toY) => {
    const a = await toPage(fromX, fromY)
    const b = await toPage(toX, toY)
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move(b.x, b.y, { steps: 6 })
    await page.mouse.up()
    await wait(200)
  }
  const openMenu = async (lx, ly) => {
    await clickLogical(lx, ly, 'right')
    await page.waitForSelector('[data-testid="context-menu"]')
  }
  const field = (testId) => page.locator(`[data-testid="${testId}"]`)
  const numberValue = async (testId) => Number(await field(testId).inputValue())
  const setNumberField = async (testId, value) => {
    await field(testId).fill(String(value))
    await field(testId).press('Enter')
    await wait(160)
  }
  const activeRowName = async () =>
    (await page.locator('[data-testid^="object-row-"][data-active="true"] .object-row-name').innerText()).trim()
  const assertNoRenderError = async () => {
    await wait(300)
    assert.equal(await page.locator('.stage-render-error').count(), 0, '画布不应出现渲染错误')
  }
  const applyTheme = async (themeId) => {
    await page.click('[data-testid="object-row-base"]', { button: 'right' })
    await page.waitForSelector('[data-testid="context-menu"]')
    await page.click('[data-testid="row-edit-theme"]')
    await page.waitForSelector('[data-testid="theme-modal"]')
    await page.click(`[data-testid="theme-option-${themeId}"]`)
    await page.click('[data-testid="theme-apply"]')
    await wait(600)
  }

  // 1. 空白启动
  await page.waitForSelector('[data-testid="start-new-button"]')
  assert.equal(await page.locator('[data-testid="start-new-button"]').isVisible(), true)
  await page.screenshot({ path: path.join(artifacts, '01-blank-start.png') })

  // 2. 新建工程：从世界地图开始，检查灰色无主题与自动层
  await page.click('[data-testid="start-new-button"]')
  await page.waitForSelector('[data-testid="new-project-modal"]')
  await page.screenshot({ path: path.join(artifacts, '02-new-project.png') })
  await page.click('[data-testid="new-world-button"]')
  await page.waitForSelector('[data-testid="base-canvas"]')
  await wait(1000)
  assert.equal(await rows('base'), 1)
  assert.equal(await rows('border'), 1)
  assert.equal(await rows('decoration'), 1)
  assert.match(await page.locator('[data-testid="object-row-base"]').innerText(), /无主题（灰色）/)
  await assertNoRenderError()
  await page.screenshot({ path: path.join(artifacts, '03-world-project.png') })

  // 3. 右键添加通用箭头、旋转、缩放并改色；再添加一个旧版蓝底箭头样式
  await openMenu(480, 170)
  await page.click('[data-testid="ctx-add-arrow"]')
  await page.waitForSelector('[data-testid="style-picker-modal"]')
  await page.click('[data-testid="style-option-generic"]')
  await wait(350)
  assert.equal(await rows('arrow'), 1)
  await field('prop-arrow-rotation').fill('45')
  await field('prop-arrow-rotation').press('Enter')
  assert.equal(await numberValue('prop-arrow-rotation'), 45)
  await field('prop-arrow-color').fill('#ff5a36')
  await wait(300)

  await openMenu(650, 140)
  await page.click('[data-testid="ctx-add-arrow"]')
  await page.waitForSelector('[data-testid="style-picker-modal"]')
  await page.click('[data-testid="style-option-arrow11"]')
  await wait(450)
  await assertNoRenderError()
  assert.equal(await rows('arrow'), 2)
  await field('prop-arrow-color').fill('#36d36b')
  await wait(300)
  await page.screenshot({ path: path.join(artifacts, '04-arrow-styles.png') })

  // 4. 编辑主题：盟军 + 默认勾选的两项
  await page.click('[data-testid="object-row-base"]', { button: 'right' })
  await page.click('[data-testid="row-edit-theme"]')
  await page.waitForSelector('[data-testid="theme-modal"]')
  assert.equal(await field('theme-add-emblem').isDisabled(), true)
  assert.equal(await field('theme-add-units').isDisabled(), true)
  await page.click('[data-testid="theme-option-allied"]')
  await wait(150)
  assert.equal(await field('theme-add-emblem').isChecked(), true)
  assert.equal(await field('theme-add-units').isChecked(), true)
  await page.screenshot({ path: path.join(artifacts, '05-theme-dialog.png') })
  await page.click('[data-testid="theme-apply"]')
  await wait(700)
  assert.equal(await rows('factionIcon'), 1)
  assert.equal(await rows('unitIcon'), 3)
  assert.match(await page.locator('[data-testid="object-row-base"]').innerText(), /盟军/)
  // 箭头颜色不随主题变化
  await page.locator('[data-testid^="object-row-arrow-"]').last().click()
  assert.equal(await field('prop-arrow-color').inputValue(), '#36d36b')

  // 主题重复切换不增加图标
  await applyTheme('soviet')
  assert.equal(await rows('factionIcon'), 1)
  assert.equal(await rows('unitIcon'), 3)
  await applyTheme('allied')
  assert.equal(await rows('factionIcon'), 1)
  assert.equal(await rows('unitIcon'), 3)
  await assertNoRenderError()
  await page.screenshot({ path: path.join(artifacts, '06-theme-allied.png') })

  // 5. 底图横向滑动
  await page.click('[data-testid="object-row-base"]')
  await dragLogical(140, 210, 240, 210)
  assert.ok((await numberValue('prop-base-offset-x')) > 40, '底图水平偏移应随拖动改变')
  await wait(300)

  // 6. 小框与大框：先建一对，再制造两个未配对的小框并验证选择弹窗
  await openMenu(700, 300)
  await page.click('[data-testid="ctx-new-small"]')
  await wait(250)
  assert.equal(await rows('smallBox'), 1)
  await openMenu(400, 330)
  await page.click('[data-testid="ctx-new-big"]')
  await wait(400)
  assert.equal(await rows('bigBox'), 1)
  assert.equal(await rows('smallBox'), 1)
  const bigW = await numberValue('prop-big-w')
  const bigH = await numberValue('prop-big-h')
  assert.ok(bigW > 0 && bigH > 0)
  await dragLogical(400 + 145.5, 330 + 140, 400 + 200, 330 + 195)
  assert.equal(await numberValue('prop-big-zoom'), 9, '拖动大框角柄不应改变放大倍数')
  assert.ok((await numberValue('prop-big-w')) > bigW, '拖动大框角柄应改变框内区宽度')
  assert.ok((await numberValue('prop-big-h')) > bigH, '拖动大框角柄应改变框内区高度')
  const frameW = await numberValue('prop-big-w')
  const frameH = await numberValue('prop-big-h')
  await field('prop-big-zoom').fill('12')
  await field('prop-big-zoom').press('Enter')
  await wait(250)
  assert.equal(await numberValue('prop-big-zoom'), 12)
  assert.equal(await numberValue('prop-big-w'), frameW, '放大倍数不应改变框体宽度')
  assert.equal(await numberValue('prop-big-h'), frameH, '放大倍数不应改变框体高度')
  await field('prop-big-zoom').fill('9')
  await field('prop-big-zoom').press('Enter')
  await wait(250)
  await assertNoRenderError()
  await page.screenshot({ path: path.join(artifacts, '07-lens-pair.png') })

  await openMenu(760, 220)
  await page.click('[data-testid="ctx-new-small"]')
  await wait(200)
  await openMenu(760, 300)
  await page.click('[data-testid="ctx-new-small"]')
  await wait(200)
  await page.click('[data-testid="object-row-base"]')
  await openMenu(100, 50)
  await page.click('[data-testid="ctx-new-big"]')
  await page.waitForSelector('[data-testid="pick-small-modal"]')
  await page.screenshot({ path: path.join(artifacts, '08-choose-small.png') })
  await page.locator('[data-testid^="pick-small-"]').first().click()
  await wait(400)
  assert.equal(await rows('bigBox'), 2)

  // 7. 预览图：导入 PNG、调整灰度、调整尺寸
  {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      (async () => {
        await openMenu(650, 390)
        await page.click('[data-testid="ctx-new-preview"]')
      })()
    ])
    await chooser.setFiles(samplePreview)
  }
  await wait(500)
  assert.equal(await rows('preview'), 1)
  await field('prop-preview-grayscale').fill('35')
  await wait(250)
  assert.equal(await numberValue('prop-preview-grayscale'), 35)
  await field('prop-preview-w').fill('254')
  await field('prop-preview-w').press('Enter')
  await field('prop-preview-h').fill('252')
  await field('prop-preview-h').press('Enter')
  assert.equal(await numberValue('prop-preview-w'), 254)
  await assertNoRenderError()
  await page.screenshot({ path: path.join(artifacts, '09-preview.png') })

  // 8. 添加单位图标（从单位库选择谭雅）
  await page.click('[data-testid="add-unit-button"]')
  await page.waitForSelector('[data-testid="unit-picker-modal"]')
  await page.waitForSelector('[data-testid="unit-option-allied_all_tanya"]')
  await page.click('[data-testid="unit-option-allied_all_tanya"]')
  await wait(500)
  assert.equal(await rows('unitIcon'), 4)
  assert.ok((await page.locator('[data-testid="property-panel"]').innerText()).includes('谭雅'))
  await assertNoRenderError()

  // 9. 保存 .fmt（通过替换 Electron 原生保存对话框路径）
  await page.click('[data-testid="save-project-button"]')
  await wait(700)
  assert.equal(existsSync(fmtPath), true, '.fmt 应已写入')
  const fmtBytes = readFileSync(fmtPath)
  const fmtFiles = unzipSync(new Uint8Array(fmtBytes))
  const fmtManifest = JSON.parse(strFromU8(fmtFiles['manifest.json']))
  assert.equal(fmtManifest.format, 'ra2-cover-fmt')
  assert.ok(fmtManifest.images.length >= 1, '用户导入的预览图应嵌入 .fmt')
  const rowsBeforeReopen = await rows()

  // 10. 新建另一个工程，再打开刚才的 .fmt，检查恢复
  await page.click('[data-testid="new-project-button"]')
  await page.waitForSelector('[data-testid="new-project-modal"]')
  await page.click('[data-testid="new-south-button"]')
  await wait(400)
  assert.equal(await rows(), 3)
  await assertNoRenderError()

  // 北极起点也验证一次，覆盖四种起点
  await page.click('[data-testid="new-project-button"]')
  await page.waitForSelector('[data-testid="new-project-modal"]')
  await page.click('[data-testid="new-north-button"]')
  await wait(500)
  assert.equal(await rows(), 3)
  await assertNoRenderError()
  await page.screenshot({ path: path.join(artifacts, '10a-north-project.png') })
  await page.click('[data-testid="open-project-button"]')
  await wait(900)
  assert.equal(await rows(), rowsBeforeReopen, '重新打开 .fmt 后对象数量应恢复')
  await page.screenshot({ path: path.join(artifacts, '10-reopened-fmt.png') })

  // 11. 导出：显存 PAL 预览、色彩损失提醒、SHP/PAL 文件结构
  await page.evaluate((dir) => window.localStorage.setItem('ra2.exportDir', dir), exportDir)
  await page.click('[data-testid="export-button"]')
  await page.waitForSelector('[data-testid="export-modal"]')
  await page.waitForSelector('[data-testid="export-preview-image"]', { timeout: 30000 })
  await wait(400)
  assert.equal(await field('export-dither').isChecked(), true)
  assert.ok((await page.locator('.color-loss-warning').count()) === 1, '颜色超过 255 时应显示损失提醒')
  await field('export-base-name').fill('e2e-cover')
  await page.screenshot({ path: path.join(artifacts, '11-export-dialog.png') })
  await page.click('[data-testid="export-include-png"]')
  await page.click('[data-testid="export-confirm"]')
  await page.waitForSelector('[data-testid="export-success-modal"]', { timeout: 30000 })
  await wait(300)
  await page.screenshot({ path: path.join(artifacts, '12-export-success.png') })
  const exported = readdirSync(exportDir).sort()
  assert.deepEqual(exported, ['e2e-cover.pal', 'e2e-cover.shp', 'e2e-cover_preview.png'])
  const shp = new Uint8Array(readFileSync(path.join(exportDir, 'e2e-cover.shp')))
  const pal = new Uint8Array(readFileSync(path.join(exportDir, 'e2e-cover.pal')))
  assert.equal(shp.length, 32 + 800 * 520)
  assert.equal(new DataView(shp.buffer).getUint16(2, true), 800)
  assert.equal(new DataView(shp.buffer).getUint16(4, true), 520)
  assert.equal(new DataView(shp.buffer).getUint16(6, true), 1)
  assert.equal(new DataView(shp.buffer).getUint32(28, true), 32)
  assert.equal(pal.length, 768)
  assert.ok(Math.max(...pal) <= 63)
  const indices = shp.subarray(32)
  assert.equal(indices.includes(0), false, '载入图索引 0 不得出现在不透明输出中')
  await page.click('[data-testid="export-success-close"]')
  await wait(200)

  // 12. 素材管理面板可以打开
  await page.click('[data-testid="assets-button"]')
  await page.waitForSelector('[data-testid="asset-manager-modal"]')
  await page.screenshot({ path: path.join(artifacts, '13-asset-manager.png') })
  await page.click('[data-testid="asset-manager-modal"] [data-testid="modal-close"]')
  await wait(150)

  // 13. 自定义底图起点
  await page.click('[data-testid="new-project-button"]')
  await page.waitForSelector('[data-testid="new-project-modal"]')
  {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.click('[data-testid="new-custom-button"]')
    ])
    await chooser.setFiles(sampleCustomBase)
  }
  await page.waitForSelector('[data-testid="base-canvas"]')
  await wait(700)
  assert.match(await page.locator('[data-testid="object-row-base"]').innerText(), /自定义底图/)
  await page.screenshot({ path: path.join(artifacts, '14-custom-base.png') })

  // 14. 全新工程：重命名、右键菜单顺序、显隐、锁定、删除阻止与剪贴板快捷键
  await page.click('[data-testid="new-project-button"]')
  await page.waitForSelector('[data-testid="new-project-modal"]')
  await page.click('[data-testid="new-world-button"]')
  await page.waitForSelector('[data-testid="base-canvas"]')
  await wait(500)
  await openMenu(300, 150)
  await page.click('[data-testid="ctx-add-arrow"]')
  await page.waitForSelector('[data-testid="style-picker-modal"]')
  await page.click('[data-testid="style-option-generic"]')
  await wait(350)

  // 对象条目的右键菜单前两项必须是“删除”“命名”
  await page.click('[data-testid="object-row-arrow-1"]', { button: 'right' })
  await page.waitForSelector('[data-testid="context-menu"]')
  let firstTwo = (await page.locator('.context-menu .context-item').allTextContents()).slice(0, 2)
  assert.deepEqual(firstTwo, ['删除', '命名'], '对象右键菜单前两项应为删除与命名')
  await page.screenshot({ path: path.join(artifacts, '15-object-row-menu.png') })
  await page.click('[data-testid="row-rename"]')
  await page.waitForSelector('[data-testid="rename-modal"]')
  await page.fill('[data-testid="rename-input"]', '主箭头')
  await page.click('[data-testid="rename-apply"]')
  await wait(250)
  assert.equal(
    await page.locator('[data-testid="object-row-arrow-1"] .object-row-name').innerText(),
    '主箭头',
    '重命名后对象管理栏名称应更新'
  )
  assert.equal(await field('prop-object-name').inputValue(), '主箭头')

  // 画布上右键已选对象：对象菜单前两项同样是删除和命名
  await clickLogical(300, 150, 'right')
  await page.waitForSelector('[data-testid="context-menu"]')
  firstTwo = (await page.locator('.context-menu .context-item').allTextContents()).slice(0, 2)
  assert.deepEqual(firstTwo, ['删除', '命名'])
  await page.keyboard.press('Escape')
  await wait(150)

  // 选中用户对象时，空白画布右键菜单前两项也是删除和命名
  await clickLogical(700, 450, 'right')
  await page.waitForSelector('[data-testid="context-menu"]')
  firstTwo = (await page.locator('.context-menu .context-item').allTextContents()).slice(0, 2)
  assert.deepEqual(firstTwo, ['删除', '命名'])
  assert.equal(await page.locator('[data-testid="ctx-selected-delete"]').count(), 1)
  await page.keyboard.press('Escape')
  await wait(150)

  // Shift+V：显示/隐藏
  await page.click('[data-testid="object-row-arrow-1"]')
  await page.keyboard.press('Shift+V')
  await wait(200)
  assert.equal(await page.locator('[data-testid="object-row-arrow-1"]').getAttribute('data-hidden'), 'true')
  assert.equal(await field('prop-object-visible').isChecked(), false)
  await clickLogical(300, 150)
  await wait(150)
  assert.equal(await activeRowName(), '底图', '隐藏对象不参与画布点选')
  await page.click('[data-testid="object-row-arrow-1"]')
  await page.keyboard.press('Shift+V')
  await wait(200)
  assert.equal(await page.locator('[data-testid="object-row-arrow-1"]').getAttribute('data-hidden'), 'false')
  assert.equal(await field('prop-object-visible').isChecked(), true)

  // Shift+C：锁定后不可编辑、不可删除
  await page.click('[data-testid="object-row-arrow-1"]')
  await page.keyboard.press('Shift+C')
  await wait(200)
  assert.equal(await page.locator('[data-testid="object-row-arrow-1"]').getAttribute('data-locked'), 'true')
  assert.equal(await field('prop-object-locked').isChecked(), true)
  assert.equal(await field('delete-object-button').isDisabled(), true)
  assert.equal(await field('prop-arrow-x').isDisabled(), true)
  assert.equal(await field('prop-object-name').isDisabled(), true)
  assert.equal(await field('prop-object-z').isDisabled(), true)
  const lockedRowCount = await rows('arrow')
  await page.click('[data-testid="object-row-arrow-1"]')
  await page.keyboard.press('Delete')
  await wait(250)
  assert.equal(await rows('arrow'), lockedRowCount, '锁定对象不能删除')
  assert.match(await page.locator('.toast-error .toast-message').last().innerText(), /锁定/)
  await page.screenshot({ path: path.join(artifacts, '16-locked-object.png') })

  // 锁定对象拖动不可改变位置（拖动会落到空白/底图，而不是移动锁定对象）
  const lockedX = await numberValue('prop-arrow-x')
  const lockedY = await numberValue('prop-arrow-y')
  await page.click('[data-testid="object-row-arrow-1"]')
  await dragLogical(300, 150, 520, 300)
  await wait(200)
  await page.click('[data-testid="object-row-arrow-1"]')
  assert.equal(await numberValue('prop-arrow-x'), lockedX, '锁定对象不可移动')
  assert.equal(await numberValue('prop-arrow-y'), lockedY, '锁定对象不可移动')

  // Shift+C 解除锁定
  await page.click('[data-testid="object-row-arrow-1"]')
  await page.keyboard.press('Shift+C')
  await wait(200)
  assert.equal(await page.locator('[data-testid="object-row-arrow-1"]').getAttribute('data-locked'), 'false')
  assert.equal(await field('prop-arrow-x').isDisabled(), false)

  // Ctrl+C / Ctrl+V：复制粘贴对象
  await page.click('[data-testid="object-row-arrow-1"]')
  await page.keyboard.press('Control+c')
  await wait(150)
  await page.keyboard.press('Control+v')
  await wait(300)
  assert.equal(await rows('arrow'), 2)
  assert.equal(await activeRowName(), '主箭头 副本', '粘贴出来的副本应自动使用不冲突的名称')

  // Ctrl+X：剪切当前副本；再粘贴回来
  await page.locator('[data-testid^="object-row-"][data-active="true"]').click()
  await page.keyboard.press('Control+x')
  await wait(300)
  assert.equal(await rows('arrow'), 1)
  await page.keyboard.press('Control+v')
  await wait(300)
  assert.equal(await rows('arrow'), 2)
  assert.equal(await activeRowName(), '主箭头 副本')

  // Shift+X：快捷删除
  await page.locator('[data-testid^="object-row-"][data-active="true"]').click()
  await page.keyboard.press('Shift+X')
  await wait(250)
  assert.equal(await rows('arrow'), 1)

  // 15. 显示权重：更高权重优先被点选，并覆盖较低权重
  await page.click('[data-testid="new-project-button"]')
  await page.waitForSelector('[data-testid="new-project-modal"]')
  await page.click('[data-testid="new-world-button"]')
  await page.waitForSelector('[data-testid="base-canvas"]')
  await wait(450)
  await openMenu(300, 150)
  await page.click('[data-testid="ctx-add-arrow"]')
  await page.waitForSelector('[data-testid="style-picker-modal"]')
  await page.click('[data-testid="style-option-generic"]')
  await wait(300)
  await openMenu(500, 240)
  await page.click('[data-testid="ctx-add-arrow"]')
  await page.waitForSelector('[data-testid="style-picker-modal"]')
  await page.click('[data-testid="style-option-generic"]')
  await wait(300)
  assert.equal(await rows('arrow'), 2)

  await page.click('[data-testid="object-row-arrow-1"]')
  await setNumberField('prop-arrow-x', 340)
  await setNumberField('prop-arrow-y', 240)
  await page.click('[data-testid="object-row-arrow-2"]')
  await setNumberField('prop-arrow-x', 340)
  await setNumberField('prop-arrow-y', 240)
  await setNumberField('prop-object-z', 700)

  await page.click('[data-testid="object-row-base"]')
  await clickLogical(340, 240)
  await wait(180)
  assert.equal(await activeRowName(), '箭头 2', '显示权重更高的对象应优先被选中')
  await page.screenshot({ path: path.join(artifacts, '17-z-priority-high.png') })

  await page.click('[data-testid="object-row-arrow-2"]')
  await setNumberField('prop-object-z', 500)
  await page.click('[data-testid="object-row-base"]')
  await clickLogical(340, 240)
  await wait(180)
  assert.equal(await activeRowName(), '箭头 1', '显示权重较低的对象不应盖住更高权重的对象')
  await page.screenshot({ path: path.join(artifacts, '18-z-priority-flipped.png') })

  // 16. 防御颜色：与箭头一致，使用样式默认色、可单独改色、不受主题影响并可恢复默认
  await page.click('[data-testid="new-project-button"]')
  await page.waitForSelector('[data-testid="new-project-modal"]')
  await page.click('[data-testid="new-world-button"]')
  await page.waitForSelector('[data-testid="base-canvas"]')
  await wait(450)
  await openMenu(620, 250)
  await page.click('[data-testid="ctx-add-shield"]')
  await page.waitForSelector('[data-testid="style-picker-modal"]')
  await page.click('[data-testid="style-option-generic"]')
  await wait(350)
  assert.equal(await rows('shield'), 1)
  assert.equal(await field('prop-shield-color').inputValue(), '#30b0fc', '新建防御应使用样式默认色')
  await field('prop-shield-color').fill('#ff6a1a')
  await wait(250)
  assert.equal(await field('prop-shield-color').inputValue(), '#ff6a1a')

  await applyTheme('allied')
  await page.click('[data-testid="object-row-shield-1"]')
  assert.equal(await field('prop-shield-color').inputValue(), '#ff6a1a', '主题切换不应改变防御颜色')
  await page.screenshot({ path: path.join(artifacts, '19-shield-color.png') })
  await page.click('[data-testid="shield-reset-color"]')
  await wait(200)
  assert.equal(await field('prop-shield-color').inputValue(), '#30b0fc', '恢复默认应回到样式默认色')
  assert.equal(await page.locator('[data-testid="shield-reset-color"]').isDisabled(), true)

  assert.equal(pageErrors.length, 0, `页面不应抛出未处理错误：${pageErrors.map((error) => error.message).join('; ')}`)
  console.log('E2E 通过：新建、主题、箭头、防御颜色、镜头、预览、.fmt、导出、素材管理、自定义底图、对象菜单/重命名/显隐/锁定、剪贴板与显示权重')
} catch (error) {
  try {
    if (page) await page.screenshot({ path: path.join(artifacts, 'e2e-failure.png') })
  } catch {
    // ignore screenshot failures
  }
  console.error('E2E 失败：', error)
  process.exitCode = 1
} finally {
  if (browser) await browser.close().catch(() => undefined)
  if (app.pid) {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(app.pid), '/T', '/F'], { stdio: 'ignore' })
    } else {
      app.kill()
    }
  }
}
