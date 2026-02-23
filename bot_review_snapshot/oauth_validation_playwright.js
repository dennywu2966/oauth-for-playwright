#!/usr/bin/env node
/**
 * OAuth 半自动验证脚本 - 使用 Playwright MCP
 *
 * 浏览器操作自动化，SMS 验证码需要人工输入
 * 与 Claude Code 集成：通过 process.stdin 接收验证码
 *
 * 使用方法:
 *   KIBANA_URL=http://your-kibana-url:5601 \
 *   USERNAME=your-aliyun-username \
 *   PASSWORD=your-password \
 *   MOBILE=your-mobile-number \
 *   node oauth_validation_playwright.js
 */

const os = require('os');
const path = require('path');
const readline = require('readline');
const { chromium } = require('playwright');

// 配置
const CONFIG = {
  KIBANA_URL: process.env.KIBANA_URL,
  USERNAME: process.env.USERNAME,
  PASSWORD: process.env.PASSWORD,
  MOBILE: process.env.MOBILE,
  HEADLESS: process.env.HEADLESS !== 'false',
  DEBUG: process.env.DEBUG === 'true',
  SCREENSHOT_DIR: process.env.SCREENSHOT_DIR || os.tmpdir(),
  ALLOWED_AUTH_HOSTS: (process.env.ALLOWED_AUTH_HOSTS || 'signin.aliyun.com,account.aliyun.com')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean),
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
  dim: '\x1b[2m',
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function debug(message) {
  if (CONFIG.DEBUG) {
    log(`[debug] ${message}`, colors.dim);
  }
}

function screenshotPath(filename) {
  return path.join(CONFIG.SCREENSHOT_DIR, filename);
}

function hostMatchesAllowList(hostname, allowList) {
  const normalizedHost = hostname.toLowerCase();
  return allowList.some(
    (allowedHost) => normalizedHost === allowedHost || normalizedHost.endsWith(`.${allowedHost}`),
  );
}

function validateRequiredConfig() {
  const required = ['KIBANA_URL', 'USERNAME', 'PASSWORD', 'MOBILE'];
  const missing = required.filter((key) => !CONFIG[key]);

  if (missing.length > 0) {
    throw new Error(`缺少必需环境变量: ${missing.join(', ')}`);
  }

  const placeholders = new Set([
    'http://your-kibana-url:5601',
    'your-aliyun-username',
    'your-password',
    'your-mobile-number',
  ]);

  const unresolved = required.filter((key) => placeholders.has(CONFIG[key]));
  if (unresolved.length > 0) {
    throw new Error(`检测到占位符值，请先替换为真实配置: ${unresolved.join(', ')}`);
  }
}

function parseKibanaBaseUrl(rawUrl) {
  let kibanaUrl;

  try {
    kibanaUrl = new URL(rawUrl);
  } catch {
    throw new Error(`KIBANA_URL 不是合法 URL: ${rawUrl}`);
  }

  if (!['http:', 'https:'].includes(kibanaUrl.protocol)) {
    throw new Error(`KIBANA_URL 协议必须是 http 或 https: ${kibanaUrl.protocol}`);
  }

  if (kibanaUrl.username || kibanaUrl.password) {
    throw new Error('KIBANA_URL 不能包含用户名或密码');
  }

  kibanaUrl.hash = '';
  kibanaUrl.search = '';
  kibanaUrl.pathname = '';

  return kibanaUrl;
}

function parseAuthorizationUrl(rawAuthorizationUrl) {
  let authorizationUrl;

  try {
    authorizationUrl = new URL(rawAuthorizationUrl);
  } catch {
    throw new Error(`authorizationUrl 不是合法 URL: ${rawAuthorizationUrl}`);
  }

  if (authorizationUrl.protocol !== 'https:') {
    throw new Error(`authorizationUrl 必须使用 https: ${authorizationUrl.protocol}`);
  }

  if (!hostMatchesAllowList(authorizationUrl.hostname, CONFIG.ALLOWED_AUTH_HOSTS)) {
    throw new Error(
      `authorizationUrl 主机不在允许列表: ${authorizationUrl.hostname} (允许: ${CONFIG.ALLOWED_AUTH_HOSTS.join(', ')})`,
    );
  }

  return authorizationUrl;
}

// 创建 readline 接口用于接收用户输入
function createPrompt() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
}

// 提示用户输入验证码
async function askForSMSCode() {
  log('\n');
  log('='.repeat(60), colors.cyan);
  log('SMS 验证码验证', colors.bold + colors.cyan);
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

async function waitForAnyVisible(page, selectors, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    for (const selector of selectors) {
      try {
        const element = page.locator(selector).first();
        if ((await element.count()) > 0 && (await element.isVisible())) {
          return true;
        }
      } catch (error) {
        debug(`等待元素失败 (${selector}): ${error.message}`);
      }
    }

    await page.waitForTimeout(200);
  }

  return false;
}

