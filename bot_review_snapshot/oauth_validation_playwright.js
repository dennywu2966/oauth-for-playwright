#!/usr/bin/env node
/**
 * OAuth 半自动验证脚本 - 使用 Playwright MCP
 * 
 * 浏览器操作自动化，SMS 验证码需要人工输入
 * 与 Claude Code 集成：通过 process.stdin 接收验证码
 * 
 * 使用方法:
 *   MOBILE=18972952966 node oauth_validation_playwright.js
 * 
 * 或者使用 Claude Code 直接执行：
 *   在 Claude Code 中运行：node oauth_validation_playwright.js
 *   当提示输入验证码时，Claude 会询问你，你查看手机后回复即可
 */

const { chromium } = require('playwright');
const readline = require('readline');

// 配置
const CONFIG = {
  KIBANA_URL: process.env.KIBANA_URL || 'http://47.236.247.55:5601',
  USERNAME: process.env.USERNAME || 'dongdongplanet@1437310945246567.onaliyun.com',
  PASSWORD: process.env.PASSWORD || 'Summer11',
  MOBILE: process.env.MOBILE || '18972952966',
  HEADLESS: process.env.HEADLESS !== 'false',
};

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m',
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// 创建 readline 接口用于接收用户输入
function createPrompt() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
}

// 提示用户输入验证码
async function askForSMSCode() {
  log('\n');
  log('='.repeat(60), colors.cyan);
  log('📱 SMS 验证码验证', colors.bold + colors.cyan);
  log('='.repeat(60), colors.cyan);
  log(`验证码已发送到: ${CONFIG.MOBILE}`, colors.yellow);
  log('请查看您的手机短信...', colors.dim);
  log('');
  
  const rl = createPrompt();
  
  return new Promise((resolve) => {
    rl.question(`${colors.yellow}请输入 6 位验证码: ${colors.reset}`, (code) => {
      rl.close();
      resolve(code.trim());
    });
  });
}

// 查找可见元素的辅助函数
async function findVisibleInput(page, selectors) {
  for (const selector of selectors) {
    try {
      const element = page.locator(selector).first();
      if (await element.count() > 0) {
        const isVisible = await element.isVisible().catch(() => false);
        if (isVisible) {
          return element;
        }
      }
    } catch {}
  }
  return null;
}

