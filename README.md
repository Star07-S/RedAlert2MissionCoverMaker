# 红色警戒2任务封面制作器（RA2 Cover Maker）— Tauri 迁移版

Windows 离线桌面工具：从空白工作区开始，用世界地图 / 南极 / 北极 / 自定义底图制作 800×520 的红色警戒2 / 尤里的复仇任务载入图，导出 8 位 SHP(TS) 与自动生成的 PAL 调色板，并保存可继续编辑的 `.fmt` 工程。

![编辑器界面](docs/screenshots/editor-allied.png)

> 当前版本：**0.2.0（Tauri 2 迁移实验）**。本目录由 `../fmtItem/` 的 Electron 版迁移而来，React 界面、共享逻辑与素材基本原样复用，桌面壳改为 **Tauri 2 + 系统 WebView2**。旧的 Electron 版仍保留在 `fmtItem/`。功能需求见 [需求规格说明](docs/需求规格说明.md)。

## 已实现的功能

- **空白启动**：启动后是一片空白工作区；新建工程时选择“从世界地图开始 / 从南极开始 / 从北极开始 / 从自定义的底图开始”。
- **画布**：800×520；默认灰色无主题；自动加载总边框与主题装饰（可隐藏）；底图可左右循环滑动，小框内容自动跟随。
- **右键创建**：右键画布空白处增加箭头（多款式选择）、增加防御、导入自定义图片、新建小框、新建预览图、新建大框；`新建大框` 在小框存在前不可用。
- **右键对象**：右键画布上的对象或对象管理栏条目打开对象菜单；**前两项固定为“删除”“命名”**，其后是锁定/显隐及该类型的更换样式/图片等操作。
- **对象属性**：每个用户对象可自定义名称、显示/隐藏、**显示权重**（数值越大，绘制越靠上、画布点选越优先）；可锁定，锁定后不能移动、缩放、旋转、改名、调整权重、更换样式/图片、删除或剪切。对象管理栏行内也提供眼睛与锁定按钮。
- **对象管理栏**：底图固定为第一项；箭头、防御、小框、大框、预览图、阵营图标、单位图标等都在列表中；单击或 Ctrl+单击切换当前对象。隐藏/锁定状态会以“已隐藏/已锁定”标在行内。
- **属性面板**：所有对象的位置、旋转、缩放、框体尺寸、预览灰度、图片替换、颜色等都可精确输入，并带对象名称/显隐/锁定/显示权重区。
- **剪切/复制/粘贴**：`Ctrl+C` / `Ctrl+V` / `Ctrl+X`；小框/大框会作为一个配对组复制，粘贴后仍成对；引用的用户图片随剪贴板一起携带，可跨工程粘贴；连续粘贴自动偏移，自定义名称冲突时自动追加“副本”。
- **主题**：无主题（灰）/ 盟军 / 苏军 / 尤里；切换主题会着色/去色地图与主题层、更新由主题管理的阵营图标；不重复添加已存在的主题对象；**箭头与防御保持自身颜色**；锁定的主题图标不被主题切换覆盖。
- **箭头独立颜色**：每个箭头实例可单独改色（默认色来自样式；通用箭头默认蓝色 `#0888d8`，旧箭头默认黄色 `#f8f800`），改色会保留明暗、白色描边与图标细节。原始黄色箭头会被替换成所选颜色。
- **多对镜头**：小框和大框可建多对，一对一配对；**大框框体大小与“相对小框的放大倍数”是两个独立属性**：拖动大框角柄/输入框内区宽高只改框体；在属性中单独输入放大倍数改放大程度。框内画面以小框选区中心为中心取景，框体比“小框 × 放大倍数”更大时能看到选区周围更多底图；连线自动生成，仅位于底图之上、所有其他对象之下。
- **多个预览图**：导入 PNG/JPG，默认内容区 234×232，可调整尺寸、移动、替换图片，灰度 0–100% 可调。
- **单位图标**：76×60；主题默认在 (256,380)/(350,380)/(444,380) 加入 3 个占位图标，可在对象管理栏逐个替换、移动、删除或继续添加。
- **素材管理**：所有内置素材由 [`src-tauri/resources/assets.ini`](src-tauri/resources/assets.ini) 登记；应用内“素材管理”可检阅清单、打开素材目录、重新读取清单。
- **工程**：`.fmt` 为 ZIP 自包含工程包（`manifest.json` + 用户图片），未完成也可保存；重新打开后恢复主题、底图、所有对象、名称/显隐/锁定/显示权重与配对关系；当前格式版本为 2，可读取旧版 v1 并自动迁移大框尺寸与对象元数据。
- **导出**：从最终合成图按显示权重绘制可见对象，自动生成 256 项调色板（索引 0 保留透明，最多 255 个不透明色）；默认开启 Floyd–Steinberg 抖动；提供 PAL 预览、原图/量化图切换与原图颜色数提醒；输出 SHP + PAL（可选 PAL 效果的 PNG 预览）。隐藏对象不参与导出。

