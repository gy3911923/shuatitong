# 刷题通 · 版本变更记录

## v5.8.0（2026-12-25）

- **接入 GitHub Releases 应用内更新**：更新源修正为 `gy3911923/shuatitong`；`checkUpdateAsync` 读取 `releases/latest`（跳过 draft / prerelease，按语义版本比较），用户确认后由系统浏览器下载 APK 并交系统安装器覆盖安装，应用内不下载、不安装、不申请安装未知应用权限。
- **首次公开发布与开源**：仓库公开全部源码、构建脚本、导入引擎、E2E 测试、文档与已签名 APK；补充 MIT `LICENSE`、`SECURITY.md`、`CONTRIBUTING.md`、`.gitignore`、`docs/多平台方案.md`。不包含 API Key、私有接口地址、私有模型列表、keystore 与个人路径。
- **CI 自动发布**：`.github/workflows/release.yml` 在 `release/` 变化时用 `gh release create` 创建 `v{versionName}` Release 并上传 APK；Release 正文即客户端更新说明。
- **构建链可移植**：`android/pack_apk.sh` 去掉硬编码个人路径与 keystore 密码，改为环境变量（`ANDROID_BUILD_HOME`、`KEYSTORE_PASS` 等），自动从 Manifest 读取版本并命名产物；`build-android.bat` 更新为调用该脚本。
- **升级提示**：v5.7 及更早版本因更新源地址失效无法在线自检，需手动安装一次 v5.8.0（同签名覆盖、数据保留）；之后即可在应用内检查更新。
- **多平台调研与 Windows 桌面版落地**：完成 Tauri 2 / Capacitor / Flutter / Electron / 原生薄壳方案对比（`docs/多平台方案.md`）；先试 C# WinForms + WebView2 因导航 `ConnectionAborted` 放弃，改用 Electron 45 薄壳（`platforms/desktop/`：`main.js`、`preload.js`、`build_assets.js`、跨平台 `pack.py`），与 Android 共用同一套 `app/` 前端与同名 `AndroidBridge` 桥；新增 `app/platform.js` 桥适配（各端构建时内联，浏览器预览自动降级）。Windows 免安装包 `ShuaTiTong_v5.8.0_win.zip`（约 140MB，解压双击 `ShuaTiTong.exe`），桌面冒烟 `tests/desktop_smoke.mjs` 17 项全过。
- **桌面壳桥能力**：版本号、`Alt+←` 返回、剪贴板、备份导出到 `文档\刷题通`、GitHub Releases 更新检查（识别 `*_win.zip` 桌面资产）、AI 请求经主进程 `net.fetch` 绕开 CORS、外部链接交系统浏览器、单实例运行；Android 端 `pack_apk.sh` 同步内联 `app/platform.js`，前端行为不变。
- **桌面三端统一出包**：`platforms/desktop/pack.py` 一个脚本产出 `ShuaTiTong_v*_win.zip`、`ShuaTiTong_v*_linux.tar.gz`、`ShuaTiTong_v*_mac-arm64.zip`、`ShuaTiTong_v*_mac-x64.zip`；`.github/workflows/desktop.yml`（Windows / Ubuntu）与 `.github/workflows/desktop-mac.yml`（macOS，因托管 macOS 运行器容量紧张排队 15 分钟会被平台取消，独立成工作流可单独重跑）在真实运行器上构建、跑 `tests/desktop_smoke.mjs` 冒烟后自动挂到同一 Release；`release.yml` 在 Release 已存在时改用 `gh release edit` 同步更新正文。macOS 包改 `Info.plist`、改名可执行文件并做 ad-hoc 签名；Linux 包提供带 `--no-sandbox` 的启动脚本；主进程更新资产改为按平台挑选（`_win` / `_linux` / `_mac-arm64` / `_mac-x64`），macOS 保留应用/编辑/窗口菜单（`Cmd+C/V` 可用）并以 `Cmd+←` / `Cmd+[` 返回。
- 回归：E2E 166 项断言全过（`tests/e2e_test.mjs`），APK 密钥/私有串扫描为空，v2/v3 签名通过。

