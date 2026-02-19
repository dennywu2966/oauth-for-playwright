# OAuth 半自动验证方案 - 使用 Claude Code 和 Playwright MCP

## 问题陈述

在 Ubuntu 无头服务器上验证阿里云 RAM SSO 登录流程，使用 Playwright MCP 和 Claude Code 进行端到端测试。方案采用**半自动化**模式：浏览器操作完全自动化，但 SMS 验证码需要人工输入。

## 方案概览

```
┌──────────────────┐      ┌──────────────────┐      ┌─────────────────┐
│  Claude Code     │      │  Aliyun OAuth    │      │  用户手机       │
│  + Playwright MCP│─────▶│  登录流程        │─────▶│  18972952966   │
│                  │      │                  │      │                 │
└────────┬─────────┘      └──────────────────┘      └────────┬────────┘
         │                                                   │
         │              ┌──────────────────┐                  │
         └─────────────▶│  用户输入验证码  │◀─────────────────┘
                        │  到 Claude Code  │
                        └──────────────────┘
```

**自动化部分:**
- ✅ 启动浏览器并导航到登录页面
- ✅ 自动填写用户名
- ✅ 自动填写密码
- ✅ 自动点击"获取验证码"按钮
- ✅ 自动检测 SMS 验证界面
- ✅ 自动填写验证码并提交
- ✅ 自动验证登录成功

**人工部分:**
- 📝 用户查看手机短信
- 📝 用户将验证码告诉 Claude Code

## 为什么采用半自动化？

| 方案 | 优点 | 缺点 | 成本 |
|------|------|------|------|
| **半自动化（推荐）** | 简单、稳定、无需外部服务 | 需要人工输入 SMS | **免费** |
| Twilio 全自动化 | 100% 自动 | 需要付费服务、配置复杂 | $3-4/月 |
| 2Captcha | 解决验证码 | 按次付费、不稳定 | $0.01/次 |

**结论**: 半自动化是最经济实用的方案，测试时只需几秒钟输入验证码。

## 工作原理

### 执行流程

```
1. 初始化
   └── Claude 启动 Playwright MCP 浏览器

2. 获取 OAuth URL
   └── 从 Kibana 获取授权链接

3. 导航到登录页
   └── 打开阿里云登录页面

4. 填写用户名
   └── 自动输入: dongdongplanet@1437310945246567.onaliyun.com

5. 填写密码
   └── 自动输入: Summer11

6. 点击"获取验证码"
   └── 自动触发 SMS 发送到你的手机

7. Claude 提示用户输入
   └── "请输入您手机上收到的 6 位验证码："
   └── 用户查看手机并回复: 123456

8. 自动填写验证码
   └── Playwright 将验证码填入输入框
   └── 自动点击提交

9. 等待重定向
   └── 自动等待跳转回 Kibana

10. 验证登录成功
    └── 截图确认登录状态
```

### 时序图

```
用户                    Claude Code                Playwright MCP           Aliyun OAuth
 │                          │                            │                       │
 │  "验证 OAuth 登录"       │                            │                       │
 │─────────────────────────>│                            │                       │
 │                          │  启动浏览器                 │                       │
 │                          │───────────────────────────>│                       │
 │                          │                            │  获取 OAuth URL      │
 │                          │                            │──────────────────────>│
 │                          │                            │  返回授权链接         │
 │                          │                            │<──────────────────────│
 │                          │                            │  导航到登录页        │
 │                          │                            │──────────────────────>│
 │                          │                            │                       │
 │                          │                            │  自动填写用户名+密码  │
 │                          │                            │──────────────────────>│
 │                          │                            │                       │
 │                          │                            │  点击"获取验证码"    │
 │                          │                            │──────────────────────>│
 │                          │                            │                       │
 │<═══════════════════════════════════════════════════════════════════════════════│
 │                          │                            │                       │
 │                          │  "请输入 6 位验证码："     │                       │
 │<─────────────────────────│                            │                       │
 │                          │                            │                       │
 │  "123456"                │                            │                       │
 │─────────────────────────>│                            │                       │
 │                          │  填写验证码并提交          │                       │
 │                          │───────────────────────────>│──────────────────────>│
 │                          │                            │                       │
 │                          │                            │  等待跳转到 Kibana   │
 │                          │                            │<──────────────────────│
 │                          │                            │                       │
 │                          │  "✓ 登录成功！"            │                       │
 │<─────────────────────────│                            │                       │
```