// 查找可见元素的辅助函数
async function findVisibleInput(page, selectors, context = 'unknown') {
  for (const selector of selectors) {
    try {
      const element = page.locator(selector).first();
      if (await element.count() > 0) {
        const isVisible = await element.isVisible();
        if (isVisible) {
          return element;
        }
      }
    } catch (error) {
      debug(`[${context}] selector 不可用 ${selector}: ${error.message}`);
    }
  }

  return null;
}

// 主流程
async function runValidation() {
  validateRequiredConfig();
  const kibanaBaseUrl = parseKibanaBaseUrl(CONFIG.KIBANA_URL);

  log('\n=== OAuth 半自动验证 ===', colors.bold);
  log(`目标: ${kibanaBaseUrl.origin}`, colors.dim);
  log(`用户名: ${CONFIG.USERNAME}`, colors.dim);
  log(`手机号: ${CONFIG.MOBILE}`, colors.dim);
  log(`截图目录: ${CONFIG.SCREENSHOT_DIR}`, colors.dim);
  log('');

  const browser = await chromium.launch({
    headless: CONFIG.HEADLESS,
    args: ['--disable-blink-features=AutomationControlled'],
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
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

    const authorizeEndpoint = new URL('/api/security/aliyun/oauth/authorize?redirect_to=/', kibanaBaseUrl);
    const response = await page.goto(authorizeEndpoint.toString(), { waitUntil: 'domcontentloaded' });

    if (!response || !response.ok()) {
      throw new Error(`获取 OAuth URL 失败: ${response ? response.status() : 'no response'}`);
    }

    const data = await response.json();
    if (!data.authorizationUrl) {
      throw new Error('响应中没有 authorizationUrl');
    }

    const authorizationUrl = parseAuthorizationUrl(data.authorizationUrl);

    log('✓ 已获取授权 URL', colors.green);
    log(`  State: ${data.state || 'N/A'}`, colors.dim);

    // 步骤 2: 导航到阿里云登录页
    log('\n[步骤 2] 正在导航到阿里云登录页面...', colors.blue);
    await page.goto(authorizationUrl.toString(), { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {
      debug('登录页 networkidle 等待超时，继续执行');
    });

    log('✓ 已到达登录页面', colors.green);
    log(`  URL: ${page.url()}`, colors.dim);
    const step1Shot = screenshotPath('oauth-step1-login.png');
    await page.screenshot({ path: step1Shot });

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

    const usernameInput = await findVisibleInput(page, usernameSelectors, 'username');
    if (!usernameInput) {
      throw new Error('找不到用户名输入框');
    }

    await usernameInput.fill(CONFIG.USERNAME);
    await usernameInput.press('Enter');

    log('✓ 用户名已填写', colors.green);
    log(`  输入: ${CONFIG.USERNAME}`, colors.dim);

    const step2Shot = screenshotPath('oauth-step2-username.png');
    await page.screenshot({ path: step2Shot });

    // 步骤 4: 填写密码
    log('\n[步骤 4] 正在检查并填写密码...', colors.blue);

    const passwordSelectors = [
      'input[type="password"]',
      'input[name="password" i]',
      'input[id="loginPassword" i]',
    ];

    const smsSelectors = [
      'input[name="code" i]',
      'input[name="sms" i]',
      'input[placeholder*="验证码" i]',
      'input[placeholder*="verification" i]',
      'input[placeholder*="code" i]',
    ];

    await waitForAnyVisible(page, [...passwordSelectors, ...smsSelectors], 15000);
    const passwordInput = await findVisibleInput(page, passwordSelectors, 'password');

    if (passwordInput) {
      log('找到密码输入框', colors.dim);
      await passwordInput.fill(CONFIG.PASSWORD);
      await passwordInput.press('Enter');
      log('✓ 密码已填写', colors.green);

      const step3Shot = screenshotPath('oauth-step3-password.png');
      await page.screenshot({ path: step3Shot });
      await waitForAnyVisible(page, smsSelectors, 15000);
    } else {
      log('未找到密码输入框，可能直接进入 SMS 验证', colors.yellow);
    }

    // 步骤 5: 检测 SMS 验证界面
    log('\n[步骤 5] 正在检测 SMS 验证界面...', colors.blue);

    const pageText = await page.locator('body').textContent();
    const needsSMS =
      pageText?.includes('Verify Phone Number') ||
      pageText?.includes('verification code') ||
      pageText?.includes('验证码') ||
      (await waitForAnyVisible(page, smsSelectors, 5000));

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

      let codeRequested = false;
      for (const selector of obtainButtonSelectors) {
        try {
          const button = page.locator(selector).first();
          if ((await button.count()) > 0 && (await button.isVisible()) && (await button.isEnabled())) {
            await button.click();
            codeRequested = true;
            log('✓ 已点击"获取验证码"按钮', colors.green);
            break;
          }
        } catch (error) {
          debug(`点击获取验证码按钮失败 (${selector}): ${error.message}`);
        }
      }

      if (!codeRequested) {
        debug('未找到可点击的获取验证码按钮，继续尝试填写验证码');
      }

      await waitForAnyVisible(page, smsSelectors, 10000);

      // 步骤 7: 等待并接收用户输入
      const smsCode = await askForSMSCode();
      if (!/^\d{6}$/.test(smsCode)) {
        throw new Error('验证码格式不正确，应为 6 位数字');
      }

      // 步骤 8: 填写验证码
      log('\n[步骤 8] 正在填写验证码...', colors.blue);
      const smsInput = await findVisibleInput(page, smsSelectors, 'sms');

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
          if ((await button.count()) > 0 && (await button.isVisible())) {
            await button.click();
            submitted = true;
            break;
          }
        } catch (error) {
          debug(`提交按钮选择失败 (${selector}): ${error.message}`);
        }
      }

      if (!submitted) {
        await smsInput.press('Enter');
      }

      log('✓ 已提交', colors.green);

      const step4Shot = screenshotPath('oauth-step4-sms.png');
      await page.screenshot({ path: step4Shot });
    } else {
      log('未检测到 SMS 验证，继续下一步', colors.yellow);
    }

    // 步骤 10: 等待跳转到 Kibana
    log('\n[步骤 10] 等待跳转到 Kibana...', colors.blue);

    try {
      await page.waitForURL(
        (candidate) => {
          try {
            const candidateUrl =
              typeof candidate === 'string' ? new URL(candidate) : new URL(candidate.toString());
            return candidateUrl.hostname === kibanaBaseUrl.hostname;
          } catch {
            return false;
          }
        },
        { timeout: 30000 },
      );
      log('✓ 已跳转到 Kibana', colors.green);
      log(`  URL: ${page.url()}`, colors.dim);
    } catch (error) {
      log(`等待跳转超时: ${error.message}`, colors.yellow);
      log(`当前 URL: ${page.url()}`, colors.dim);
    }

    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {
      debug('最终 networkidle 等待超时，继续验证页面状态');
    });

    // 步骤 11: 验证登录成功
    log('\n[步骤 11] 验证登录状态...', colors.blue);

    const bodyText = await page.locator('body').textContent();
    const title = await page.title();

    const hasKibanaUI =
      (await page.locator('.kbnChrome, [class*="kbn"], [data-test-subj]').count()) > 0;
    const hasDiscover = bodyText?.includes('Discover');
    const hasDashboards = bodyText?.includes('Dashboards');
    const hasDevTools = bodyText?.includes('Dev Tools');

    const isLoggedIn =
      hasKibanaUI || hasDiscover || hasDashboards || hasDevTools || title.includes('Kibana');

    if (isLoggedIn) {
      log('');
      log('='.repeat(60), colors.green);
      log('登录成功', colors.bold + colors.green);
      log('='.repeat(60), colors.green);
      log('');
      log('检测到 Kibana UI 元素:', colors.dim);
      if (hasKibanaUI) log('  - Kibana UI 组件', colors.dim);
      if (hasDiscover) log('  - Discover 页面', colors.dim);
      if (hasDashboards) log('  - Dashboards', colors.dim);

      const successShot = screenshotPath('oauth-success.png');
      await page.screenshot({ path: successShot, fullPage: true });
      log(`截图已保存: ${successShot}`, colors.cyan);

      return true;
    }

    log('');
    log('登录验证失败', colors.red);
    log(`页面标题: ${title}`, colors.dim);
    log(`当前 URL: ${page.url()}`, colors.dim);

    const failureShot = screenshotPath('oauth-failure.png');
    await page.screenshot({ path: failureShot, fullPage: true });
    log(`截图已保存: ${failureShot}`, colors.yellow);

    return false;
  } catch (error) {
    log('\n验证失败', colors.red);
    log(`错误: ${error.message}`, colors.red);

    try {
      const errorShot = screenshotPath('oauth-error.png');
      await page.screenshot({ path: errorShot, fullPage: true });
      log(`错误截图已保存: ${errorShot}`, colors.yellow);
    } catch (screenshotError) {
      debug(`保存错误截图失败: ${screenshotError.message}`);
    }

    return false;
  } finally {
    await browser.close();
    log('\n浏览器已关闭', colors.dim);
  }
}

// 运行验证
runValidation()
  .then((success) => {
    process.exit(success ? 0 : 1);
  })
  .catch((error) => {
    log('\n致命错误:', colors.red);
    log(error.message, colors.red);
    process.exit(1);
  });
