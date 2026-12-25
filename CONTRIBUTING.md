# 参与贡献

欢迎 Issue 与 Pull Request。提交前请遵守以下约定：

## 开发约定

1. **零运行时依赖**：前端保持纯 HTML/CSS/JS（`app/`），Android 壳保持手写 Java + 无 Gradle 构建链；新增依赖需先在 Issue 讨论。
2. **交互约束**：不引入破坏「选项判题零位移、按题位存状态、分层返回栈、错题本连续答对 3 次移出、顺序练习按题号分组」的改动；相关断言在 `tests/e2e_test.mjs`。
3. **不提交密钥与个人数据**：禁止提交 keystore、密码、API Key、私有接口地址、`data/` 下的本地缓存与 Chrome profile、日志与个人路径。
4. **版本与文档同步**：功能变更需同步 `CHANGELOG.md`、`docs/开发文档.md`；涉及多端边界时同步 `docs/多平台方案.md`。

## 提交前自检

```bash
# 1. 构建（需 JDK 17 + Android SDK Build-Tools 34，见 README）
bash android/pack_apk.sh

# 2. 端到端回归（需系统 Chrome，默认路径可用 CHROME_BIN 覆盖）
node tests/e2e_test.mjs

# 3. 密钥扫描（确保没有 Key / 私有地址进入仓库或 APK）
git grep -nEi 'sk-[A-Za-z0-9]{20,}|Bearer [A-Za-z0-9._-]{20,}|(api[_-]?key|secret|token)\s*[:=]\s*["'"'"'][^"'"'"']{12,}'
```

## PR 说明

- 描述改动目的、用户可见变化、影响的模块与测试方式；
- 界面改动附 390×844 手机视口截图或说明；
- 提交即表示同意以 [MIT License](LICENSE) 授权你的代码贡献；题库内容版权归原出处，请勿提交未获授权的资料。
