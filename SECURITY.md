# 安全策略

## 报告漏洞

请通过 GitHub 仓库的 **Security → Report a vulnerability**（私密漏洞报告）提交问题，不要在公开 Issue 中附带利用细节、密钥或题库内容。报告时请说明：

- 受影响版本（`设置 → 关于` 或 Release tag）
- 复现步骤与预期/实际行为
- 是否涉及敏感数据、权限或第三方接口

我们会确认后在修复版本中致谢（如你愿意署名）。

## 密钥与隐私红线

- 仓库与发布包**不得包含**任何 API Key、私有接口地址、私有模型列表、签名 keystore、keystore 密码或本机绝对路径。
- 构建与发布前必须执行密钥扫描：源码、`android/assets/index.html`、APK 内 `assets/` 与 `classes.dex`。
- 应用只申请 `INTERNET` 权限；AI 分析仅在用户点按并确认后发送当前单题。
- 用户 API Key 仅保存在本机（当前为 localStorage，浏览器/WebView 沙箱内），不随备份以外的任何渠道上传；导出备份会包含 Key，请妥善保管备份文件。
- 发现泄露请立即在 GitHub 撤销相关凭据、清理提交历史并发布新版本。