// 主流程
async function runValidation() {
  log('\n=== OAuth 半自动验证 ===', colors.bold);
  log(`目标: ${CONFIG.KIBANA_URL}`, colors.dim);
  log(`用户名: ${CONFIG.USERNAME}`, colors.dim);
  log(`手机号: ${CONFIG.MOBILE}`, colors.dim);
  log('');
  
  const browser = await chromium.launch({
    headless: CONFIG.HEADLESS,
    args: [
      '--disable-blink-features=AutomationControlled',
      '--disable-web-security',
      '--disable-features=IsolateOrigins,site-per-process',
    ],
  });
  
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });

  // 隐藏自动化标志
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
    window.chrome = { runtime: {} };
  });
  
  const page = await context.newPage();
  
  try {
    // 步骤 1: 获取 OAuth URL
    log('[步骤 1] 正在获取 OAuth 授权 URL...', colors.blue);
    const response = await page.goto(`${CONFIG.KIBANA_URL}/api/security/aliyun/oauth/authorize?redirect_to=/`);
    
    if (!response.ok()) {
      throw new Error(`获取 OAuth URL 失败: ${response.status()}`);
    }
    
    const data = await response.json();
    
    if (!data.authorizationUrl) {
      throw new Error('响应中没有 authorizationUrl');
    }
    
    log('✓ 已获取授权 URL', colors.green);
    log(`  State: ${data.state}`, colors.dim);
    
    // 步骤 2: 导航到阿里云登录页
    log('\n[步骤 2] 正在导航到阿里云登录页面...', colors.blue);
    await page.goto(data.authorizationUrl);
    await page.waitForLoadState('networkidle');
    await sleep(3000);
    
    log('✓ 已到达登录页面', colors.green);
    log(`  URL: ${page.url()}`, colors.dim);
    await page.screenshot({ path: '/tmp/oauth-step1-login.png' });
    
    // 步骤 3: 填写用户名
    log('\n[步骤 3] 正在填写用户名...', colors.blue);
    
    const usernameSelectors = [
      'input[name="username" i]',
      'input[type="email" i]',
      'input[id*="email" i]',
      'input[id*="phone" i]',
      'input[id*="user" i]',
      'input[placeholder*="账号" i]',
      'input[placeholder*="邮箱" i]',
      'input[placeholder*="手机" i]',
    ];
    
    const usernameInput = await findVisibleInput(page, usernameSelectors);
    
    if (!usernameInput) {
      throw new Error('找不到用户名输入框');
    }
    
    await usernameInput.fill(CONFIG.USERNAME);
    await usernameInput.press('Enter');
    
    log('✓ 用户名已填写', colors.green);
    log(`  输入: ${CONFIG.USERNAME}`, colors.dim);
    
    await sleep(3000);
    await page.screenshot({ path: '/tmp/oauth-step2-username.png' });
    
    // 步骤 4: 填写密码
    log('\n[步骤 4] 正在检查并填写密码...', colors.blue);
    
    const passwordSelectors = [
      'input[type="password"]',
      'input[name="password" i]',
      'input[id="loginPassword" i]',
    ];
    
    const passwordInput = await findVisibleInput(page, passwordSelectors);
    
    if (passwordInput) {
      log('找到密码输入框', colors.dim);
      await passwordInput.fill(CONFIG.PASSWORD);
      await passwordInput.press('Enter');
      log('✓ 密码已填写', colors.green);
      await sleep(3000);
      await page.screenshot({ path: '/tmp/oauth-step3-password.png' });
    } else {
      log('未找到密码输入框，可能直接进入 SMS 验证', colors.yellow);
    }
    
    // 步骤 5: 检测 SMS 验证界面
    log('\n[步骤 5] 正在检测 SMS 验证界面...', colors.blue);
    await sleep(3000);
    
    const smsSelectors = [
      'input[name="code" i]',
      'input[name="sms" i]',
      'input[placeholder*="验证码" i]',
      'input[placeholder*="verification" i]',
      'input[placeholder*="code" i]',
    ];
    
    // 检查页面文本
    const pageText = await page.locator('body').textContent();
    const needsSMS = pageText?.includes('Verify Phone Number') ||
                     pageText?.includes('verification code') ||
                     pageText?.includes('验证码');
    
    if (needsSMS) {
      log('检测到 SMS 验证', colors.yellow);
      
      // 步骤 6: 点击"获取验证码"
      log('\n[步骤 6] 正在点击"获取验证码"...', colors.blue);
      
      const obtainButtonSelectors = [
        'button:has-text("Obtain")',
        'button:has-text("Get")',
        'button:has-text("获取")',
        'button:has-text("Send")',
        '[class*="send-code"]',
        '[class*="get-code"]',
      ];
      
      for (const selector of obtainButtonSelectors) {
        try {
          const button = page.locator(selector).first();
          if (await button.count() > 0 && await button.isVisible() && await button.isEnabled()) {
            await button.click();
            log('✓ 已点击"获取验证码"按钮', colors.green);
            await sleep(2000);
            break;
          }
        } catch {}
      }
      
      // 步骤 7: 等待并接收用户输入
      const smsCode = await askForSMSCode();
      
      if (!smsCode || smsCode.length !== 6 || !/^\d{6}$/.test(smsCode)) {
        throw new Error('验证码格式不正确，应为 6 位数字');
      }
      
      // 步骤 8: 填写验证码
      log('\n[步骤 8] 正在填写验证码...', colors.blue);
      
      const smsInput = await findVisibleInput(page, smsSelectors);
      
      if (!smsInput) {
        throw new Error('找不到 SMS 验证码输入框');
      }
      
      await smsInput.fill(smsCode);
      log('✓ 验证码已填写', colors.green);
      
      // 步骤 9: 提交
      log('\n[步骤 9] 正在提交...', colors.blue);
      
      const submitButtonSelectors = [
        'button:has-text("Submit")',
        'button:has-text("Confirm")',
        'button:has-text("提交")',
        'button:has-text("确定")',
        'button[type="submit"]',
      ];
      
      let submitted = false;
      for (const selector of submitButtonSelectors) {
        try {
          const button = page.locator(selector).first();
          if (await button.count() > 0 && await button.isVisible()) {
            await button.click();
            submitted = true;
            break;
          }
        } catch {}
      }
      
      if (!submitted) {
        await smsInput.press('Enter');
      }
      
      log('✓ 已提交', colors.green);
      await sleep(3000);
      await page.screenshot({ path: '/tmp/oauth-step4-sms.png' });
    } else {
      log('未检测到 SMS 验证，继续下一步', colors.yellow);
    }
    
    // 步骤 10: 等待跳转到 Kibana
    log('\n[步骤 10] 等待跳转到 Kibana...', colors.blue);
    
    try {
      await page.waitForURL(/47\.236\.247\.55:5601|localhost:5601/, { timeout: 30000 });
      log('✓ 已跳转到 Kibana', colors.green);
      log(`  URL: ${page.url()}`, colors.dim);
    } catch (error) {
      log(`等待跳转超时: ${error.message}`, colors.yellow);
      log(`当前 URL: ${page.url()}`, colors.dim);
    }
    
    await page.waitForLoadState('networkidle');
    await sleep(3000);
    
    // 步骤 11: 验证登录成功
    log('\n[步骤 11] 验证登录状态...', colors.blue);
    
    const bodyText = await page.locator('body').textContent();
    const title = await page.title();
    
    const hasKibanaUI = await page.locator('.kbnChrome, [class*="kbn"], [data-test-subj]').count() > 0;
    const hasDiscover = bodyText?.includes('Discover');
    const hasDashboards = bodyText?.includes('Dashboards');
    const hasDevTools = bodyText?.includes('Dev Tools');
    
    const isLoggedIn = hasKibanaUI || hasDiscover || hasDashboards || hasDevTools || title.includes('Kibana');
    
    if (isLoggedIn) {
      log('');
      log('='.repeat(60), colors.green);
      log('✅ 登录成功！', colors.bold + colors.green);
      log('='.repeat(60), colors.green);
      log('');
      log('检测到 Kibana UI 元素:', colors.dim);
      if (hasKibanaUI) log('  - Kibana UI 组件', colors.dim);
      if (hasDiscover) log('  - Discover 页面', colors.dim);
      if (hasDashboards) log('  - Dashboards', colors.dim);
      log('');
      
      await page.screenshot({ path: '/tmp/oauth-success.png', fullPage: true });
      log('截图已保存: /tmp/oauth-success.png', colors.cyan);
      
      return true;
    } else {
      log('');
      log('❌ 登录验证失败', colors.red);
      log(`页面标题: ${title}`, colors.dim);
      log(`当前 URL: ${page.url()}`, colors.dim);
      
      await page.screenshot({ path: '/tmp/oauth-failure.png', fullPage: true });
      log('截图已保存: /tmp/oauth-failure.png', colors.yellow);
      
      return false;
    }
    
  } catch (error) {
    log('\n❌ 验证失败', colors.red);
    log(`错误: ${error.message}`, colors.red);
    
    try {
      await page.screenshot({ path: '/tmp/oauth-error.png', fullPage: true });
      log('错误截图已保存: /tmp/oauth-error.png', colors.yellow);
    } catch {}
    
    return false;
    
  } finally {
    await browser.close();
    log('\n浏览器已关闭', colors.dim);
  }
}

// 运行验证
runValidation()
  .then(success => {
    process.exit(success ? 0 : 1);
  })
  .catch(error => {
    log('\n致命错误:', colors.red);
    log(error.message, colors.red);
    process.exit(1);
  });
