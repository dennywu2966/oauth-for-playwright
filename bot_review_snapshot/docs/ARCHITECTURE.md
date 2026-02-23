# 通用 OAuth SSO Skill - 架构设计

**日期**: 2026-02-14  
**版本**: 1.0  
**作者**: Claude Code

---

## 1. 设计理念

### 1.1 核心原则

采用**配置驱动架构**，实现：
- **一次编写，多处复用** - 通用工作流代码，支持任意 OAuth 提供商
- **渐进式扩展** - 添加新提供商只需 JSON 配置文件
- **Skill 原生设计** - 符合 Claude Skill 渐进式披露原则
- **零代码扩展** - 用户可通过配置自定义提供商

### 1.2 架构目标

| 目标 | 实现方式 |
|------|----------|
| 支持多提供商 | JSON 配置文件 + 选择器抽象 |
| 支持多 MFA 类型 | 策略模式处理器 |
| 人机协作 | 暂停提示输入模式 |
| 预留自动化 | Hook 系统 + 适配器接口 |
| 易于扩展 | 模板配置 + 文档引导 |

---

## 2. 架构概览

```
┌─────────────────────────────────────────────────────────────────┐
│                        用户交互层                                │
├─────────────────────────────────────────────────────────────────┤
│  用户输入 → "验证阿里云 OAuth" 或 "验证 Google SSO"              │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                      Skill 触发层                                │
├─────────────────────────────────────────────────────────────────┤
│  1. 加载 SKILL.md (通用工作流)                                   │
│  2. 识别/询问提供商                                             │
│  3. 按需加载提供商配置 (references/providers/*.json)            │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                      核心工作流层                                │
├─────────────────────────────────────────────────────────────────┤
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  OAuthFlowRunner (通用逻辑，不依赖具体提供商)             │  │
│  │                                                            │  │
│  │  1. getAuthorizationUrl()      → 获取授权 URL             │  │
│  │  2. navigateToLoginPage()      → 导航到登录页             │  │
│  │  3. fillCredentials()          → 填写用户名密码           │  │
│  │  4. handleMFA()                → 处理 MFA (策略模式)      │  │
│  │  5. authorizeApplication()     → 授权应用访问             │  │
│  │  6. verifyLoginSuccess()       → 验证登录成功             │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                       配置驱动层                                 │
├─────────────────────────────────────────────────────────────────┤
│  提供商配置 (JSON):                                            │
│  ├── providers/aliyun.json  → 阿里云 RAM SSO                   │
│  ├── providers/google.json  → Google Workspace                 │
│  ├── providers/microsoft.json → Microsoft Azure AD             │
│  └── providers/custom.json  → 用户自定义                       │
│                                                                │
│  配置包含:                                                     │
│  - 触发关键词                                                  │
│  - DOM 选择器 (用户名、密码、按钮等)                           │
│  - MFA 配置 (SMS/Email/TOTP)                                   │
│  - 页面检测文本                                                │
│  - Hook 扩展点                                                 │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                        MFA 处理层                                │
├─────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │ SMS Handler │  │Email Handler│  │TOTP Handler │             │
│  │             │  │             │  │             │             │
│  │ 暂停提示    │  │ 暂停提示    │  │ 自动计算    │             │
│  │ 用户输入    │  │ 用户输入    │  │ 无需人工    │             │
│  └─────────────┘  └─────────────┘  └─────────────┘             │
│                                                                │
│  策略模式: 根据配置动态选择处理器                               │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                       Hook 扩展层                                │
├─────────────────────────────────────────────────────────────────┤
│  预留接口 (未来支持全自动化):                                   │
│  ├── preFillHook      → 填写前处理                             │
│  ├── postMFAHook      → MFA 后处理                             │
│  └── automationAdapter → Twilio/2Captcha 等适配器              │
└─────────────────────────────────────────────────────────────────┘
```

---

## 3. 核心组件

### 3.1 SKILL.md (核心工作流)

**常驻上下文**: ~2000 tokens (触发时加载)

**职责**:
- 定义通用 OAuth 验证流程
- 提供商识别逻辑
- 配置加载指引
- 错误处理策略

**关键特性**:
- 不包含任何提供商特定逻辑
- 通过配置驱动执行
- 清晰的步骤说明

### 3.2 提供商配置 (references/providers/*.json)

**加载时机**: 按需加载 (识别提供商后)

