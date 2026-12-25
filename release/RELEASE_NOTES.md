## 刷题通 v5.8.0

首个接入 GitHub Releases 应用内更新的正式版，也是首个完整开源的版本；同一套前端代码同时发布 Android 与桌面三端。

> 安装包（同一版本号、同一套 `app/` 前端，按设备下载对应文件）：
> - Android：`ShuaTiTong_v5.8.0.apk`（versionCode 13，仅 `INTERNET` 权限，与 v5.7 同签名可覆盖安装并保留数据）
> - Windows 10/11 x64：`ShuaTiTong_v5.8.0_win.zip`（免安装，解压后双击 `ShuaTiTong.exe`）
> - Linux x64：`ShuaTiTong_v5.8.0_linux.tar.gz`（解压后运行 `./ShuaTiTong/shuatitong`）
> - macOS 11+ Apple 芯片：`ShuaTiTong_v5.8.0_mac-arm64.zip`（解压得到 `ShuaTiTong.app`）
> - macOS 11+ Intel：`ShuaTiTong_v5.8.0_mac-x64.zip`

### 本版变化

- **新增 Windows / Linux / macOS 桌面版（同一份 Electron 薄壳）**：与 Android 共用同一套 `app/` 前端，题库、练习、错题本、统计、导入、按需 AI 完全一致；450×900 竖版窗口，`Alt + ←`（macOS 为 `Cmd + ←` 或 `Cmd + [`）返回，备份导出到「文档/刷题通」，AI 请求经主进程发出；桌面端「检查更新」按当前系统自动匹配 Release 资产。
- 桌面版说明：macOS 包为 ad-hoc 签名（未购买 Apple 开发者证书、未公证），首次打开请右键 `ShuaTiTong.app` 选「打开」，或终端执行 `xattr -dr com.apple.quarantine /Applications/ShuaTiTong.app`；Linux 启动脚本带 `--no-sandbox`（仅加载本地页面），适配未开启非特权用户命名空间的发行版；桌面版数据保存在各系统用户目录，换机用备份 JSON 导入导出。
- 更新源改为 `gy3911923/shuatitong`；设置页「检查更新」可发现新版，确认后由系统浏览器下载对应安装包并覆盖安装（Android 无需「安装未知应用」权限）。
- 修复旧版内置更新源地址失效导致无法在线自检的问题。
- 开源仓库：前端源码、Android 原生壳、桌面壳、导入引擎、测试与文档全部公开（MIT）。
- 仓库与安装包不内置任何 API Key、私有接口地址或模型列表；AI 配置由用户自行填写并仅存本机。
- 构建脚本改为环境变量配置，移除个人路径与 keystore 密码；GitHub Actions 自动构建并发布 Android（`release.yml`）、Windows/Linux（`desktop.yml`）、macOS（`desktop-mac.yml`）。

### 从旧版升级

- Android 端 v5.7 及以前版本因内置更新地址失效，**需手动安装一次 v5.8.0**（同一签名，覆盖安装保留学习数据）；之后可直接在应用内「设置 → 版本与更新 → 检查更新」完成更新。
- 桌面版首次使用直接下载解压运行；后续版本在「设置 → 检查更新」中按当前系统获取对应压缩包。