## 文件结构

```
/home/denny/projects/oauth-for-playwright/
├── plan.md                          # 本方案文档
├── oauth_validation_playwright.js   # Playwright MCP 自动化脚本
├── package.json                     # 依赖配置
├── README.md                        # 使用说明
└── .env.example                     # 环境变量模板
```

## 配置说明

### 环境变量

```bash
# Kibana 配置
KIBANA_URL=http://47.236.247.55:5601
USERNAME=dongdongplanet@1437310945246567.onaliyun.com
PASSWORD=Summer11

# 手机号（用于 SMS 验证）
MOBILE=18972952966

# 浏览器配置
HEADLESS=true  # true=无头模式, false=可见窗口（调试用）
```

### 必需的配置

- **Kibana URL**: 你的 Kibana 地址
- **用户名/密码**: 阿里云 RAM 账户凭证
- **手机号**: 接收验证码的手机号码

## 使用 Claude Code 和 Playwright MCP

### 方法 1: 使用 Playwright MCP 工具（推荐）

Claude Code 内置了 Playwright MCP 工具，可以直接控制浏览器。

**步骤 1: 在 Claude Code 中启动浏览器**

```bash
# 在 Claude Code 中执行
 playwright_browser_navigate  {"url": "http://47.236.247.55:5601"}
```

**步骤 2: 导航到 OAuth 授权页面**

```bash
# 获取 OAuth URL
 playwright_browser_navigate  {"url": "http://47.236.247.55:5601/api/security/aliyun/oauth/authorize?redirect_to=/"}
```

**步骤 3: 页面快照**

```bash
 playwright_browser_snapshot
```

这会返回当前页面的结构，你可以看到表单元素。

**步骤 4: 填写表单**

```bash
# 填写用户名
 playwright_browser_type  {"element": "username input", "ref": "input[name=username]", "text": "dongdongplanet@1437310945246567.onaliyun.com"}

# 点击下一步
 playwright_browser_click  {"element": "Next button", "ref": "button[type=submit]"}
```

**步骤 5: 当需要 SMS 验证码时**

Claude 会暂停并询问你：
```
SMS 验证码已发送到 18972952966，请输入 6 位验证码：
```

你查看手机后回复：
```
123456
```

Claude 自动继续：
```bash
# 填写验证码
 playwright_browser_type  {"element": "SMS code input", "ref": "input[name=code]", "text": "123456"}

# 提交
 playwright_browser_click  {"element": "Submit button", "ref": "button[type=submit]"}
```

### 方法 2: 运行自动化脚本

创建一个独立的 Node.js 脚本，通过标准输入/输出与 Claude 交互。

**oauth_validation_playwright.js:**