**配置结构**:
```json
{
  "id": "aliyun",
  "name": "阿里云 RAM SSO",
  "triggers": ["aliyun", "阿里云", "ram"],
  
  "selectors": {
    "username": {
      "selector": "input[name='username']",
      "fallback": ["input[type='email']"]
    },
    "password": {
      "selector": "input[type='password']",
      "fallback": ["input[id='loginPassword']"]
    },
    // ... 其他选择器
  },
  
  "mfa": {
    "defaultType": "sms",
    "types": ["sms", "totp"],
    "sms": {
      "promptTemplate": "验证码已发送到 {phone}，请输入 6 位验证码：",
      "codeRegex": "\\d{6}"
    }
  },
  
  "detection": {
    "loginPageText": "RAM User Logon",
    "mfaPageText": "An unusual logon is detected",
    "successText": "Welcome to Elastic"
  }
}
```

### 3.3 核心执行脚本 (scripts/oauth-runner.js)

**执行方式**: 可执行脚本，不常驻上下文

**职责**:
- 动态选择器匹配 (尝试多个 fallback)
- MFA 策略调度
- 页面状态检测
- 错误处理

**关键函数**:
```javascript
async function executeOAuthFlow(config) {
  // 1. 获取授权 URL
  const authUrl = await getAuthorizationUrl(config);
  
  // 2. 导航到登录页
  await navigateToLoginPage(authUrl);
  
  // 3. 填写凭证 (使用配置的选择器)
  await fillCredentials(config.selectors);
  
  // 4. 处理 MFA (根据配置选择处理器)
  await handleMFA(config.mfa);
  
  // 5. 授权应用
  await authorizeApplication(config);
  
  // 6. 验证成功
  return await verifyLoginSuccess(config);
}
```

### 3.4 MFA 处理器 (scripts/mfa-handlers.js)

**策略模式实现**:

```javascript
class MFAHandlerFactory {
  static getHandler(type) {
    switch(type) {
      case 'sms': return new SMSHandler();
      case 'email': return new EmailHandler();
      case 'totp': return new TOTPHandler();
      default: throw new Error(`Unknown MFA type: ${type}`);
    }
  }
}

class SMSHandler {
  async execute(config) {
    // 1. 点击获取验证码按钮
    await clickGetCodeButton(config.selectors.getCodeButton);
    
    // 2. 暂停并提示用户
    const code = await promptUserForCode(config.promptTemplate);
    
    // 3. 填写验证码
    await fillVerificationCode(config.selectors.mfaInput, code);
    
    // 4. 提交
    await submitCode(config.selectors.submitButton);
  }
}
```

---

## 4. 渐进式披露设计

符合 Claude Skill 最佳实践:

```
Level 1: Metadata (始终加载)
├─ 100 tokens
├─ Skill 名称、描述、触发条件
└─ 用于决定是否触发 Skill

Level 2: 核心工作流 (触发时加载)
├─ 2000 tokens
├─ 通用 OAuth 流程说明
├─ 配置加载指引
└─ 不依赖具体提供商

Level 3: 提供商配置 (按需加载)
├─ 无上限 (不常驻上下文)
├─ 具体选择器、文本、MFA 配置
└─ Claude 选择提供商后读取

Level 4: 执行脚本 (执行时加载)
├─ 可执行但不常驻
├─ 处理动态逻辑
└─ 执行后释放
```

---

## 5. 扩展性设计

### 5.1 添加新提供商

**步骤**:
1. 复制 `references/providers/template.json`
2. 编辑选择器和文本配置
3. 保存为 `providers/new-provider.json`
4. 立即支持: `"验证 {new-provider} OAuth"`

**无需修改代码!**

### 5.2 自定义提供商

**方式 1**: 使用内置模板
```bash
# 用户提供配置文件路径
"验证 OAuth，配置文件 /path/to/my-company.json"
```

**方式 2**: 环境变量指定
```bash
export OAUTH_PROVIDER_CONFIG=/path/to/custom.json
```

### 5.3 预留全自动化 (Hooks)

**配置示例**:
```json
{
  "hooks": {
    "automation": {
      "enabled": true,
      "smsProvider": "twilio",
      "smsConfig": {
        "accountSid": "${TWILIO_SID}",
        "authToken": "${TWILIO_TOKEN}",
        "phoneNumber": "${TWILIO_PHONE}"
      },
      "captchaSolver": "2captcha",
      "captchaConfig": {
        "apiKey": "${2CAPTCHA_KEY}"
      }
    }
  }
}
```