### 尚未完成 / 后续阶段

- 第二阶段（P1）：把当前配置保存为模板、从模板新建工程；撤销/重做之外的吸附、多选、自动保存；更多箭头/盾牌样式。
- 实际游戏内兼容：已用金标 `asset/成品/z01mdc.shp/.pal` 做过结构与字节级对照（见下），但尚未在本机《尤里的复仇》客户端里实机开一关验证。
- 占位素材：
  - `start07` 占位图目前未提供，主题添加单位图标时暂用 `单位图标们/其它/z_chronorein.png`（INI 中 `config.unitPlaceholder=other_z_chronorein`，显示名“超时空援军（暂用占位）”）。拿到 `start07` 后在 INI 的 `[units]` 中加一条、再把 `unitPlaceholder` 改成它的 ID 即可。
  - 三阵营各自干净的阵营标识尚未提供，当前主题共用 `themes/emblem.png`（即原有的紫色徽标，随主题换色/去色）。将对应 PNG 放进 `library/themes/` 并把 `[themes]` 中的 `emblem` 指向它即可。
  - 旧工具预设、`com_worldmap2x.PNG`、`sov_worldmap.png` 等未纳入首版素材库（不是所有原始素材都需要使用）。

## Tauri 迁移说明

- **体积**：Electron 便携版 **107.66 MiB**（112,892,486 字节）。Tauri 版不再打包 Chromium 与 Node：exe **4.82 MiB** + `WebView2Loader.dll` 0.15 MiB + 素材 1.99 MiB = 便携目录 **6.97 MiB**；便携 zip 3.96 MiB；NSIS 安装包 **3.40 MiB**。安装包相对 Electron 便携版减少约 **96.8%**。素材仍约 2 MB，主要变化来自运行时。
- **相同部分**：`src/App.tsx`、`components/`、`lib/`、`store/`、`src/shared/` 与 Electron 版相同；`window.ra2` API 形状保持不变，渲染器只新增了一个 `src/lib/tauriApi.ts` 适配层。
- **替换部分**：`src-tauri/` 用 Rust 实现素材清单读取、图片读取、工程读写、导出文件原子写入；文件对话框使用 Tauri dialog 插件，打开目录/定位文件使用 Tauri opener 插件。映射关系见下表。

| `window.ra2` | Tauri 实现 |
| --- | --- |
| `getAssetManifest` / `readAsset` | Rust 命令 `get_asset_manifest` / `read_asset` |
| `readProjectFile` / `writeProjectFile` | Rust 命令 `read_project_file` / `write_project_file`（base64 传输） |
| `writeExportFiles` | Rust 命令 `write_export_files` |
| `showSaveProjectDialog` / `showOpenProjectDialog` / `chooseDirectory` | `@tauri-apps/plugin-dialog` |
| `openLibraryFolder` / `showItemInFolder` | `@tauri-apps/plugin-opener` |
| `getPath` | `@tauri-apps/api/path` |

## 快速开始

### 从源码运行与构建

环境：Windows 10/11、Node.js ≥ 22.12.0、npm、Rust（`stable-x86_64-pc-windows-gnu`）、**现代 MinGW-w64**（Rust 1.100 的 windows-gnu 目标要求 GCC ≥ 14.2、GNU Binutils ≥ 2.44；本次实测 MSYS2 的 GCC 16.2.0 + Binutils 2.47），以及 **WebView2 Runtime**（Windows 10/11 通常已安装）。