## v5.7.0（2026-12-25）

- **移除所有内置默认 API 配置（安全修订，不升版本号）**：删除 `AI_DEFAULT_KEY`、`AI_PRESET_KEYS`、私有聚合预设、私有模型列表与跨模型回退表；安装包内不含任何 API Key、私有接口地址或私有模型名。首次安装 AI 配置为空（`custom`），需用户在「设置 → 按需 AI 分析」自行选择公共预设（DeepSeek / Kimi / 通义 / OpenAI / Ollama）或自定义接口并填写自己的 Key。
- **AI 配置改为「用户自备接口 + 自动识别」**：预设只带入公共 Base URL 与默认模型名，不自动填充 Key；套用预设会清空 Key 输入框避免错配。旧版本升级后，`aiMigrateSettings()` 会把不在公共预设表中的旧内置预设（含历史默认 Key）清空为未配置状态，避免本机残留。
- **自动获取并点选模型**：设置页「获取模型列表」走原生异步 `aiHttpAsync("GET", .../models)`，自动识别接口返回模型，过滤图像生成模型（Seedream 等）并提示；以芯片形式点选模型。未配置时不展示任何内置模型芯片。
- **配置自动纠错与连接验证**：「保存并验证」先规范化 Base URL（补协议、去多余路径与 `/chat/completions`、缺 `/v1` 时补全）与 Key（去空格/引号/换行），保存后立刻发轻量 `ping` 验证，成功显示耗时；保存 AI 设置不覆盖 `instant/autoNext/autoUpdate` 等已有设置。
- **错误诊断**：401（密钥不匹配/带引号）、404（接口地址写错 vs 模型不存在）、429（限流/图像模型）、5xx/504（上游超时）、无网络分别给出中文原因与处理建议，并附原始信息；按需分析只请求用户当前配置的接口与模型，不再跨模型自动回退，避免把 A 接口模型名发往 B 接口。
- 原生新增异步请求桥 `aiHttpAsync(method,url,auth,body)` + 回调 `window.__aiHttpDone(json)`，支持 GET/POST，超时 connect 10s / read 45s；旧同步 `aiRequest` 保留兼容。
- 回归：E2E [10] 段更新为无内置密钥、迁移清空旧预设、公共预设不带 Key、模型识别与图像过滤、保存验证、401/404/504 文案与单模型分析断言；权限仍仅 `INTERNET`，v2/v3 签名通过。
- 说明：本版本 APK 与离线 HTML 均不含任何真实 Key；如曾分享旧版 APK（v5.6 及以前），旧版内曾写入隐私 Key，请不要再分发。

## v5.6.0（2026-12-25）

- **支持微信 / 系统分享题库文件直接导入**：`MainActivity` 改 `singleTask`，清单新增 `ACTION_SEND`、`ACTION_SEND_MULTIPLE`、`ACTION_VIEW`（`content` / `file`）及其 MIME 声明（JSON、纯文本、CSV/TSV、Markdown、常见变体、octet-stream、Excel/Word/PDF），应用可出现在「用其他应用打开 / 分享」列表中。原生读取 `EXTRA_STREAM` 或 `EXTRA_TEXT` 中的 URI，按显示名校验扩展名与二进制内容、限 2MB、UTF-8 失败回退 GBK，通过 `takeSharedFiles()` + `window.__androidShareIncoming()` 交给前端；单个有效文本文件直接导入并打开新题库，二进制文件给出转 CSV/JSON 指引，解析失败说明具体原因并提供「查看格式说明」。
- **导入功能补全格式讲解与引导**：首页 / 题库页 / 设置页统一打开底部导入面板，含三步引导、四个标签（JSON / CSV 表格 / TXT 文本 / 清洗规则）、真实示例、一键复制模板、填入示例试用、清洗规则（必填字段、答案写法、题型范围、校验与去重、大小限制、Excel/Word 转换、微信转发路径）。导入新增逐题归一与校验报告：跳过项标出序号与原因（缺答案、答案不在选项、单选多答、重复、不支持填空/简答），全部无效时就地面板报错并保留文本。
- **修复文件选择器重复导入与误判**：`onActivityResult` 只把 URI 交回 WebView，由页面 `change` 事件统一解码读取；不再由原生额外调用 `__androidImport`，避免同文件被导入两次、备份文件被当作题库处理。CSV/TSV 解析支持带引号字段与换行、A–J 选项列；TXT 支持题号/第N题分块、连写选项与判断题自动补选项。
- 回归：E2E 扩至 143 项断言全过（引导面板与标签、模板示例、JSON/CSV/TXT 导入与题型归一、跳过原因报告、面板内错误、无效题库拦截、分享 JSON 直达、Excel 转化指引、坏文件解析报错），零 JS 异常；权限仍仅 `INTERNET`，v2/v3 签名通过；v5.5 APK 已标「删除」归档。

