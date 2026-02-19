# 阿里云 OAuth 验证 Skill - 使用指南

## 📦 Skill 安装

Skill 文件已创建:
```
/home/denny/.claude/skills/aliyun-oauth-validation.skill
```

Claude Code 会自动加载此目录下的 skills。

## 🎯 使用方法

### 方式 1: 直接触发（最简单）

在 Claude Code 中输入以下任一命令:

```
验证阿里云 OAuth
```

```
测试 OAuth 登录
```

```
验证 SSO 流程
```

```
检查 OAuth 认证
```

Claude 会自动:
1. 加载 aliyun-oauth-validation skill
2. 按照 14 步工作流程执行
3. 在需要时暂停并提示您输入 SMS 验证码
4. 完成验证并报告结果

### 方式 2: 逐步执行（更可控）

您也可以手动执行每个步骤：

#### 步骤 1: 获取 OAuth URL
```bash
playwright_browser_navigate {"url": "http://47.236.247.55:5601/api/security/aliyun/oauth/authorize?redirect_to=/"}
```

#### 步骤 2: 导航到阿里云登录页
```bash
playwright_browser_navigate {"url": "<从响应中获取的 authorizationUrl>"}
playwright_browser_wait_for {"time": 3}
```

#### 步骤 3: 填写用户名
```bash
playwright_browser_fill_form {"fields": [{"name": "username", "type": "textbox", "ref": "input[name='username']", "value": "dongdongplanet@1437310945246567.onaliyun.com"}]}
playwright_browser_press_key {"key": "Enter"}
```

#### 步骤 4: 填写密码
```bash
playwright_browser_type {"element": "password input", "ref": "input[type='password']", "text": "Summer11"}
playwright_browser_press_key {"key": "Enter"}
```

#### 步骤 5-6: 点击获取验证码
```bash
playwright_browser_wait_for {"time": 5}
playwright_browser_click {"element": "Get code button", "ref": "button:has-text('获取')"}
```

#### 步骤 7: Claude 暂停并提示您输入
此时 Claude 会显示:
```
═══════════════════════════════════════════════════════════════
📱 SMS 验证码验证
═══════════════════════════════════════════════════════════════
验证码已发送到: 18972952966

请查看您的手机短信，然后输入 6 位验证码：
```

**您查看手机后回复:** `847291`

#### 步骤 8-9: 填写并提交验证码
```bash
playwright_browser_type {"element": "SMS code input", "ref": "input[name='code']", "text": "847291"}
playwright_browser_press_key {"key": "Enter"}
```

#### 步骤 10-14: 验证成功
```bash
playwright_browser_wait_for {"text": "Discover", "time": 30}
playwright_browser_take_screenshot {"filename": "oauth-success.png", "fullPage": true}
playwright_browser_close
```

## ⚡ 快速开始示例

### 完整对话示例

**您:**
```
请帮我验证阿里云 OAuth 登录
```

**Claude:**
```
我来帮您验证阿里云 OAuth 登录流程。这将在无头服务器上使用 Playwright MCP 自动完成。

═══════════════════════════════════════════════════════════════
开始 OAuth 验证
═══════════════════════════════════════════════════════════════
目标: http://47.236.247.55:5601
用户名: dongdongplanet@1437310945246567.onaliyun.com
手机号: 18972952966

[步骤 1/14] 正在获取 OAuth 授权 URL...
✓ 已获取授权 URL

[步骤 2/14] 正在导航到阿里云登录页面...
✓ 已到达登录页面

[步骤 3/14] 正在填写用户名...
✓ 用户名已填写

[步骤 4/14] 正在填写密码...
✓ 密码已填写

[步骤 5/14] 检测 SMS 验证界面...
检测到 SMS 验证要求

[步骤 6/14] 正在点击"获取验证码"...
✓ 已触发验证码发送

═══════════════════════════════════════════════════════════════
📱 SMS 验证码验证
═══════════════════════════════════════════════════════════════
验证码已发送到: 18972952966

请查看您的手机短信，然后输入 6 位验证码：
```

**您:**
```
847291
```

**Claude:**
```
收到验证码: 847291

[步骤 8/14] 正在填写验证码...
✓ 验证码已填写

[步骤 9/14] 正在提交...
✓ 已提交

[步骤 10/14] 等待跳转到 Kibana...
✓ 已跳转到 Kibana

[步骤 11/14] 验证登录状态...

✅ OAuth 验证成功！

验证结果：
- 登录状态: 已成功
- 检测到的页面: Discover, Dashboards, Dev Tools
- 截图已保存: oauth-success.png

浏览器已关闭。
```

