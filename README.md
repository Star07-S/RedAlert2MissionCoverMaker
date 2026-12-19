<div align="center">
  <img src="src-tauri/icons/icon.png" alt="RA2 Cover Maker 图标" width="112">
  <h1>红色警戒2任务封面制作器</h1>
  <p><strong>RA2 Cover Maker · Tauri 2</strong><br>
  A fan-made Windows desktop tool for crafting <em>Red Alert 2 / Yuri's Revenge</em> mission loading screens.</p>
  <p>
    <a href="https://github.com/Star07-S/RedAlert2MissionCoverMaker/releases"><img src="https://img.shields.io/badge/Download-Releases-2ea44f?style=for-the-badge&logo=github&logoColor=white" alt="Download Releases"></a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-0078D6?style=flat-square&logo=windows&logoColor=white" alt="Windows 10/11 x64">
    <img src="https://img.shields.io/badge/Tauri-2.13-24C8DB?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2.13">
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19">
    <img src="https://img.shields.io/badge/Installer-3.40%20MiB-success?style=flat-square" alt="Installer 3.40 MiB">
  </p>
</div>

![编辑器界面](docs/screenshots/editor-allied.png)

## 简介

**红色警戒2任务封面制作器** 是一个 Windows 离线桌面工具：从空白工作区开始，用世界地图、南极、北极或自定义底图制作 800×520 的《红色警戒2 / 尤里的复仇》任务载入图，并导出 8 位 SHP(TS) 与自动生成的 PAL 调色板。工程保存为 `.fmt`，可以继续编辑。

本仓库是 **Tauri 2 迁移版**：React 界面、编辑器逻辑和 [`assets.ini`](src-tauri/resources/assets.ini) 素材体系沿用早期 Electron 实现，桌面壳、文件读写与本地 IPC 改为 Tauri + Rust。Tauri 便携目录约 **6.97 MiB**，NSIS 安装包约 **3.40 MiB**，便携 zip 约 **3.96 MiB**；作为对比，早期 Electron 便携版约 **107.66 MiB**，安装包体积减少约 **96.8%**。

> 当前版本：**0.2.0**。详细需求与验收场景见 [需求规格说明](docs/需求规格说明.md)。

## ✨ 功能特性

- **四种起点**：启动后是空白工作区；新建工程可选择世界地图、南极、北极或自定义底图。
- **对象系统**：箭头、防御、自定义图片、小框/大框、预览图、阵营图标、单位图标；均支持名称、显示/隐藏、锁定和显示权重。
- **多镜头组合**：小框与大框一对一配对；大框框体大小与放大倍数独立调整，镜头连线自动绘制。
- **多个预览图**：导入 PNG/JPG 预览图，默认内容区 234×232，可调整尺寸并设置 0–100% 灰度。
- **主题与配色**：无主题（灰）、盟军、苏军、尤里；主题会改变地图与主题层的颜色并更新由主题管理的阵营图标；主题不会改变箭头与防御的颜色。
- **箭头/防御独立颜色**：每个箭头和每块防御各自保存颜色，可在属性面板改色或恢复样式默认色；改色保留明暗、白色描边与图标细节。
- **素材库**：由 [`assets.ini`](src-tauri/resources/assets.ini) + `library/` 驱动，支持在应用内查看素材清单、打开素材目录和重新读取清单。
- **剪贴板与快捷键**：对象复制、粘贴、剪切；小框/大框自动成组；用户图片随应用内剪贴板跨工程携带。
- **像素导出**：从最终画面自动生成 256 项调色板，默认开启 Floyd–Steinberg 抖动；先看 PAL 预览与颜色损失提醒，再导出 SHP + PAL（可选 PNG 预览）。
- **工程文件**：`.fmt` v2 内嵌用户导入图片，保留对象元数据与镜头配对；可读取并迁移 v1 工程。
- **Tauri 轻量壳**：不再打包 Chromium / Node，安装包约 3.40 MiB；桌面 E2E 通过 WebView2 驱动。
- **二次素材扩展**：阵营主题、箭头、防御、单位图标和预览占位都可以通过图片 + INI 条目扩展。

## 界面预览