## v5.5.0（2026-12-25）

- **删除手势改为向左滑动**：删除区移到卡片右侧（`right:0`，84px 红色「删除」），卡片左滑露出，符合右手拇指操作习惯；展开态卡片取 `translateX(-84px)`，容器 `touch-action:pan-y`，纵向滚动不受影响。界面提示同步改为「左滑可删除」。
- **修复点「删除」反而进入题库详情**：根因是旧实现 `touchstart` 一落在展开态卡片上就立刻 `closeBankSwipe()`，手指按在「删除」按钮上时卡片在 `touchend` 前已缩回原位，随后浏览器派发的 click 命中回到原位的 `.bank-card`，触发 `open-bank`。现改为触点落在 `.bank-del` 上不参与滑动、不改展开态，点按直接进确认弹窗；横向拖动后的合成 click 由捕获阶段统一吞掉，防止滑动收回时误触进入题库；新 `touchstart` 立即解除抑制。
- **修复点在卡片其他位置的行为**：卡片展开时点卡片只收回、不进入详情，保持原设计，并由回归断言锁定。
- 回归：E2E 扩至 120 项断言全过（左滑展开几何、触点落在删除按钮上的 touchstart→touchend→click 真实路径、取消不删且不跳转、展开态点卡片只收回、内置库隐藏/恢复、导入库删除清数据），零 JS 异常；权限仍仅 `INTERNET`，v2/v3 签名通过，v5.4 APK 已标「删除」归档。

## v5.4.0（2026-12-25）

- **修复「我的题库」内系统返回直接退出**：首页「我的题库」点卡片进入题库详情时走的是 `renderBankDetail()` 直调，未经过 `render()`，函数末尾也没有 `syncBackState()`，导致 `AndroidBridge.setBackState` 仍停留在根页面的 0；系统侧滑返回时原生 `canBack=false`，直接走「再按一次退出」。现 `renderBankDetail()`、`renderBanks()`、`renderExamSetup()` 末尾均显式同步返回状态，首页→题库详情、题库标签页两级返回都恢复正常（回到主页面 / 首页）。
- **新增删除题库**：首页与题库页的题库卡片支持右滑展开 84px 删除区，点「删除」弹二次确认，确认后删除。内置题库记入 `S.hiddenBanks` 隐藏（题目从 `allBanks`/`allQuestions` 中过滤，设置页提供「恢复内置题库」一键恢复）；导入题库连同 `S.banks` 条目与 `S.extra` 题目一并清除。删除时同步清理该库题目的错题、收藏、笔记、作答记录及引用它们的进行中会话 / 模考草稿 / 每日一练题单；取消确认或点其他区域会自动收回滑出的卡片。
- 回归：E2E 扩至 116 项断言全过（新增 [8.5] 题库返回状态、右滑删除区几何、二次确认取消/确认、内置库隐藏与恢复、导入库连同题目清理），零 JS 异常；权限仍仅 `INTERNET`，v2/v3 签名通过，v5.3 APK 已标「删除」归档。

## v5.3.0（2026-12-25）