当前环境没有 MSVC，因此使用 GNU 工具链。工作区原有的 `C:\Program Files\mingw64` 是 GCC 8.1 / 旧 Binutils，Rust 1.100 GNU 目标会在链接阶段失败，不能用于本项目。推荐使用 MSYS2 的 mingw64 环境：

```powershell
# 在 MSYS2 mingw64 shell 中安装现代 GNU 工具链
pacman -S --needed --noconfirm mingw-w64-x86_64-gcc
```

`scripts/tauri.mjs` 会按 `RA2_MINGW_BIN` → `E:\msys64\mingw64\bin` → `C:\msys64\mingw64\bin` 的顺序查找现代工具链并前置到 PATH；都没有时才使用现有 PATH。也可手动指定：

```powershell
$env:RA2_MINGW_BIN = 'E:\msys64\mingw64\bin'
# 中文/长工程路径下，MinGW 的 dlltool 生成 .lib 会失败；把 Cargo 目标目录设为短的英文路径。
$env:CARGO_TARGET_DIR = 'E:\rt\ra2-modern'
```

在中文工程路径下构建时必须设置 `CARGO_TARGET_DIR`（E2E 也读取它查找 exe）；工程位于纯英文短路径且工具链正常时可以不设置。wrapper 的 ASCII junction/图标 staging 处理源路径和 `windres` 图标路径；Cargo 目标目录仍需是外部短英文路径，否则链接器仍可能收到中文路径。

```powershell
cd fmtTauri
npm install
npm run dev          # Tauri 开发模式（自动启动 Vite :1420，再打开原生窗口）
npm run typecheck    # 前端与测试配置类型检查
npm test             # Vitest 单元测试（51 个）
npm run assets       # 从 ../asset 重新生成 src-tauri/resources
npm run tauri:build  # 生成 Windows GNU 目标的发布版与 NSIS 安装包
npm run tauri:build:dir # 只生成 exe（用于 E2E/快速验证）
npm run e2e          # 需要先构建；Playwright 通过 WebView2 CDP 做桌面冒烟测试
```

> Tauri 官方推荐 MSVC；当前环境无 MSVC，所以脚本使用 GNU 目标 `x86_64-pc-windows-gnu`。安装 Visual Studio C++ Build Tools 后可改用 MSVC 并去掉脚本中的 `--target` 参数。
> GNU 构建下 WebView2Loader 是独立 DLL，必须与 exe 同目录；Tauri 会复制它。NSIS 配置使用 `webviewInstallMode: "skip"`，不把 WebView2 运行时打入安装包；缺少 WebView2 的离线机器需要先安装该运行时。
> 开发期 Rust 工具链安装在 `%USERPROFILE%\.cargo` / `.rustup`，crate 通过 rsproxy 镜像下载。E2E 的 WebView2 远程调试只作用于测试进程。
>
> **中文路径兼容**：`scripts/tauri.mjs` 会在短英文路径下创建指向工程的 NTFS junction（默认在工程所在盘根目录或 `%TEMP%`，名为 `ra2cm-<hash>`；可用 `RA2_BUILD_JUNCTION` 覆盖），并从该路径运行 Tauri CLI；同时把图标复制到 ASCII staging 目录，通过 `--config` 覆盖 `bundle.icon`。这样 MinGW 的 `dlltool`/`windres` 不会收到中文路径参数。工程目录本身不需要移动。
>
> **NSIS 工具链缓存**：Tauri 2.13 首次打包会下载 NSIS 3.13 与 nsis_tauri_utils 0.6.1。本机已预置到 `%LOCALAPPDATA%\tauri\NSIS-3.13`（与 `nsis-3.13` 在 Windows 下等价）和 `%LOCALAPPDATA%\tauri\NSIS-plugins\nsis_tauri_utils-0.6.1`。其他环境若遇到 `timeout: global`，可把两个压缩包按该目录结构手工解压，或设置 `NSIS_PATH` 指向本地 NSIS。
>
> **本机构建产物**：整理好的 0.2.0 产物在 `release/`（不纳入 Git）：`RA2CoverMakerTauri-0.2.0-setup.exe`、`RA2CoverMakerTauri-0.2.0-portable.zip` 以及解压后的便携目录。便携目录包含 exe、`WebView2Loader.dll`、`resources/` 与 `README.txt`。