**未来实现**:
- SMS 自动接收 (Twilio/Vonage)
- Email 自动读取 (Gmail API)
- 验证码自动解决 (2Captcha)

---

## 6. 错误处理策略

### 6.1 快速失败 (Fail Fast)

延续阿里云 Skill 的策略:

| 错误类型 | 处理方式 | 是否重试 |
|----------|----------|----------|
| 验证码错误 | 立即停止，提示重新运行 | ❌ 否 |
| 元素未找到 | 停止，提示检查配置 | ❌ 否 |
| 网络超时 | 停止，提示检查网络 | ❌ 否 |
| 滑块/验证码 | 停止，建议手动模式 | ❌ 否 |
| 页面结构变化 | 停止，提示更新配置 | ❌ 否 |

### 6.2 错误提示格式

```
❌ 验证失败

失败原因: {具体原因}
当前页面: {URL}
检测到的文本: {页面关键文本}

建议操作:
1. {建议 1}
2. {建议 2}

调试信息:
- 截图已保存: {screenshot-path}
- 提供商配置: {provider-config-file}
```

---

## 7. 文件结构

```
generic-oauth-validation/
├── SKILL.md                              # 核心工作流 (~2000 tokens)
├── references/
│   ├── providers/
│   │   ├── aliyun.json                   # 阿里云配置
│   │   ├── google.json                   # Google 配置
│   │   └── template.json                 # 自定义模板
│   └── architecture.md                   # 架构说明 (本文档)
└── scripts/
    ├── oauth-runner.js                   # 核心执行器
    ├── config-loader.js                  # 配置加载器
    └── mfa-handlers.js                   # MFA 处理器
```

---

## 8. 实现优先级

### Phase 1: 基础功能 (MVP)
- [x] 架构设计
- [ ] SKILL.md 核心文件
- [ ] 阿里云配置
- [ ] Google 配置
- [ ] SMS/Email 处理器
- [ ] 基础错误处理

### Phase 2: 增强功能
- [ ] TOTP 处理器
- [ ] 自动提供商检测
- [ ] 配置验证工具
- [ ] 更完善的选择器 fallback

### Phase 3: 全自动化 (未来)
- [ ] Twilio SMS 适配器
- [ ] Gmail API 适配器
- [ ] 2Captcha 适配器
- [ ] Hook 系统实现

---

## 9. 使用示例

### 基础使用

```bash
# 自动检测
用户: "验证 OAuth"
Claude: "请选择提供商：1) 阿里云 2) Google"

# 指定提供商
用户: "验证阿里云 OAuth"
Claude: [加载 aliyun.json，执行流程]

# 指定 MFA 类型
用户: "验证 Google OAuth 使用 TOTP"
Claude: [使用 TOTP 处理器]
```

### 高级使用

```bash
# 自定义配置
用户: "验证 OAuth，配置文件 configs/mycompany.json"
Claude: [加载自定义配置]

# 环境变量指定
export OAUTH_PROVIDER=aliyun
export OAUTH_PHONE=your-mobile-number
用户: "验证 OAuth"
Claude: [使用环境变量]
```

---

## 10. 决策记录

### 为什么不使用子 Skill？

| 方案 | 缺点 | 结论 |
|------|------|------|
| 子 Skill | 管理复杂、过度设计、上下文切换开销 | ❌ 否决 |
| 纯配置 | 逻辑无法定制，遇到异常无法处理 | ❌ 否决 |
| 纯脚本 | 违背 Skill 哲学，每次都要读文件 | ❌ 否决 |
| 配置驱动 (当前) | 平衡灵活性和简洁性 | ✅ 采用 |

### 为什么选择暂停提示模式？

- **零成本**: 无需 Twilio 等付费服务
- **安全可靠**: 避免自动化服务故障
- **人机协作**: 复杂场景人工介入
- **可扩展**: 预留全自动化 Hook

---

## 11. 参考

- [Claude Skill 设计最佳实践](../anthropics-skills/skills/skill-creator/SKILL.md)
- [阿里云 OAuth Skill](../aliyun-oauth-validation/SKILL.md)
- [OAuth 2.0 规范](https://tools.ietf.org/html/rfc6749)
- [OIDC 规范](https://openid.net/specs/openid-connect-core-1_0.html)

---

**下一步**: 开始实现 Phase 1 (MVP)