- **修复顺序练习乱序（根因：导出数组未排序）**：`export_mobile_data.py` 用 `ORDER BY source, uid` 从数据库取数，`window.__BANK__` 数组保持 uid 哈希序；虽然每库重编了连续的 `num`，但数组顺序与题号无关，`qsOfBank()` 直接透传该顺序，导致顺序练习、题库浏览、背题模式的「顺序」实为乱序，题号在页面上随机跳动。现导出时显式按「题库顺序 + 重编题号」排序，前端 `qsOfBank()` 增加按 `num` 排序兜底。
- **顺序练习恢复原卷题型分组**：三个内置题库原本均按单选→多选→判断编排（两种人 50/50/50，安规 10/10/6，保命 4/8/2），排序修复后顺序练习不再单选、判断、多选来回跳；随机练习、每日一练、模考保持打乱（设计如此）。
- 题库详情「练习范围」题型筛选芯片补充各题型题量（如「单选题 50」），选某题型 + 顺序练习即按该题型从前往后刷。
- 回归：E2E 扩至 95 项断言全过（新增 [2.5] 题号连续 1..150、前 10 题逐题递增、题型单调分组），零 JS 异常；v2/v3 签名通过，权限仍仅 `INTERNET`，v5.2 APK 已标「删除」归档。

## v5.2.0（2026-12-25）

- **修正错题本移出规则为「同一题连续答对 3 次」**：此前阈值写死为 2 次（`right_streak >= 2`），连续答对 2 次即移出，与产品预期不符。现统一为常量 `WRONG_CLEAR_STREAK = 3`，练习判分与模考交卷判分共用同一常量；中途答错一次仍将 `right_streak` 清零重计。
- **文案与状态对齐**：反馈区区分四种情形——首次答错（提示需连续答对 3 次）、末位重练答对（显示「错题本连续答对 x / 3 次，再答对 n 次移出」）、末位重练仍答错（显示次数清零，并区分本轮重练次数是否用完）、连续答对第 3 次（提示已自动移出错题本）；错题本条目改为「连续答对 x / 3 次」，空态说明同步；模考成绩与逐题复盘标出本次移出的题目。
- 回归：E2E 扩至 91 项断言全过（新增 [4.6] 错题本 3 次规则专测：1 次/2 次不移出、3 次移出、答错清零、错误次数累加；模考同规则），零 JS 异常；v2/v3 签名通过，v1–v5.1 同证书可覆盖升级，权限表仍仅 `INTERNET`。v5.1 APK 已标「删除」归档。
- 已知行为：错题被移出后再次答错，`wrong_count` 从 1 重新计数（历史错误次数不跨「移出—再入」保留）。

## v5.1.0（2026-12-25）

- **移除高敏感权限 `REQUEST_INSTALL_PACKAGES`**：该权限仅用于 v4/v5.0 的应用内自更新（下载后调起系统安装器），并非刷题功能所需。现更新流程改为「检查版本 → 提示更新说明 → 系统浏览器下载 APK → 系统安装器覆盖安装」，应用内不再下载、不再调起安装器，清单权限收敛为仅 `INTERNET` 一项普通权限（无运行时弹窗、无安装未知应用授权）。
- 代码：`update.js` 增加 `UPDATE_EXTERNAL` 外部下载模式（`openUrl` 打开 Release 附件地址），打包脚本注入 `window.__UPDATE_EXTERNAL__ = true`；原生 `downloadApkAsync`/`installApk`/`ApkFileProvider` 桥与 `MainActivity` 代码保留但不再使用（下个版本清理）。
- 回归：76 项 E2E 断言全过，更新模块断言切换为外部浏览器下载路径；`aapt2 dump permissions` 确认仅 `INTERNET`；v2/v3 签名校验通过，与 v1–v5.0 同证书可覆盖升级。v5.0 APK 已标「删除」归档。
- 说明：安装 APK 时系统提示「允许安装未知应用」属于**来源应用**（文件管理器 / 浏览器）的授权，不是本应用申请权限。

## v5.0.0（2026-12-25）