## 使用流程

1. 启动 → “新建工程” → 选择四个起点之一。新建后默认**灰色无主题**，自带底图、总边框和主题装饰。
2. 在画布**空白处**右键：
   - 增加箭头 → 选择样式；加入后拖动角柄缩放、拖顶部圆形手柄旋转，或在右侧输入精确数值/选择颜色。
   - 增加防御 → 选择样式；可旋转、缩放。
   - 导入自定义图片 / 新建预览图（选择本地 PNG/JPG）。
   - 新建小框 → 再“新建大框”（多个未配对的小框会让你选择与哪一个配对）。
   - 已经选中用户对象时，空白处右键菜单的前两项仍是该对象的“删除”“命名”。
3. 右键画布上的对象（或对象管理栏中的对象行）：前两项为“删除”“命名”，之后可锁定/显隐、更换样式/图片等。“命名”弹窗留空确定可恢复自动名称。
4. 对象管理栏中，行内锁/眼睛按钮可快速锁定和显隐；锁定对象在画布上不参与点选和拖动，但可在列表或属性中解除锁定。属性面板可直接编辑名称、显示权重、尺寸、位置、颜色等。
5. 在对象管理栏单击或 Ctrl+单击切换对象；`Ctrl+C / Ctrl+V / Ctrl+X` 复制/粘贴/剪切，`Shift+C` 锁定/解锁，`Shift+X` 删除，`Shift+V` 显示/隐藏；`Delete` 删除、`Ctrl+Z / Ctrl+Y` 撤销重做。
6. 在对象管理栏右键“底图”→“编辑主题”：选择盟军/苏军/尤里，勾选“阵营图标”“3 个单位图标”，确认。
7. 底图上按住左键拖动即可左右循环滑动；选中底图后可输入偏移/缩放/循环开关。
8. Ctrl+S 保存 `.fmt`；完成后点“导出 SHP / PAL”，检查 PAL 预览与色彩提醒，选择输出目录并导出。

### 交互约定

- 左键点空白/底图：选中底图；按住拖动：仅移动底图，其他对象位置不变。
- 图标/箭头等对象：点选后拖动移动；角柄缩放；圆形手柄旋转（`Shift` 可吸附 15°）。
- 大框内容只取底图（含横向循环），不包含装饰、图标、标记；大框边框始终覆盖自己的内容。
- **大框的框体与放大倍数独立**：拖角柄或修改“框内区宽/高”即改框体；修改“放大倍数”只改框内画面的放大程度。默认新建时框内区 = 小框宽高 × 放大倍数；框体更大时，视口在小框选区中心周围显示更多底图。
- **显示优先级**：所有用户对象按“显示权重”从小到大绘制，权重相同按创建顺序（后创建在上）；点选使用同一顺序。底图、总边框、主题装饰保持固定结构层级，不参与权重排序。
- **隐藏与锁定**：隐藏/锁定对象不出现在画布点选结果中；锁定对象在属性、管理栏与画布拖拽中均不可编辑，但可在管理栏或属性中解除锁定。隐藏对象仍可通过管理栏选中并编辑属性。
- 画布底部有缩放控制；输出尺寸与显示缩放无关。
- 预览图边框随对象尺寸九宫格保持边宽，内部图片等比铺满裁剪。

### 快捷键

| 按键 | 作用 |
| --- | --- |
| `Ctrl+C` / `Ctrl+V` / `Ctrl+X` | 复制 / 粘贴 / 剪切当前用户对象（小框/大框自动成组；剪贴板为应用内，跨工程保留引用图片） |
| `Shift+C` | 锁定 / 解锁当前用户对象 |
| `Shift+X` | 删除当前用户对象（锁定或配对锁定时会被阻止并提示） |
| `Shift+V` | 显示 / 隐藏当前对象；选中总边框/主题装饰时也可切换它们 |
| `Delete` / `Backspace` | 删除当前用户对象 |
| `Ctrl+Z` / `Ctrl+Y` | 撤销 / 重做 |
| `Ctrl+S` | 保存 `.fmt` |