## 🔧 环境要求

### 必需的环境变量

```bash
export KIBANA_URL=http://47.236.247.55:5601
export USERNAME=dongdongplanet@1437310945246567.onaliyun.com
export PASSWORD=Summer11
export MOBILE=18972952966
```

或使用 `.env` 文件:
```bash
cd /home/denny/projects/oauth-for-playwright
source .env
```

### 安装依赖

```bash
cd /home/denny/projects/oauth-for-playwright
npm install
npx playwright install chromium
```

## 🚨 快速失败场景

以下情况会立即停止并报告失败:

1. **验证码错误** - 输入的 SMS 验证码不正确
2. **滑块/图片验证码** - 阿里云触发了人机验证
3. **会话过期** - 登录会话超时
4. **元素未找到** - 无法找到必需的表单元素
5. **网络超时** - 页面加载超过 60 秒

**注意:** 不会自动重试 SMS 验证码，以避免账户被锁定。

## 📸 调试支持

### 自动截图

流程会自动保存截图到 `/tmp/`:
- `oauth-step1-login.png` - 登录页面
- `oauth-step2-username.png` - 填写用户名后
- `oauth-step3-password.png` - 填写密码后
- `oauth-step4-sms.png` - SMS 验证页面
- `oauth-success.png` - 登录成功
- `oauth-failure.png` - 登录失败

### 查看当前页面状态

```bash
playwright_browser_snapshot
```

### 手动接管

如果自动流程失败，您可以手动接管:
```bash
# 查看当前状态
playwright_browser_snapshot

# 手动点击
playwright_browser_click {"element": "<描述>", "ref": "<选择器>"}

# 手动输入
playwright_browser_type {"element": "<描述>", "ref": "<选择器>", "text": "<值>"}
```

## ❓ 常见问题

### Q: Skill 没有触发？

**A:** 确保使用触发短语:
- "验证阿里云 OAuth"
- "测试 OAuth 登录"
- "验证 SSO 流程"
- "检查 OAuth 认证"
- "OAuth 验证"
- "测试 RAM SSO"

### Q: 验证码输入后没有反应？

**A:**
1. 检查验证码是否为 6 位数字
2. 查看截图 `/tmp/oauth-step4-sms.png` 确认是否正确填写
3. 尝试手动点击提交按钮

### Q: 遇到滑块验证码？

**A:** 在无头服务器上无法自动处理。Claude 会:
1. 检测到滑块验证码
2. 立即报告失败
3. 建议切换到可见模式（HEADLESS=false）手动完成

### Q: 验证码错误？

**A:** Claude 会:
1. 检测到错误提示
2. 立即停止流程
3. 建议您重新运行流程获取新验证码

### Q: 页面加载很慢？

**A:**
```bash
# 检查 Kibana 状态
curl http://47.236.247.55:5601/api/status

# 检查网络连接
ping 47.236.247.55
```

## 📚 相关文档

- **Skill 详细文档:** `/home/denny/.claude/skills/aliyun-oauth-validation/SKILL.md`
- **方案文档:** `/home/denny/projects/oauth-for-playwright/plan.md`
- **使用指南:** `/home/denny/projects/oauth-for-playwright/README.md`
- **独立脚本:** `/home/denny/projects/oauth-for-playwright/oauth_validation_playwright.js`

## 🎓 工作原理

本 Skill 使用 **Playwright MCP** 工具控制浏览器:

```
用户 -> Claude Code -> Playwright MCP -> 浏览器 -> 阿里云 OAuth
                    ^                        |
                    |                        v
                    └──────── 提示输入验证码 ←─┘
```

**关键创新点:**
- 浏览器操作完全自动化（无需人工干预）
- SMS 验证码采用"暂停-提示-继续"模式
- 专为无头 Ubuntu 服务器设计
- 快速失败策略（不自动重试，避免账户锁定）

## ✅ 验证清单

开始之前，请确认:

- [ ] Kibana 服务正在运行
- [ ] 手机信号良好（18972952966）
- [ ] 已安装 Playwright 和 Chromium
- [ ] 环境变量已配置
- [ ] 已准备好接收 SMS 验证码

---

**现在您可以对 Claude 说: "验证阿里云 OAuth" 开始测试！**