- **修复点选选项时其他选项轻微下移**：原 `.qmeta` 采用 `flex-wrap:wrap`，点选或判题后动态插入状态标签触发折行，题干与全部选项整体下移；且 `gradeCurrent()` 全量重建 DOM 并重置 `scrollTop`。现固定 `.qmeta` 单行高度 22px，状态与重练/标记标签使用固定宽占位槽；点选、判题、判分改为原地增量刷新（选项节点不销毁、滚动位置不动）。
- **修复末位重练题仍处于已答题状态**：v3/v4 的作答状态 `PRACTICE.state` 以题目 `uid` 为键，答错后追加到 `queue` 末尾的重练槽位与原槽位共享状态，导致重练时直接显示答案且拒绝作答。现改为按题位下标（queue index）存储作答状态，每个重练槽位天然独立；新增 `retryAt` 标记重练槽位、专属反馈文案与答题卡「当前题 + 对错色」叠加显示。
- **会话兼容**：加载 v4 旧会话时自动将 uid 键状态迁移到题位下标，保留已答记录。
- 回归：390×844 手机视口 76 项端到端断言全通过（含选项零位移与末位重练独立状态专测），零 JS 异常；v2/v3 签名校验通过，与 v1–v4 同证书可覆盖升级。

## v4.0.0（2026-12-25）

- **修复系统返回键 / 全面屏手势直接退出程序**：原 `MainActivity.onBackPressed()` 无条件 `finish()`。现改为 JS 维护 `canGoBack()` 与 `handleBack()`，通过 `AndroidBridge.setBackState` 同步原生；按「弹层 → 答题卡 → 考试确认 → 保存退出练习 → 题库详情 → 首页」逐级回退，仅首页 2 秒内二次返回退出。禁用 WebView overScroll 与页面 overscroll 误触。
- **新增 GitHub Releases 更新**：`checkUpdateAsync` / `downloadApkAsync` 原生异步线程 + JS 回调；`ApkFileProvider` 以 content:// 暴露更新包，`REQUEST_INSTALL_PACKAGES` 权限与安装未知应用设置引导；设置页新增版本与更新卡片，启动静默检查可开关，手动检查显示更新说明与下载进度。更新源通过 `app/update_config.js` 或打包环境变量 `UPDATE_REPO` 配置。
- **新增文档**：`README.md`、`docs/开发文档.md`、`docs/上架合规清单.md`、`CHANGELOG.md`，并录入 `E:\知识库` 新建「刷题通」工作线。
- 回归：390×844 手机视口约 64 项端到端断言全通过，零 JS 异常；APK v2/v3 签名校验通过，证书 SHA-256 与 v1–v3 一致。

## v3.0.0（2026-12-25）

- 对标 `reiqr/shiroha-quiz` 与 `CiE-XinYuChen/EXAM-MASTER` 源码重写答题状态机：`PRACTICE.state[uid]` 按题保存作答结果与草稿，翻题、退出、恢复不丢失。
- 单选 / 判断点选即判题，判对 0.8 秒自动下一题、答错停留；多选保留提交按钮。设置页增加即时判题与自动下一题开关。
- 修复每日一练当日重入只切 Tab 不重建会话的问题；退出练习保存进度，首页可续答。

## v2.0.0（2026-12-25）

- 按移动 App 范式重构：底部 5 Tab、题库选择首页、一屏一题 + 固定底部操作栏、答题卡题号点阵、逐题模考 + 倒计时 + 交卷确认 + 逐题复盘、收藏 / 笔记 / 背题 / 每日一练 / 统计热力图。
- 按 `source` 拆出 3 个独立题库（150 + 26 + 14 题），作答、错题、收藏按题库隔离；内置 190 题带答案，216 题缺标准答案列入待补队列。

## v1.0.0（2026-12-24）

- 首次交付签名 APK：WebView 壳 + 按需 AI 原生直连 + 系统文件选择导入 + 本地备份。
- 遗留问题（v2–v4 已逐项修复）：返回键直接退出、模考铺满一页无法正常翻题、无题库选择、翻题清空作答状态、单选判断需点两次、每日一练无反应。