> 在文本、数字输入框或重命名弹窗中输入时不会抢占原生快捷键；复选框、颜色和滑块控件不阻止对象快捷键。若聚焦在重命名弹窗或其他弹窗内，对象快捷键暂停工作。
>
> 剪切/删除小框时若还有配对大框，会先要求确认；锁定的小框或锁定的大框会阻止相应删除。粘贴出来的对象总是显示且未锁定，并保留显示权重；复制时的隐藏/锁定状态不会带到副本上，便于立即使用。

## 素材管理（assets.ini）

应用的图片素材全部位于 `src-tauri/resources/library/`，由 [`src-tauri/resources/assets.ini`](src-tauri/resources/assets.ini) 管理。原始工作区的 `asset/` 不被修改；`npm run assets` 会从原始素材重新生成素材库与 INI（**会覆盖手工修改的 INI**）。发行时该目录会作为 Tauri resource 随应用安装/分发。

### 新增素材

1. 将图片复制到 `src-tauri/resources/library/` 下的对应目录；
2. 在 `src-tauri/resources/assets.ini` 中复制并修改相应分组的一个条目（ID 在组内唯一）；
3. 启动软件，或在“素材管理”中点击“重新读取素材清单”。修改了已有文件内容或替换同名图片时，建议重启以清空图片缓存。

### 条目格式

```ini
[arrows]
generic.name=通用箭头
generic.file=markers/arrow_generic.png
generic.key=none        ; none | blue（blue 表示运行时去掉蓝底）
generic.color=#0888d8   ; 箭头默认色
generic.trim=alpha      ; none | alpha（按透明区域自动裁剪成精灵）
```

| 分组 | 主要字段 |
| --- | --- |
| `[baseMaps]` | name、file、key、wrap、tint（none/theme）、description；ID `world`/`south`/`north` 是四个起点中的前三项 |
| `[themes]` | name、order、background、accent、mode（gray/accent）、emblem（相对 library 的阵营标识文件） |
| `[layers]` | name、file、key、tint、mode（full/frame/sprite）、crop（外框宽,高,源X,Y,左,右,上,下边距）、trim |
| `[arrows]` | name、file、key、color、trim |
| `[shields]` | name、file、key、trim |
| `[units]` | name、file、side（allied/soviet/yuri/other）；图片按 76×60 显示 |
| `[previewPlaceholders]` | name、file、side |
| `[config]` | 画布尺寸、默认主题、单位占位 ID、默认位置、大框默认倍数等 |

当前内置数量：底图 3、主题 4、图层 6、箭头 8（含通用箭头）、防御 6（含通用防御）、单位图标 100、预览占位 2。

### 单位图标与旧素材

- 当前单位图标为 **76×60**（已参考 `asset/成品/z01md.png` 中 1:1 的图标验证）；不是 60×48。
- `老工具预设/`、`com_worldmap2x.PNG` 仅作参考，不在首版素材库；`世界地图底图.png` 的蓝底在运行时去掉，透明区域露出主题背景色（灰色→灰色背景，盟军→深蓝，苏军→深红，尤里→深紫）。
- 箭头/盾牌蓝底旧素材在运行时去底。
- 旧工具预设与原始素材的再分发限制请自行核实；发布前请确认素材授权。

## 输出格式

### SHP(TS)

- 单帧、800×520、8 位索引、未压缩：**32 字节文件头 + 800×520 原始索引字节**。
- 索引 0 保留且不写入画面；不透明像素使用 1–255。
- 实现与金标 `asset/成品/z01mdc.shp` 逐字节同构：把金标像素用本项目编码器重新编码，结果与金标完全一致（见 `tests/shp.test.ts`）。

### PAL

- 768 字节 = 256 条 × 3 通道；每通道 0–63（VGA 6 位）。
- 每次导出从最终合成图重新生成，不沿用固定 PAL。
- 独立渲染的 PNG 预览、PAL 预览与 SHP 索引使用同一量化结果，默认开启抖动。原图颜色超过 255 种时界面会提醒可能损失细节并展示 PAL 预览。

