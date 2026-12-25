# 刷题通（ShuaTiTong）

[![Release](https://img.shields.io/github/v/release/gy3911923/shuatitong?label=release)](https://github.com/gy3911923/shuatitong/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Android%207.0%2B%20%7C%20Windows%20%7C%20macOS%20%7C%20Linux-3ddc84.svg)](#安装)

本地优先、零广告、按需 AI 的刷题应用。同一套前端代码（`app/`，业务逻辑全部在内）分别运行在 Android 与 Windows / macOS / Linux 桌面：Android 是手写 WebView 壳，桌面三端共用一份 Electron 薄壳，界面、题库、作答记录、错题与学习统计完全一致并全部保存在设备本机，不注册账号、不上传题库、不埋点。仓库开源（MIT），完整源码、构建脚本、测试与发布说明均在仓库内；分发版本不内置任何 API Key。

当前版本：**v5.8.0**（Android versionCode 13，minSdk 24 / targetSdk 34，仅申请 `INTERNET` 一项普通权限，零敏感权限；Windows / macOS / Linux 桌面版同版本号，免安装压缩包）

## 核心能力

- **多题库并存**：按来源独立成库，首页与题库页均可切换；作答进度、错题、收藏按题库隔离。内置「两种人考试题库 2025·配电」150 题、「配电安规题库（第一批30题）」26 题、「保命题库·配电两种人」14 题，合计 190 道带标准答案题目；另有 216 道结构已还原但原页面无答案的题目列入待补队列，不臆造答案。**导入题库**：内置分步格式引导与 JSON / CSV / TXT 模板（可一键复制或填入示例），逐题校验并给出跳过原因；支持从微信或文件管理器「用其他应用打开 / 分享」直接转发题库文件到刷题通并自动导入为新题库。题库卡片支持向左滑动露出右侧「删除」，二次确认后删除题库及其作答记录、错题、收藏与笔记；内置题库删除后可在设置页一键恢复，导入题库连同题目一并清除。
- **逐题练习**：顺序 / 随机 / 背题 / 错题重做 / 收藏练习；顺序练习严格按题库原卷题号 1..N 出题（原卷按单选→多选→判断分组），随机练习与模考才打乱顺序；单选、判断点选即判题，多选点选后提交；判对 0.8 秒自动下一题，答错停留看解析，答错自动入错题本并排到本轮末尾重练（每题每轮最多重练 2 次）。错题本按「同一题连续答对 3 次」移出，中间答错一次即清零重计，模考判分同样计入连续次数。按题位保存状态与草稿，重练槽位与原槽位状态独立，翻题、退出、恢复均不丢失。
- **每日一练**：当日固定题单（到期错题优先 → 复习旧题 → 新题），当天可反复进入，进度续答。
- **模拟考试**：按题库、题型、题号区间、题量、时长组卷；一屏一题 + 题号点阵答题卡 + 倒计时 + 交卷二次确认 + 逐题复盘；草稿按题保存。
- **错题与统计**：错次、最近错误时间、掌握状态、个人笔记；正确率、题型分布、连续打卡、30 天热力图、薄弱项。
- **按需 AI 分析**：仅在点击「AI 分析：为什么错 / 为什么对」并逐次确认后，发送当前单题的题干、选项、用户选择、标准答案与已有依据；固定四段输出；结果按题与模型缓存，同题同模型不重复计费；不配置 Key 不影响刷题功能。安装包**不内置任何 API Key、私有接口地址或模型列表**；采用 OpenAI 兼容协议，设置页提供 DeepSeek / Kimi / Qwen / OpenAI / Ollama / 自定义预设，需自行填写自己的 Base URL、API Key 与模型名。
- **AI 配置自动识别与故障自检**：设置页点「获取模型列表」自动拉取 `/models` 并区分对话模型与图像模型（Seedream 等图像生成模型自动过滤）；Base URL 空地址、多余斜杠、带 `/chat/completions`、漏 `/v1` 自动纠正；Key 自动去空格、引号、换行；「保存并验证」保存后立即发一次轻量请求并显示耗时；401/404/429/504 给出中文原因与处理建议，不做跨服务商自动回退，避免请求被发到错误接口。
- **多格式题库导入**：App 内直接导入 JSON / CSV / TSV / TXT / Markdown（UTF-8，兼容 GBK），导入面板内置格式引导、示例模板与清洗规则，逐题校验并给出跳过原因；电脑端清洗工具 `importer/` 另支持 XLSX / XLS / DOCX / HTML 快照 / RapidOCR 行框，清洗导出 JSON 后放手机导入，跨格式按内容指纹去重。
- **本地备份**：学习数据一键导出/导入 JSON；Android 端备份写入 `Download/刷题通`。
- **版本更新**：读取本仓库 GitHub Releases 最新正式版（`app/update_config.js` → `gy3911923/shuatitong`），启动静默检查（可关）+ 设置页手动检查；发现新版本明示更新说明与版本号，用户确认后交系统浏览器下载 APK，再由系统安装器覆盖安装；应用本身不下载、不调起安装器，**无需「安装未知应用」权限**，不强制、不上传任何本机数据。
- **符合移动 App 交互范式**：底部 5 Tab、顶部导航、一屏一题、固定底部操作栏、≥52px 主按钮与 ≥56px 选项触控区；系统返回键/全面屏返回手势按「弹层 → 子页面 → 首页二次确认退出」逐级回退，不再一键退出程序。

## 安装

1. 打开 [Releases](https://github.com/gy3911923/shuatitong/releases/latest) 下载最新 `ShuaTiTong_v*.apk`，传到 Android 7.0 及以上设备安装。首次安装需在系统设置允许「安装未知来源应用」（指存放/发送 APK 的来源，如浏览器或文件管理器，不是本应用）。
2. **首次从 v5.7 或更早版本升级**：旧版内置的更新源地址已失效，无法在应用内检查到新版，需要手动安装一次 v5.8.0（同一签名，直接覆盖、保留学习数据）。安装后即可在「设置 → 版本与更新 → 检查更新」正常收到后续版本推送。
3. 之后每次新版本发布，在应用内点「检查更新」→「浏览器下载」→ 系统安装器覆盖安装即可，学习数据保留。

### 桌面版：Windows / macOS / Linux（免安装，共用一套壳）

打开 [Releases](https://github.com/gy3911923/shuatitong/releases/latest) 按系统下载对应压缩包（均内含 Electron 运行时，约 140 MB，无需另装环境）：

| 系统 | 下载资产 | 使用方式 |
|---|---|---|
| Windows 10/11 x64 | `ShuaTiTong_v*_win.zip` | 解压后双击 `ShuaTiTong.exe` |
| Linux x64 | `ShuaTiTong_v*_linux.tar.gz` | `tar -xzf` 解压后运行 `./ShuaTiTong/shuatitong` |
| macOS 11+ Apple 芯片 | `ShuaTiTong_v*_mac-arm64.zip` | 解压得到 `ShuaTiTong.app`，拖入「应用程序」 |
| macOS 11+ Intel | `ShuaTiTong_v*_mac-x64.zip` | 同上 |

- **macOS 首次打开提示「无法验证开发者」**：安装包为 ad-hoc 签名（未购买 Apple 开发者证书），右键点 `ShuaTiTong.app` 选「打开」，或在终端执行 `xattr -dr com.apple.quarantine /Applications/ShuaTiTong.app` 之后再打开。
- 学习数据保存在各系统各自的应用数据目录（Windows `%APPDATA%\shuatitong-desktop`，macOS `~/Library/Application Support/shuatitong-desktop`，Linux `~/.config/shuatitong-desktop`）；换电脑用备份 JSON 导入导出。备份导出写入「文档/刷题通」（Linux 为 `~/Documents/刷题通`）。
- 桌面版与 Android 版**共用同一套前端代码**：题库、练习、错题本、统计、导入、按需 AI 完全一致；界面为 450×900 竖版窗口（可拉伸），`Alt + ←`（macOS 为 `Cmd + ←` 或 `Cmd + [`）返回上一页，外部链接交系统默认浏览器打开，`Cmd+C/V` 等系统编辑快捷键在 macOS 上正常可用。
- 桌面版更新：设置页「检查更新」读取同一 GitHub Release，并按当前系统挑选对应资产（`_win.zip` / `_linux.tar.gz` / `_mac-arm64.zip` / `_mac-x64.zip`），点「浏览器下载」后解压覆盖即可，学习数据位于用户目录不受影响。
- Linux 版启动脚本带 `--no-sandbox`（仅加载本地页面，不访问远程页面），避免部分发行版未开启非特权用户命名空间时 Electron 沙箱拒绝启动。

**权限清单**：仅 `android.permission.INTERNET`（普通权限，无弹窗），用于 GitHub 更新检查与用户主动发起的 AI 分析；无存储、位置、通讯录、相机、电话、短信等任何敏感权限。

**关于 AI Key**：安装包内**不内置任何默认 API Key、私有接口地址或模型列表**。首次使用请到「设置 → 按需 AI 分析」选择公共预设或自定义接口，填写你自己的 Base URL、Key 与模型名，Key 仅存本机 localStorage。若从旧版本覆盖升级，首次启动会自动把旧版内置的默认预设清空为未配置状态，需重新填写自己的 Key。

**覆盖升级**：v1.0 起均使用同一枚本地签名密钥（不入库，由构建环境提供）；覆盖安装不会丢失作答与错题数据；v4 会话升级后自动迁移为按题位存储。升级前建议先在设置页导出一份学习数据备份。

## 构建

构建链无 Gradle、无第三方依赖，直接调用 JDK 17 + Android SDK Build-Tools 34（当前脚本面向 Windows Git Bash）：

```bash
# 工具链与密钥由环境变量提供（不要把 keystore / 密码提交到仓库）
export ANDROID_BUILD_HOME="$HOME/android-build"         # 含 jdk-17.0.12+7、sdk、release.keystore
export KEYSTORE_PASS="<你的 keystore 密码>"               # 或写入 $ANDROID_BUILD_HOME/keystore.pass
bash android/pack_apk.sh
```

可选环境变量：`NODE_BIN`、`PYTHON_BIN`、`KEYSTORE_PATH`、`KEYSTORE_ALIAS`、`UPDATE_REPO`（如 `owner/repo`）。脚本自动读取 `AndroidManifest.xml` 的 `versionName` 生成 `刷题通_v{主.次}.apk`。自己构建时若没有 keystore，需先用 `keytool` 生成并长期备份，否则后续无法覆盖升级。

### 桌面版（Electron，Windows / macOS / Linux 同一份代码）

```bash
cd platforms/desktop
npm install                            # 需要 Node.js 22+；国内网络可加 --registry=https://registry.npmmirror.com 并设 ELECTRON_MIRROR
node node_modules/electron/install.js  # 显式下载 Electron 运行时（npm 可能因 lock 文件跳过 postinstall）
node build_assets.js                   # 由 app/ 合并生成内嵌前端 www/index.html
python pack.py                         # 按当前系统出包：win→_win.zip，linux→_linux.tar.gz，mac→_mac-<arch>.zip
```

- `platforms/desktop/` 只有壳代码（`main.js` / `preload.js` / `build_assets.js` / `pack.py` / `icon.png`），业务逻辑全部在 `app/`，升级前端功能不需要改壳。
- `pack.py --target mac --arch arm64|x64` 需在 macOS 上执行（保留 `Electron.app` 权限、生成 `.icns`、ad-hoc 签名）；交叉架构先在 `npm_config_arch=x64` 下重跑 `install.js` 再打包。
- 云端自动出包：`app/`、`platforms/desktop/`、`release/VERSION` 变化时，`.github/workflows/desktop.yml` 用 Windows 与 Ubuntu 运行器构建、冒烟并上传 `_win.zip` / `_linux.tar.gz`；`.github/workflows/desktop-mac.yml` 单独在 macOS 运行器构建 `_mac-arm64.zip` / `_mac-x64.zip`（GitHub 托管 macOS 运行器容量紧张时排队 15 分钟会被平台取消，独立成工作流后可单独重跑，不阻塞 Windows / Linux 发布）。
- 启动调试：`ShuaTiTong.exe --remote-debugging-port=9335`，随后 `node tests/desktop_smoke.mjs 9335` 跑桌面冒烟（桥、版本、渲染、本地存储、无 JS 异常）。注意本机若设置了 `ELECTRON_RUN_AS_NODE` 环境变量，启动前需先清除，否则 Electron 会以纯 Node 模式运行。

## 更新发布

1. 修改 `android/AndroidManifest.xml` 的 `versionCode`（递增）与 `versionName`；
2. 更新 `CHANGELOG.md`、`release/VERSION`、`release/RELEASE_NOTES.md`；
3. 用**同一枚 keystore**执行 `android/pack_apk.sh`，把产物放到 `release/刷题通_v{主.次}.apk`；
4. 提交并推送 `main`；`.github/workflows/release.yml` 会在 `release/` 变化时自动以 tag `v{versionName}` 创建 GitHub Release 并上传 APK，Release 正文即客户端展示的更新说明；
5. 客户端仅比对正式版（跳过 draft / prerelease），按版本号语义比较，低于当前版本不提示。

## 开源与安全

- **开源范围**：`app/` 前端源码、`android/` 原生壳与构建脚本、`importer/` 导入引擎、`tests/` 回归测试、`docs/` 文档、`release/` 发布配置与已签名 APK 全部入库；本地构建缓存（`data/quiz.db`、抓取快照、CDP Chrome profile、日志）、签名 keystore/密码、个人环境路径不入库。
- **无密钥承诺**：仓库与 APK 不包含任何 API Key、私有接口地址、私有模型列表或签名密钥；AI 配置由用户在自己的设备上填写，仅存本机。
- **题库内容说明**：内置题库由公开/内部考试复习资料整理，仅供学习交流，版权归原出处权利人；如权利人提出异议会移除对应内容或改为可导入题库。导入自己的题库请使用 App 内 JSON / CSV / TXT 模板或 `importer/` 工具。
- **安全披露**：见 [`SECURITY.md`](SECURITY.md)；贡献流程见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

## 目录结构

```
.
├── README.md / CHANGELOG.md / LICENSE / SECURITY.md / CONTRIBUTING.md
├── app/                         # 前端源码（零第三方依赖，全平台共享）
│   ├── index.html               # 页面骨架
│   ├── mobile.css               # 移动 App 样式
│   ├── core.js                  # 全局状态、导航、题库与返回层级栈
│   ├── quiz.js                  # 逐题答题状态机、答题卡、模考、每日一练
│   ├── misc.js                  # 设置、AI、导入、备份、统计
│   ├── update.js                # GitHub Releases 检查与更新流程
│   ├── update_config.js         # 更新源仓库配置
│   ├── manifest.json / sw.js    # 离线 Web 元数据
│   └── bank_data.js             # 内置题库数据（随源码提供）
├── android/                     # Android 原生壳与构建脚本
│   ├── AndroidManifest.xml
│   ├── pack_apk.sh              # 一键编译、DEX、合并、zipalign、签名
│   ├── res/                     # 图标与主题资源
│   └── src/com/huainan/shuatitong/
│       ├── MainActivity.java    # WebView 宿主、返回分发、原生桥
│       └── ApkFileProvider.java # 更新包安全共享
├── importer/                    # Python 多格式题库导入引擎 + 自检
├── platforms/desktop/           # 桌面壳（Electron，Windows / macOS / Linux 共用一套，复用同一套 app/ 前端）
│   ├── main.js                  # 主进程：窗口、Alt+←/Cmd+← 返回、按平台选更新资产、AI 网络请求、备份落盘
│   ├── preload.js               # 预加载：向页面暴露与 Android 同名的 AndroidBridge
│   ├── build_assets.js          # 把 app/ 合并为单文件 www/index.html（与 Android 同一合并规则）
│   ├── pack.py                  # 跨平台打包：win zip / linux tar.gz / mac zip（含 arm64 与 x64）
│   └── icon.png                 # 桌面图标（macOS 打包时自动生成 .icns）
├── tests/e2e_test.mjs           # CDP 390×844 手机视口端到端回归（166 项断言）
├── tests/desktop_smoke.mjs      # 桌面壳冒烟：桥、版本、渲染、本地存储、无 JS 异常
├── release/                     # 待发布 APK、VERSION、RELEASE_NOTES
├── .github/workflows/
│   ├── release.yml              # release/ 变化时创建 GitHub Release 并上传 APK
│   ├── desktop.yml              # Windows / Linux 桌面包构建、冒烟并上传 Release
│   └── desktop-mac.yml          # macOS 桌面包（arm64 + x64，ad-hoc 签名）构建、冒烟并上传 Release
├── docs/
│   ├── 开发文档.md              # 架构、数据模型、状态机、原生桥、构建、测试、发布
│   ├── 多平台方案.md            # 跨平台架构调研与 Windows/iOS/鸿蒙移植路线
│   └── 上架合规清单.md          # 各应用商店上架准备与权限策略
└── data/                        # 本地构建/测试缓存（.gitignore 排除）
```

## 路线图

- **第一梯队（已完成）**：Android APK v5.8，完整刷题、错题、模考、统计、按需 AI、GitHub Releases 应用内更新、开源发布。
- **第二梯队（已完成桌面三端）**：Windows / Linux / macOS（arm64 与 x64）共用同一份 Electron 薄壳，v5.8.0 起随 Release 提供 `ShuaTiTong_v*_win.zip`、`ShuaTiTong_v*_linux.tar.gz`、`ShuaTiTong_v*_mac-arm64.zip`、`ShuaTiTong_v*_mac-x64.zip`；未购买代码签名证书，macOS 首次需右键「打开」。iOS（WKWebView 壳）、HarmonyOS（ArkWeb 壳）需各自工具链与签名条件（Apple 开发者账号 / 华为 DevEco 与签名），排在桌面三端之后。各端仅实现返回/快捷键、文件选择、备份存储、更新四条原生边界。详见 [`docs/多平台方案.md`](docs/多平台方案.md)。
- **待补数据**：216 道 HTML 快照 / 扫描图题目缺标准答案，需人工补录后进入刷题池。
- **上架**：按合规清单完成隐私政策、权限说明与测试设备后，再启动国内商店流程。

## 协议与致谢

本项目代码采用 [MIT License](LICENSE)。功能设计参考了 `reiqr/shiroha-quiz`（GPL-3.0，按题作答状态、即时判题、自动下一题）、`CiE-XinYuChen/EXAM-MASTER`（逐题考试与答题卡）、`qyn1126/LearnHelper`（多题库并存）、`Jiahao039/shuatixing`（每日一练与错题循环），以及 Anki / AnkiDroid / Tauri / Capacitor 的跨平台与间隔重复思想；**仅借鉴设计与架构原理，未引入任何 GPL/AGPL 代码依赖**。