| 对象属性、锁定与显示权重 | 导出与调色板预览 |
| :---: | :---: |
| ![对象属性](docs/screenshots/object-properties.png) | ![导出对话框](docs/screenshots/export-dialog.png) |

## 🚀 下载与运行

安装包和便携版发布在 [GitHub Releases](https://github.com/Star07-S/RedAlert2MissionCoverMaker/releases)。

| 文件 | 说明 |
| --- | --- |
| `RA2CoverMakerTauri-0.2.0-setup.exe` | NSIS 安装版 |
| `RA2CoverMakerTauri-0.2.0-portable.zip` | 便携版，解压后运行 |

便携版请保持 `ra2-cover-maker-tauri.exe`、`WebView2Loader.dll` 和 `resources/` 在同一目录，不要单独移动 exe。

### 系统要求

- Windows 10 / 11 x64。
- 系统已安装 **WebView2 Runtime**。Windows 11 通常自带；较新的 Windows 10 会随 Edge 安装。缺少时请先安装 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。
- 当前仅提供 Windows x64 构建，未针对 Windows 7/8、32 位系统、macOS 或 Linux 构建/测试。

> [!IMPORTANT]
> NSIS 安装包目前未签名，Windows SmartScreen 可能提示“未知发布者”。介意的话可以从源码构建，或核对 Release 中的文件后运行。
>
> NSIS 安装包使用 `webviewInstallMode: "skip"`，不会自动安装 WebView2 Runtime；Tauri 依赖系统已有的 WebView2。

## 🎮 基础用法

基本工作流：**新建工程 → 选择底图/主题 → 添加并调整对象 → 保存 `.fmt` → 导出 SHP / PAL**。

1. **新建工程**：启动后进入空白工作区，点击“新建工程”，选择世界地图、南极、北极或自定义的底图开始。新建后默认是灰色无主题，自动加载总边框和主题装饰。
2. **底图与主题**：在画布空白处或底图上按住左键拖动，可横向循环滑动底图；自定义底图可同时上下拖动取景。在对象管理栏右键“底图”→“编辑主题”，选择盟军、苏军、尤里或无主题，并可选自动添加阵营图标和 3 个单位图标。
3. **添加对象**：在画布空白处右键，可以增加箭头、防御（先选样式）、导入自定义图片、新建预览图、新建小框或新建大框。需要先有小框才能创建大框；有多个未配对的小框时会弹出选择配对的窗口。
4. **编辑对象**：单击画布对象或对象管理栏条目选中；右侧属性面板可精确修改位置、旋转、缩放、框体尺寸、箭头/防御颜色、名称、显隐、锁定和显示权重。右键对象或其管理栏条目可删除、命名、锁定/隐藏、更换样式/图片；菜单前两项固定为“删除”“命名”。
5. **镜头对**：小框与大框一一配对，大框画面以小框选区中心为中心取景，且只取底图（含横向循环），不包含主题装饰、图标或标记。拖动大框角柄或修改“框内区宽/高”只改框体；修改“放大倍数”只改取景放大程度。镜头连线自动生成。
6. **拖动与层级**：拖动对象移动，角柄缩放，圆形手柄旋转（按住 `Shift` 按 15° 吸附）。对象的显示权重越大，绘制越靠上，画布点选也越优先；隐藏和锁定对象不会参与画布点选。
7. **保存与导出**：`Ctrl+S` 保存当前 `.fmt`；点击“导出 SHP / PAL”，检查 PAL 预览和颜色损失提醒，设置输出基名与目标文件夹，再执行导出。隐藏对象不会进入导出画面。

> [!TIP]
> 当前没有自动保存，关闭窗口前请先按 `Ctrl+S`。新建/打开工程时会询问是否保存未保存的修改，但窗口关闭本身没有强制拦截。

## ⌨️ 快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl+C` / `Ctrl+V` / `Ctrl+X` | 复制 / 粘贴 / 剪切当前用户对象；小框与大框成组操作 |
| `Shift+C` | 锁定 / 解锁当前用户对象 |
| `Shift+X` | 删除当前用户对象 |
| `Shift+V` | 显示 / 隐藏当前对象；选中总边框或主题装饰时也可切换它们 |
| `Delete` / `Backspace` | 删除当前用户对象 |
| `Ctrl+Z` / `Ctrl+Y` | 撤销 / 重做 |
| `Ctrl+S` | 保存 `.fmt` 工程 |

- 剪切或删除带配对的小框时，会先要求确认；锁定的小框/大框会阻止相应的删除。
- 复制时对象的隐藏/锁定状态不会带到副本上；粘贴出的对象默认显示、未锁定，并保留显示权重。
- 在文本、数字输入框或弹窗中输入时，对象快捷键暂停，避免抢占原生输入；复选框、颜色和滑块控件不会拦截对象快捷键。
- 剪贴板是应用内剪贴板，不写入系统剪贴板，也不会跨应用重启保留；只支持单对象操作，小框/大框按组处理。

## 💾 工程文件说明（.fmt）

`.fmt` 是一个 ZIP 容器，当前格式版本为 **2**。可以把它改名为 `.zip` 后用任意压缩工具查看内部结构。

```text
.fmt
├─ manifest.json
│  ├─ format: "ra2-cover-fmt"
│  ├─ version: 2
│  ├─ project: { themeId, baseMap, objects, ... }
│  └─ images: [ { id, name, mime, file, width, height }, ... ]
└─ images/
   └─ 用户导入的图片副本
```

- **内嵌内容**：用户导入的预览图、自定义图片、单位图标、自定义底图等图片副本会保存在 `images/`；对象名称、显隐、锁定、显示权重、位置/旋转/缩放、箭头与防御的独立颜色、镜头配对关系和大框独立框体尺寸都保存在工程中。
- **资源引用**：内置素材（底图、主题、样式、单位图标等）按 [`assets.ini`](src-tauri/resources/assets.ini) / `library/` 路径引用，不嵌入 `.fmt`。如果工程使用了新增的自定义主题、箭头、防御或单位图标，另一台机器也需要相同的素材库。
- **兼容性**：当前版本可读取 v1 工程并自动迁移大框尺寸与对象元数据；`.fmt` v2 与 Electron 0.2.0 版格式兼容。
- **保存方式**：通过“保存”/“另存为”或 `Ctrl+S` 手动保存；支持未完成工程。导出的 SHP/PAL/PNG 单独输出，不写入 `.fmt`。

完整字段说明见 [需求规格说明](docs/需求规格说明.md)。

## 📤 导出格式

### SHP(TS)

- 单帧、800×520、8 位索引、未压缩：**32 字节文件头 + 800×520 原始索引字节**，共 416,032 字节。
- 索引 0 保留为透明，不写入画面；不透明像素使用 1–255。
- 导出前按显示权重将可见对象合成为最终画面；隐藏对象不参与输出。

### PAL

- 768 字节 = 256 条 × 3 通道；每通道为 0–63 的 VGA 6 位值。
- 每次导出从最终合成画面重新生成，不沿用固定调色板。
- 默认开启 Floyd–Steinberg 抖动；原图颜色超过 255 种时会提示可能丢失渐变/细节。
- 导出窗口提供 PAL 预览、原图/量化图切换，并可选同时输出 PAL 效果的 PNG 预览。

默认导出基名规则为 `ls800` + 阵营字母（`a` / `s` / `y`）+ 关卡号，例如盟军第 1 关为 `ls800a01.shp` / `ls800a01.pal`；可在导出窗口自定义基名。

## 🧩 导入新素材

素材库由 [`assets.ini`](src-tauri/resources/assets.ini) 和同目录的 `library/` 组成。新增阵营主题、箭头、防御、单位图标或预览占位不需要改代码，只需添加图片和 INI 条目。

只给当前工程换一张图时，可以直接在对象属性面板点击“更换图片”；这张图会内嵌进 `.fmt`。若要新增可反复使用的样式、主题或素材库条目，按本节操作。

### 1. 找到当前生效的素材目录

- **运行中的应用**：打开“素材管理”，窗口会显示当前使用的 `manifestPath` 与 `libraryDir`；点击“打开素材目录”可直接打开该目录。Tauri 便携版通常在解压目录的 `resources/` 下。
- **源码**：修改仓库中的 [`src-tauri/resources/assets.ini`](src-tauri/resources/assets.ini) 和 `src-tauri/resources/library/`。
- **安装版**：使用应用内“打开素材目录”找到实际路径；一般位于安装目录的 `resources/`。

> [!WARNING]
> 直接修改安装目录或便携副本中的资源，只会影响这一份本地程序。覆盖安装或重新安装可能恢复原始资源。要让新素材随安装包分发，请把修改放入源码的 `resources/` 并重新构建。
>
> 在源码目录手动修改素材后，不要运行 `npm run assets`：它需要未包含在本仓库中的原始 `asset/` 目录，并会重新生成、覆盖手工编辑过的素材库和 INI。

### 2. 通用步骤

1. 复制一份 [`assets.ini`](src-tauri/resources/assets.ini) 作为备份。
2. 把图片放进 `library/` 下对应的子目录（新增文件名建议使用小写英文、数字和下划线）。
3. 在 [`assets.ini`](src-tauri/resources/assets.ini) 的对应节中复制并修改一条已有条目，或按其格式新增条目。
4. 在应用内点击“重新读取素材清单”；如果替换了同名图片但内容变了，建议重启软件刷新图片缓存。
5. 在主题选择、样式选择或单位图标选择器中使用新素材。

编辑时的通用约束：

- ID 只能使用字母、数字和下划线（`A-Za-z0-9_`），并且在同一分组内唯一；`name` 可以写中文。
- `file` / `emblem` 必须是相对于 `library/` 的路径，使用 `/` 分隔，不能写绝对路径或包含 `..`。
- 只向现有节追加条目，不要重复写 `[themes]` 之类的节标题。
- 保留原有必需条目，例如 `none` 主题、`world` / `south` / `north` 底图、`border` / `decoration` / `smallFrame` / `bigFrame` / `previewFrame` 图层，以及 `[config]` 中被引用的 ID。
- 用 UTF-8 保存该 INI；修改后应用会重新校验清单，若格式有误会提示加载错误。

### 3. 新增阵营主题

把原创标识图片放进 `library/themes/`，例如 `themes/newfaction_emblem.png`，然后在 `[themes]` 节内追加：

```ini
newfaction.name=新阵营
newfaction.order=4
newfaction.background=#16324f
newfaction.accent=#3fb6ff
newfaction.mode=accent
newfaction.emblem=themes/newfaction_emblem.png
```

`[themes]` 的字段均必填：

| 字段 | 说明 |
| --- | --- |
| `name` | 主题显示名称 |
| `order` | 主题卡片排序，数值越小越靠前；盟军/苏军/尤里当前为 1/2/3 |
| `background` | 透明区域露出的底色，`#RRGGBB` |
| `accent` | 主题强调色，用于底图、装饰的换色处理，`#RRGGBB` |
| `mode` | `accent` 用于有颜色的阵营主题；`gray` 用于去色且不添加主题图标的无主题模式 |
| `emblem` | 阵营标识图片，相对 `library/` 的路径；会随主题色处理 |

保存并重新读取后，打开“编辑主题”即可看到新主题卡片。勾选“阵营图标”时，如果工程里还没有阵营图标，会添加一个使用新 `emblem` 的图标；已有由主题管理的阵营图标会随主题切换更新。选择新主题后，“3 个单位图标”仍按 `[config] unitPlaceholder` 填入全局占位图，可在对象管理栏逐个替换。

当前主题系统的边界：

- 主题是**换色 + 标识**，不是整套主题美术。通过 INI 无法为每个主题指定独立底图或独立主题装饰画；地图与主题层使用共享素材并按主题色处理。
- 主题标识会随主题色换色/去色，准备素材时请使用透明背景的标识图，而不是希望原样保留的多色图。
- 新主题若 ID 不是 `allied` / `soviet` / `yuri`，导出窗口的快速命名会按 `a`（盟军）处理，生成例如 `ls800aXX` 的默认基名；可以手动修改。
- 新主题的预览空槽位仍使用 `[config] previewPlaceholderAllied`；只有 `soviet` 会使用 `previewPlaceholderSoviet`。

如果希望新建工程默认进入新主题，可在 `[config]` 中把 `defaultTheme` 改为新主题 ID；否则新工程仍是默认灰色，之后在“编辑主题”中切换。

### 4. 新增箭头样式

把图片放进 `library/markers/`，例如 `markers/custom_arrow.png`，然后在 `[arrows]` 节追加：

```ini
customarrow.name=自定义箭头
customarrow.file=markers/custom_arrow.png
customarrow.key=none
customarrow.color=#ffcc00
customarrow.trim=alpha
```

| 字段 | 说明 |
| --- | --- |
| `name` | 箭头样式名称 |
| `file` | 相对 `library/` 的图片路径 |
| `key` | `none` 表示图片自带透明通道；`blue` 表示运行时去除旧式纯蓝背景 |
| `color` | **必填**，箭头默认主色；单支箭头改色时以该主色作为替换源 |
| `trim` | `alpha` 按透明边界裁剪为精灵；`none` 保留原画布 |

新增后进入“增加箭头 → 选择箭头样式”即可看到。`color` 应填写素材实际的主色（例如旧黄色箭头填 `#f8f800`，通用蓝色箭头填 `#0888d8`），这样在对象属性里改色才能正确替换。箭头/防御没有单独的 INI 尺寸字段，初始大小取决于处理后的图片像素尺寸，建议使用与现有素材相近的小尺寸透明 PNG。

防御样式在 `[shields]` 节配置，字段为 `name`、`file`、`key`、`color`、`trim`。`color` 与箭头一样用于默认色和“恢复默认”；如果自定义样式没有提供 `color`，运行时回退到 `#f8f800`（内置样式均显式配置了自己的默认颜色）：

```ini
customshield.name=自定义防御
customshield.file=markers/custom_shield.png
customshield.key=none
customshield.color=#30b0fc
customshield.trim=alpha
```

### 5. 其他可通过素材库扩充的类型

| 分组 | 字段 | 说明 |
| --- | --- | --- |
| `[shields]` | `name`、`file`、`key`、`color`、`trim` | 防御样式；`color` 缺省时回退到 `#f8f800`，每个防御实例可单独改色 |
| `[units]` | `name`、`file`、`side` | 单位图标；`side` 只能是 `allied` / `soviet` / `yuri` / `other`，按 76×60 显示 |
| `[previewPlaceholders]` | `name`、`file`、`side` | 预览空槽位占位图 |
| `[arrows]` | `name`、`file`、`key`、`color`、`trim` | 箭头样式 |
| `[themes]` | `name`、`order`、`background`、`accent`、`mode`、`emblem` | 阵营主题 |
| `[config]` | 默认主题、占位单位、预览占位、默认位置/尺寸等 | 引用的主题/单位/占位 ID 必须存在 |

当前内置素材数量：底图 3、主题 4、图层 6、箭头 8（含通用箭头）、防御 6（含通用防御）、单位图标 100、预览占位 2。

底图和固定图层不在可自由扩充的范围内：新建工程界面固定提供世界地图/南极/北极/自定义底图四种起点，固定结构图层也有固定的功能和 ID。需要新的底图时，在“新建工程”里选择“从自定义的底图开始”并导入图片。

## 🧱 技术栈与架构

- **界面**：React 19 + TypeScript 5.9 + Vite 7 + Zustand 5。
- **桌面壳**：Tauri 2.13 + Rust；运行时使用系统 WebView2。
- **文件格式**：fflate 处理 `.fmt` 容器；SHP/PAL、INI 解析、调色板量化等为项目内实现。
- **测试**：Vitest 单元测试、Playwright + WebView2 CDP 桌面 E2E。

前端仍调用原来的 `window.ra2` 接口，由 [src/lib/tauriApi.ts](src/lib/tauriApi.ts) 适配到 Tauri 的 invoke、dialog 和 opener；Rust 命令在 [src-tauri/src/commands.rs](src-tauri/src/commands.rs) 中处理素材、工程和导出文件。

```mermaid
flowchart LR
  UI["React UI<br/>编辑器 / 画布 / Zustand"] --> Bridge["window.ra2 适配层<br/>tauriApi.ts"]
  Bridge -->|invoke| Rust["Rust 命令<br/>素材 · 工程 · 导出"]
  Bridge --> Dialog["Tauri Dialog"]
  Bridge --> Opener["Tauri Opener"]
  Rust --> Resource[("resources<br/>assets.ini + library")]
  Rust --> Files[".fmt · SHP · PAL · PNG"]
```

<details>
<summary>项目结构</summary>

```text
src/                      React 编辑器、共享逻辑和 Tauri API 适配层
src-tauri/src/            Rust 入口、命令与文件处理
src-tauri/resources/      assets.ini 与 library/ 素材库
scripts/                  素材整理、Tauri CLI 包装器和 WebView2 E2E
tests/                    Vitest 单元测试（8 个文件，54 个测试）
docs/                     需求规格说明与截图
```
</details>

## 🛠️ 开发与构建

### 环境

- Windows 10/11 x64，已安装 WebView2 Runtime。
- Node.js ≥ 22.12.0、npm。
- Rust `stable-x86_64-pc-windows-gnu`（已验证 Rust 1.100.1）；可用 `rustup default stable-x86_64-pc-windows-gnu` 切换。
- 现代 MinGW-w64：Rust 的 windows-gnu 目标要求 GCC ≥ 14.2、GNU Binutils ≥ 2.44；已验证 MSYS2 GCC 16.2.0 + Binutils 2.47。MSYS2 中可用 `pacman -S --needed --noconfirm mingw-w64-x86_64-gcc` 安装。
- Tauri CLI 通过 npm 安装，无需全局安装。

当前脚本使用 GNU 目标 `x86_64-pc-windows-gnu`。旧 MinGW 8.1 不满足要求；如果已安装 MSVC，也可以自行切换到 MSVC 目标。

### 常用命令

```powershell
npm install
npm run dev              # 启动 Vite 开发服务器 + Tauri 窗口
npm run typecheck        # 前端与测试配置类型检查
npm test                 # 54 个 Vitest 单元测试
npm run tauri:build      # 构建发布版 + NSIS 安装包
npm run tauri:build:dir  # 只构建 exe，不打包
npm run e2e              # 桌面 E2E，需先构建且系统有 WebView2
```

`npm run assets`、`npm run e2e` 的具体说明：

- `npm run assets` 从原始 `../asset` 素材目录重新生成 `library/` 和 INI；原始素材目录不在本仓库中。普通构建不需要执行它，也不要在手工修改素材后执行它。
- `npm run e2e` 会用远程调试端口启动 Tauri 应用，通过 CDP 驱动真实窗口；原生文件对话框会替换为固定测试路径，其余文件读写调用真实 Rust 命令。
- [`scripts/tauri.mjs`](scripts/tauri.mjs) 会自动寻找 MSYS2 mingw64 工具链，并处理 Tauri CLI 的 GNU 构建参数；可用 `RA2_MINGW_BIN` 指定 MinGW 路径。

### 中文路径与构建目录

如果仓库位于包含中文或较长的路径中，请把 Cargo 目标目录设为短的纯英文路径，例如：

```powershell
$env:CARGO_TARGET_DIR = 'D:\ra2-build'
```

[`scripts/tauri.mjs`](scripts/tauri.mjs) 会在短英文路径下创建指向工程的 ASCII junction，并把图标复制到 ASCII staging 目录，以避免 MinGW 的 `dlltool` / `windres` 收到中文路径参数；该包装器不会移动工程本身。工程位于正常英文短路径时可以省略 `CARGO_TARGET_DIR`。

构建产物位于 Cargo 目标目录的 `x86_64-pc-windows-gnu/release/` 及其 `bundle/nsis/` 子目录。GNU 构建生成的 `WebView2Loader.dll` 必须和 exe 放在一起，便携目录中也需要保留 `resources/`。

<details>
<summary>NSIS 打包与故障排查</summary>

- Tauri 2.13 首次打包时会下载 NSIS 3.13 和 `nsis_tauri_utils` 0.6.1。如果 GitHub 下载报 `timeout: global`，可把两个压缩包手工解压到 `%LOCALAPPDATA%\tauri\NSIS-3.13` 与 `%LOCALAPPDATA%\tauri\NSIS-plugins\nsis_tauri_utils-0.6.1`；两者在 Windows 下不区分大小写。也可以设置 `NSIS_PATH` 指向本地 NSIS。
- Rust 的 GNU 目标不能用旧 MinGW 构建；请确认 PATH 中的 GCC/Binutils 版本满足要求。旧版 MinGW（如 GCC 8.1）会导致构建脚本链接失败。
- 构建脚本通过 `--target x86_64-pc-windows-gnu` 固定使用 GNU 目标；如果改用 Visual Studio C++ Build Tools，可以去掉脚本中的 `--target` 参数。
- NSIS 安装包的 `webviewInstallMode` 为 `"skip"`，不会捆绑 WebView2 Runtime；GNU 构建的 `WebView2Loader.dll` 随安装包分发。
</details>

### 验证状态

- `npm run typecheck`：通过。
- `npm test`：8 个文件、54 个测试通过。
- `npm run e2e`：在本地构建目标与便携目录副本上通过；覆盖启动、四个起点、主题、箭头与防御独立颜色、镜头配对、预览、单位图标、`.fmt` 保存重开、SHP/PAL/PNG 导出、素材面板、对象菜单/锁定/显隐/显示权重和剪贴板快捷键。E2E 的产物截图不在版本库中。
- NSIS 安装包已通过内容检查，确认包含 exe、`WebView2Loader.dll` 和 `resources/`。真实“打开/保存”对话尚未纳入自动化，请首次使用时手动确认。

## ⚠️ 已知限制

- **WebView2 依赖**：不捆绑 WebView2 Runtime；缺少运行时的 Windows 10 机器需要先安装。便携版依赖系统已有的运行时。
- **平台与分发**：当前只提供 Windows x64 构建；安装包未签名；Tauri 版暂未实现单实例锁，同时启动多个实例不会聚焦已有窗口。
- **导出范围**：仅支持单帧、800×520、8 位未压缩 SHP(TS)；不做动画、16 位、PCX、MIX 打包或 INI 自动安装。
- **主题系统**：主题换色是色相/去色变换，不是每个阵营独立替换整套美术；阵营图标与单位图标仍有占位素材。
- **素材与占位**：`start07` 尚未提供，当前用 `unitPlaceholder` 指定的占位单位；三阵营共用 [`themes/emblem.png`](src-tauri/resources/library/themes/emblem.png) 作为主题标识。
- **对象操作**：剪贴板为应用内剪贴板，只支持单对象（小框/大框成组）复制；未实现多选复制、跨重启剪贴板。
- **保存**：没有自动保存/自动恢复，窗口关闭不会强制拦截未保存工程；请养成 `Ctrl+S` 习惯。
- **实机验证**：SHP/PAL 结构已与金标素材做字节级对照，但尚未在真实的《尤里的复仇》客户端里实机载入任务验证；高 DPI 与更多缩放比例也未全面人工检查。
- **未实现功能**：模板保存/从模板新建、多选、吸附、自动保存等 P1 交互暂未实现；当前版本聚焦单帧封面编辑。

## 📄 许可与素材声明

- 本仓库目前**未附带 LICENSE 文件**，[`package.json`](package.json) 中代码许可标记为 `UNLICENSED`。在添加明确的开源许可之前，默认保留所有权利；如果计划开源，请先补充许可证并确认其适用范围。
- `src-tauri/resources/library/` 中包含地图、单位图标、阵营标识、箭头、防御等游戏美术素材；这些素材的权利归其原权利人所有。公开发布安装包或仓库前，请确认已获得相应的使用/再分发许可，或将其替换为你有权分发的素材。本文档中的截图同样包含这些游戏素材。
- 本项目是非官方粉丝工具，与 Electronic Arts 及其关联方没有关系；《红色警戒2》《尤里的复仇》及相关名称、图标和素材归其各自权利人所有。

---

<p align="center">
  <a href="https://github.com/Star07-S/RedAlert2MissionCoverMaker/releases">Releases</a>
  ·
  <a href="https://github.com/Star07-S/RedAlert2MissionCoverMaker/issues">问题反馈</a>
</p>