### `.fmt` 工程包

`.fmt` 是 ZIP 文件：

```text
manifest.json   { format: "ra2-cover-fmt", version: 2, project: {...}, images: [{id,name,mime,file,width,height}] }
images/        用户导入的图片副本（预览图、自定义底图、单位图标、自定义图片等）
```

- v2 加入了对象 `name / visible / locked / z` 与大框独立框体 `w / h`；读取 v1 时会按旧规则迁移并补齐字段。
- 内置素材（底图、主题层、样式、单位图标）按 INI 路径引用；换机器时需连同应用素材库一起使用。导出前可在软件内查看量化预览与色彩损失提醒。

## 目录结构

```text
fmtTauri/
├─ src/                        React 编辑器与纯逻辑（与 Electron 版基本一致）
│  ├─ App.tsx                  应用状态、菜单、弹窗、文件流程
│  ├─ main.tsx                 React 入口，安装 window.ra2 适配层
│  ├─ components/              画布舞台、对象管理、属性、主题、样式/单位选择、导出等
│  ├─ lib/                     图片运行时、场景渲染、命中测试、选择手柄、文件与提示
│  │  └─ tauriApi.ts           用 Tauri invoke/dialog/opener 实现 window.ra2
│  ├─ store/                   Zustand 编辑器状态 + 撤销/重做
│  └─ shared/                  纯逻辑：类型、INI、几何、调色板、SHP/PAL、.fmt、对象剪贴板
├─ src-tauri/                  Tauri 2 / Rust 壳
│  ├─ src/
│  │  ├─ main.rs                桌面入口
│  │  ├─ lib.rs                 Tauri Builder、插件与命令注册
│  │  └─ commands.rs            素材、工程、导出文件命令
│  ├─ resources/
│  │  ├─ assets.ini             素材管理文件
│  │  └─ library/               整理后的干净素材库
│  ├─ capabilities/default.json 窗口权限（core/dialog/opener）
│  ├─ icons/                    应用图标
│  ├─ Cargo.toml
│  └─ tauri.conf.json
├─ scripts/
│  ├─ prepare-assets.mjs        从原始 ../asset 整理素材并生成 assets.ini
│  ├─ tauri.mjs                 启动本地 Tauri CLI，处理现代 MinGW、ASCII 构建 junction 与图标 staging
│  └─ e2e.mjs                   Playwright + WebView2 CDP 端到端冒烟测试
├─ tests/                      Vitest 单元测试
├─ docs/                       需求文档与截图
├─ index.html
├─ package.json
├─ vite.config.ts
├─ tsconfig*.json
└─ dist/                       Vite 构建产物（生成）
```

## 测试与验证

- **单元测试（51 个）**：`npm test`
  - INI 解析与“所有登记文件确实存在”的检查；
  - SHP/PAL 结构与金标逐字节对照；
  - 调色板量化（≤255 色、抖动开关、索引 0 不出现、PAL 6 位值域）；
  - `.fmt` 打包/解包、图片嵌入、v1 → v2 大框与元数据迁移；
  - 工程默认值、主题添加/不重复、输出基名校验、镜头几何与连线；
  - 大框“框体尺寸/放大倍数独立”、对象显示权重排序、默认可见/锁定；
  - 对象剪贴板：小框/大框成组、ID 重映射、连续粘贴偏移、名称副本后缀、跨工程图片携带、锁定阻止删除；
  - 去蓝底、主题换色、箭头改色、透明裁剪、框体拖拽几何。