```javascript
#!/usr/bin/env node
/**
 * OAuth 半自动验证脚本
 * 浏览器操作自动化，SMS 验证码需要人工输入
 * 
 * 与 Claude Code 集成：通过 process.stdin 接收验证码
 */

const { chromium } = require('playwright');
const readline = require('readline');

const CONFIG = {
  KIBANA_URL: process.env.KIBANA_URL || 'http://47.236.247.55:5601',
  USERNAME: process.env.USERNAME || 'dongdongplanet@1437310945246567.onaliyun.com',
  PASSWORD: process.env.PASSWORD || 'Summer11',
  MOBILE: process.env.MOBILE || '18972952966',
  HEADLESS: process.env.HEADLESS !== 'false',
};

// 创建 readline 接口用于接收用户输入
function createPrompt() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
}

// 提示用户输入验证码
async function askForSMSCode() {
  console.log('\n');
  console.log('='.repeat(60));
  console.log('📱 SMS 验证码验证');
  console.log('='.repeat(60));
  console.log(`验证码已发送到: ${CONFIG.MOBILE}`);
  console.log('请查看您的手机短信...');
  console.log('');
  
  const rl = createPrompt();
  
  return new Promise((resolve) => {
    rl.question('请输入 6 位验证码: ', (code) => {
      rl.close();
      resolve(code.trim());
    });
  });
}

// 主流程
async function runValidation() {
  console.log('\n=== OAuth 半自动验证 ===\n');
  
  const browser = await chromium.launch({
    headless: CONFIG.HEADLESS,
  });
  
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
  });
  
  const page = await context.newPage();
  
  try {
    // 步骤 1: 获取 OAuth URL
    console.log('[步骤 1] 正在获取 OAuth 授权 URL...');
    const response = await page.goto(`${CONFIG.KIBANA_URL}/api/security/aliyun/oauth/authorize?redirect_to=/`);
    const data = await response.json();
    console.log('✓ 已获取授权 URL\n');
    
    // 步骤 2: 导航到阿里云登录页
    console.log('[步骤 2] 正在导航到阿里云登录页面...');
    await page.goto(data.authorizationUrl);
    await page.waitForLoadState('networkidle');
    console.log('✓ 已到达登录页面\n');
    
    // 步骤 3: 填写用户名
    console.log('[步骤 3] 正在填写用户名...');
    await page.fill('input[name="username"]', CONFIG.USERNAME);
    await page.press('input[name="username"]', 'Enter');
    console.log('✓ 用户名已填写\n');
    
    // 步骤 4: 填写密码
    console.log('[步骤 4] 正在填写密码...');
    await page.waitForSelector('input[type="password"]', { timeout: 10000 });
    await page.fill('input[type="password"]', CONFIG.PASSWORD);
    await page.press('input[type="password"]', 'Enter');
    console.log('✓ 密码已填写\n');
    
    // 等待 SMS 验证界面
    console.log('[步骤 5] 等待 SMS 验证界面...');
    await page.waitForTimeout(3000);
    
    // 步骤 6: 点击"获取验证码"
    console.log('[步骤 6] 正在点击"获取验证码"...');
    const getCodeButton = await page.$('button:has-text("获取"), button:has-text("Get"), button:has-text("Send")');
    if (getCodeButton) {
      await getCodeButton.click();
      console.log('✓ 已触发验证码发送\n');
    }
    
    // 步骤 7: 等待并接收用户输入
    const smsCode = await askForSMSCode();
    
    if (!smsCode || smsCode.length !== 6) {
      throw new Error('验证码格式不正确');
    }
    
    // 步骤 8: 填写验证码
    console.log('\n[步骤 8] 正在填写验证码...');
    await page.fill('input[name="code"], input[placeholder*="验证码"]', smsCode);
    console.log('✓ 验证码已填写\n');
    
    // 步骤 9: 提交
    console.log('[步骤 9] 正在提交...');
    await page.press('input[name="code"]', 'Enter');
    console.log('✓ 已提交\n');
    
    // 步骤 10: 等待跳转
    console.log('[步骤 10] 等待跳转到 Kibana...');
    await page.waitForURL(/47\.236\.247\.55:5601/, { timeout: 30000 });
    console.log('✓ 已跳转到 Kibana\n');
    
    // 步骤 11: 验证登录成功
    console.log('[步骤 11] 验证登录状态...');
    await page.waitForTimeout(3000);
    
    const bodyText = await page.locator('body').textContent();
    const hasKibanaUI = bodyText?.includes('Discover') || bodyText?.includes('Dashboard');
    
    if (hasKibanaUI) {
      console.log('✅ 登录成功！\n');
      await page.screenshot({ path: '/tmp/oauth-success.png', fullPage: true });
      console.log('截图已保存: /tmp/oauth-success.png');
      return true;
    } else {
      console.log('❌ 登录验证失败\n');
      await page.screenshot({ path: '/tmp/oauth-failure.png', fullPage: true });
      return false;
    }
    
  } catch (error) {
    console.error('\n❌ 验证失败:', error.message);
    await page.screenshot({ path: '/tmp/oauth-error.png', fullPage: true });
    return false;
    
  } finally {
    await browser.close();
  }
}

// 运行验证
runValidation()
  .then(success => {
    process.exit(success ? 0 : 1);
  })
  .catch(error => {
    console.error('错误:', error);
    process.exit(1);
  });
```

**在 Claude Code 中运行:**

```bash
cd /home/denny/projects/oauth-for-playwright
MOBILE=18972952966 node oauth_validation_playwright.js
```

当脚本提示输入验证码时，Claude 会自动询问你，你查看手机后回复即可。