- **桌面 E2E**：`npm run e2e`。脚本启动 Tauri 应用，通过 WebView2 远程调试（CDP）连接真实窗口；覆盖空白启动、四起点（世界/南极/北极/自定义）、主题、箭头及独立颜色、小框/大框框体与放大倍数分离/选择弹窗、预览尺寸/灰度、单位图标、`.fmt` 保存重开、导出 SHP/PAL/PNG 与色彩提醒、素材面板，以及对象菜单前两项、重命名、显隐、锁定（字段禁用/拖动/删除阻止）、`Shift+C/V/X`、`Ctrl+C/V/X` 复制粘贴剪切与显示权重点选。产物截图在 `artifacts/e2e/`。
- **Rust 端真实命令**：E2E 通过 `window.ra2` 调用真实的 `get_asset_manifest` / `read_asset` / `read_project_file` / `write_project_file` / `write_export_files`；仅原生文件对话框替换为固定测试路径。
- 类型检查：`npm run typecheck`（`strict` + `noUnusedLocals` + `noUnusedParameters`）。
- **本机验证记录（2026-12-19）**：`npm run typecheck` 通过；`npm test` 51/51；`npm run e2e` 在 Cargo 目标构建与 `release/RA2CoverMakerTauri-0.2.0-portable` 副本上均通过；NSIS 安装包经 7-Zip 抽检包含 exe、`WebView2Loader.dll` 与 `resources`（共 134 个文件）。
- 尚未做：XCC 与实际游戏客户端载入；如你能提供测试环境，建议按[需求规格说明](docs/需求规格说明.md)验收场景执行一次并记录原版 RA2 的兼容结果。

[导出对话框截图](docs/screenshots/export-dialog.png)

[对象菜单/锁定属性截图](docs/screenshots/object-properties.png)

## 已知限制

- 每个 `小框` 最多配一个大框；同一小框已有大框后需通过属性/删除调整。
- 仅支持单帧、800×520 的 SHP(TS) 未压缩输出；不做动画、16 位、PCX、MIX 打包、INI 自动安装。
- 主题换色是色相/去色变换（保留明暗、透明与灰度细节），不是按阵营替换整套全新美术；三阵营标识当前为共用占位。
- 初始主题为灰色：内置地图/主题装饰会被去色，直到你在“编辑主题”中选择盟军/苏军/尤里；自定义底图不随主题自动改色。
- 底图、总边框、主题装饰属于固定结构层：保留原有显示/隐藏控制（底图暂不提供隐藏），不参与改名、锁定与显示权重排序；本轮的名称/锁定/权重/剪贴板功能作用于用户对象。
- 对象剪贴板为应用内剪贴板（不写入系统剪贴板，不跨应用重启保存）；只支持单对象选择（小框/大框配对为组），未实现多选复制。
- 大框框体大于“小框 × 放大倍数”时会显示小框周围的底图；框内画面始终以配对小框选区中心为中心。锁定大框不会阻止移动其配对小框（这会改变大框取景内容）。
- 资源文件、窗口关闭未做强制未保存拦截（新建/打开工程时会询问）；正式发布前建议先 Ctrl+S。
- 未实现自定义模板功能（计划 P1）。
- **WebView2 依赖**：Tauri 版依赖系统 WebView2 Runtime（Windows 10/11 通常随 Edge 安装）；当前 NSIS 配置不捆绑运行时，完全离线且缺少 WebView2 的机器需先安装它。Electron 版没有这个依赖。
- **工具链**：当前环境使用 Rust GNU 工具链构建。Rust 1.100 的 windows-gnu 目标要求 GCC ≥ 14.2、GNU Binutils ≥ 2.44；工作区里原有的 MinGW 8.1 太旧，必须使用 MSYS2 mingw64 或等价的新版 MinGW-w64。GNU 下 `WebView2Loader.dll` 必须随 exe 分发，NSIS 安装器会处理；直接运行解压后的 exe 时也必须保留同目录 DLL。
- **尚未迁移的壳层能力**：Tauri 版暂未实现 Electron 版的单实例锁（同时打开多个实例不会聚焦已有窗口），也未做安装包代码签名；正式发布前可按需补上。
- **原生对话框测试**：E2E 用固定路径替代原生打开/保存对话框，真实对话框需人工点验；真实 `.fmt`/导出文件读写仍由 Rust 命令完成。

## 许可与素材

- 程序代码为本次项目新建；不包含下载自外部的旧工具第三方模板文件。
- `src-tauri/resources/library/` 内的图片来自工作区 `asset/`（由你方提供）。在公开分发安装包前，请确认地图、图标、标识、箭头、盾牌等素材的授权/再分发条款。