## 完整 Claude Code 对话示例

**你:**
```
请帮我验证阿里云 OAuth 登录流程
```

**Claude:**
```
我来帮您验证阿里云 OAuth 登录流程。这将在浏览器中自动完成大部分操作，当需要 SMS 验证码时我会询问您。

首先，让我启动浏览器并导航到 Kibana...

[启动浏览器...]

现在导航到 OAuth 授权页面...

[导航到授权页面...]

已到达阿里云登录页面，正在自动填写用户名和密码...

[自动填写 credentials...]

正在点击"获取验证码"按钮...

═══════════════════════════════════════════════════════════════
📱 SMS 验证码验证
═══════════════════════════════════════════════════════════════
验证码已发送到: 18972952966
请查看您的手机短信...

请输入 6 位验证码:
```

**你:**
```
847291
```

**Claude:**
```
收到验证码 847291，正在自动填写并提交...

[自动填写并提交...]

等待跳转到 Kibana...

✓ 已跳转到 Kibana

验证登录状态...

✅ 登录成功！

OAuth 验证完成！您已成功通过阿里云 RAM 认证并登录到 Kibana。
```

## 调试和排错

### 1. 查看浏览器窗口（调试用）

```bash
HEADLESS=false node oauth_validation_playwright.js
```

这会显示浏览器窗口，你可以看到每一步的操作。

### 2. 查看截图

脚本会自动保存截图到 `/tmp/`:

```bash
ls -la /tmp/oauth-*.png
```

### 3. 检查页面结构

如果脚本找不到元素，可以使用 Playwright MCP 的 snapshot 功能：

```bash
 playwright_browser_snapshot
```

### 4. 常见问题

**Q: 脚本找不到用户名输入框？**
A: 阿里云可能更新了页面结构。使用 snapshot 查看当前页面结构，然后更新选择器。

**Q: SMS 验证码输入后没有反应？**
A: 检查验证码是否正确（6位数字），或者尝试手动点击提交按钮看是否有错误提示。

**Q: 登录后没有跳转到 Kibana？**
A: 可能是角色映射配置问题。检查 Kibana 日志和 Elasticsearch 日志。

## 高级用法

### 与 CI/CD 集成

虽然这是半自动化方案，但可以扩展为全自动化：

```javascript
// 使用 SMS 转发服务
async function getSMSCodeViaForwardingService() {
  // 调用你的 SMS 转发 API
  const response = await fetch('https://your-sms-service.com/api/messages');
  const messages = await response.json();
  return extractCode(messages[0].body);
}
```

### 批量验证

如果要验证多个账号：

```bash
#!/bin/bash
for user in user1 user2 user3; do
  echo "验证用户: $user"
  USERNAME=$user PASSWORD=$(get_password $user) node oauth_validation_playwright.js
done
```

## 安全注意事项

1. **不要提交 .env 文件到 Git**
   ```bash
   echo ".env" >> .gitignore
   ```

2. **定期更换密码**
   - 测试完成后更换阿里云密码
   - 不要在生产环境使用测试账号

3. **限制 Kibana 访问**
   - 使用 IP 白名单
   - 启用 HTTPS
   - 配置合适的会话超时

## 成本对比

| 方案 | 月成本 | 自动化程度 | 推荐度 |
|------|--------|------------|--------|
| **半自动化（本方案）** | **免费** | 90% | ⭐⭐⭐⭐⭐ |
| Twilio 全自动化 | $3-4/月 | 100% | ⭐⭐⭐ |
| 2Captcha | $0.01/次 | 95% | ⭐⭐ |

**结论**: 对于测试和偶尔使用，半自动化是最佳选择。

## 总结

本方案结合了 Playwright MCP 的自动化能力和 Claude Code 的交互能力，实现了：

- ✅ 浏览器操作完全自动化
- ✅ SMS 验证码通过 Claude 提示人工输入
- ✅ 零成本（不需要 Twilio 等服务）
- ✅ 简单易用，无需复杂配置
- ✅ 可靠的错误处理和调试支持

**适用场景:**
- 开发测试
- CI/CD 中的登录验证
- 定期回归测试
- 演示和文档录制

---

**文档版本**: 1.0  
**最后更新**: 2026-02-14  
**作者**: Claude Code
