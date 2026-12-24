import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { chromium, type Browser, type Page } from "playwright-core";

const runCmd = promisify(execFile);

export const FLOW_URL = "https://flow.google.com/";
// Flow's buttons are found by their English names ("Start generation", "Download"...), so Flow has to show in English
// whatever language the Google account uses. `hl=en` on the address does that: `hl=es` turned every label Spanish on
// an English account (2026-10-13), the choice holds through Flow's in-app navigation, and the browser's own language
// changes nothing. It only lasts until the next full page load, so every load adds it and ensureEnglish re-checks.
export const inEnglish = (url: string): string => {
  const u = new URL(url);
  u.searchParams.set("hl", "en");
  return u.toString();
};
const FLOW_HOSTS = /^https:\/\/(flow\.google\.com|labs\.google\/fx)/;
export const HOME_DIR = process.env.FLOW_MCP_HOME ?? join(homedir(), ".flow-mcp");
export const PROFILE_DIR = join(HOME_DIR, "chrome-profile");
export const PROFILES_ROOT = join(HOME_DIR, "profiles");
export const ACCOUNTS_FILE = join(HOME_DIR, "accounts.json");
export const CDP_PORT = Number(process.env.FLOW_MCP_CDP_PORT ?? 9333);
const CDP_URL = `http://127.0.0.1:${CDP_PORT}`;

export interface FlowProjectRef {
  id: string;
  title: string;
  url: string;
}

export interface FlowAccount {
  id: string;
  label: string;
  dir: string;
  isDefault?: boolean;
  email?: string;
  displayName?: string;
  plan?: string;
  credits?: number;
  resetText?: string;
  lastProject?: FlowProjectRef;
  projects?: FlowProjectRef[];
  updatedAt?: string;
}

interface AccountsStore {
  active: string;
  accounts: FlowAccount[];
}

function readAccountsStore(): AccountsStore {
  const base: FlowAccount = { id: "default", label: "Account 1 (Default)", dir: PROFILE_DIR, isDefault: true };
  if (!existsSync(ACCOUNTS_FILE)) return { active: "default", accounts: [base] };
  try {
    const raw = JSON.parse(readFileSync(ACCOUNTS_FILE, "utf8")) as Partial<AccountsStore>;
    const list = Array.isArray(raw.accounts) && raw.accounts.length
      ? raw.accounts.filter((a) => a && typeof a.id === "string" && typeof a.dir === "string" && typeof a.label === "string")
      : [base];
    if (!list.some((a) => a.id === "default")) list.unshift(base);
    const active = list.some((a) => a.id === raw.active) ? (raw.active as string) : "default";
    return { active, accounts: list };
  } catch {
    return { active: "default", accounts: [base] };
  }
}

function writeAccountsStore(store: AccountsStore): void {
  mkdirSync(HOME_DIR, { recursive: true });
  writeFileSync(ACCOUNTS_FILE, JSON.stringify(store, null, 2), { mode: 0o600 });
}

export function listFlowAccounts(): AccountsStore {
  return readAccountsStore();
}

export function activeAccountId(): string {
  return readAccountsStore().active;
}

export function updateFlowAccountMeta(id: string, patch: Partial<Omit<FlowAccount, "id" | "dir" | "isDefault">>): AccountsStore {
  const store = readAccountsStore();
  const target = store.accounts.find((a) => a.id === id);
  if (!target) return store;
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined) (target as unknown as Record<string, unknown>)[k] = v;
  }
  target.updatedAt = new Date().toISOString();
  writeAccountsStore(store);
  return store;
}

export function activeProfileDir(): string {
  const store = readAccountsStore();
  return store.accounts.find((a) => a.id === store.active)?.dir ?? PROFILE_DIR;
}

export function addFlowAccount(label: string): { account: FlowAccount; store: AccountsStore } {
  const clean = label.trim().slice(0, 60);
  if (!clean) throw new Error("Account label is required.");
  const store = readAccountsStore();
  const baseSlug = clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "account";
  let id = baseSlug.slice(0, 32);
  let n = 2;
  while (store.accounts.some((a) => a.id === id)) {
    id = `${baseSlug.slice(0, 26)}-${n++}`;
  }
  const dir = join(PROFILES_ROOT, id);
  mkdirSync(dir, { recursive: true });
  const account: FlowAccount = { id, label: clean, dir };
  store.accounts.push(account);
  writeAccountsStore(store);
  return { account, store };
}

export function removeFlowAccount(id: string): AccountsStore {
  if (id === "default") throw new Error("The default account cannot be removed.");
  const store = readAccountsStore();
  if (store.active === id) throw new Error("Switch to another account before removing the active one.");
  const next = store.accounts.filter((a) => a.id !== id);
  if (next.length === store.accounts.length) throw new Error(`Unknown account "${id}".`);
  store.accounts = next;
  writeAccountsStore(store);
  return store;
}

// Pure helper: prefer an open /project/ tab over idle Flow home tabs so status never stays stuck red.
export function pickPreferredFlowPage<T extends { url: () => string }>(pages: T[], only?: string): T | undefined {
  const matching = pages.filter((p) => FLOW_HOSTS.test(p.url()) && (!only || p.url().includes(only)));
  if (!matching.length) return undefined;
  return (
    matching.find((p) => /\/project\//.test(p.url())) ??
    matching.find((p) => !/\/about|accounts\.google\.com/.test(p.url())) ??
    matching[0]
  );
}

export const CHROME_PATHS = [
  process.env.FLOW_MCP_CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  // Windows also installs Chrome here: 32-bit builds, and per-user installs made without admin rights.
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe` : undefined,
].filter((p): p is string => Boolean(p));

let browser: Browser | null = null;

async function cdpUp(): Promise<boolean> {
  try {
    const res = await fetch(`${CDP_URL}/json/version`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

// Real Chrome with a dedicated profile: Google sign-in works normally and the
// session persists, while the user's everyday profile is never touched.
export function chromeExecutable(): string {
  const chromePath = CHROME_PATHS.find((p) => existsSync(p));
  if (!chromePath) throw new Error("Google Chrome not found. Set FLOW_MCP_CHROME to the Chrome executable path.");
  return chromePath;
}

async function launchChrome(profileDir = activeProfileDir()): Promise<void> {
  const chromePath = chromeExecutable();
  mkdirSync(profileDir, { recursive: true });
  const child = spawn(
    chromePath,
    [
      `--user-data-dir=${profileDir}`,
      `--remote-debugging-port=${CDP_PORT}`,
      "--no-first-run",
      "--no-default-browser-check",
      inEnglish(FLOW_URL),
    ],
    { detached: true, stdio: "ignore" },
  );
  child.unref();
  for (let i = 0; i < 40; i++) {
    if (await cdpUp()) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Chrome started but CDP port ${CDP_PORT} never came up.`);
}

async function closeActiveChrome(dirToClose: string): Promise<void> {
  if (browser) {
    try {
      const cdp = await browser.newBrowserCDPSession().catch(() => null);
      if (cdp) await cdp.send("Browser.close").catch(() => {});
    } catch {
      // Fall through to targeted process termination below.
    }
    await browser.close().catch(() => {});
    browser = null;
  }
  for (let i = 0; i < 10; i++) {
    if (!(await cdpUp())) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  // Only close the Flow Chrome process bound to our managed CDP profile dir.
  const norm = resolve(dirToClose).toLowerCase();
  if (process.platform === "win32") {
    const ps = `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.ToLower().Contains('${norm.replace(/'/g, "''")}') -and $_.CommandLine -match '--remote-debugging-port=${CDP_PORT}\\b' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
    await runCmd("powershell.exe", ["-NoProfile", "-Command", ps], { timeout: 10_000 }).catch(() => {});
  } else {
    await runCmd("pkill", ["-f", `--user-data-dir=${dirToClose}`], { timeout: 5_000 }).catch(() => {});
  }
  for (let i = 0; i < 15; i++) {
    if (!(await cdpUp())) return;
    await new Promise((r) => setTimeout(r, 300));
  }
}

export async function switchFlowAccount(id: string): Promise<AccountsStore> {
  const store = readAccountsStore();
  const target = store.accounts.find((a) => a.id === id);
  if (!target) throw new Error(`Unknown account "${id}".`);
  const prevDir = store.accounts.find((a) => a.id === store.active)?.dir ?? PROFILE_DIR;
  if (store.active !== id || !(await cdpUp())) {
    if (await cdpUp()) await closeActiveChrome(prevDir);
    store.active = id;
    writeAccountsStore(store);
    mkdirSync(target.dir, { recursive: true });
    await launchChrome(target.dir);
    browser = await chromium.connectOverCDP(CDP_URL);
  }
  return store;
}

export async function getBrowser(): Promise<Browser> {
  if (browser?.isConnected()) return browser;
  if (!(await cdpUp())) await launchChrome();
  try {
    browser = await chromium.connectOverCDP(CDP_URL);
  } catch (e) {
    // On a Mac, Chrome keeps running after its last window is closed, and a new CDP connection then fails with
    // "Browser context management is not supported" (seen 2026-12-07 when the Flow window had no tabs left).
    // Opening one tab through DevTools' own endpoint brings a window back; then connect again.
    if (!/context management is not supported/i.test(String(e))) throw e;
    await fetch(`${CDP_URL}/json/new?${inEnglish(FLOW_URL)}`, { method: "PUT" }).catch(() => undefined);
    await new Promise((r) => setTimeout(r, 2500));
    browser = await chromium.connectOverCDP(CDP_URL);
  }
  return browser;
}

export async function getFlowPage(): Promise<Page> {
  const b = await getBrowser();
  const context = b.contexts()[0];
  if (!context) throw new Error("Chrome has no browser context; restart the Flow Chrome window.");
  // FLOW_MCP_TAB (part of an address) makes a test copy drive its own tab and never the shared Flow window.
  const only = process.env.FLOW_MCP_TAB;
  const existing = pickPreferredFlowPage(context.pages(), only);
  if (only && !existing) throw new Error(`No Flow tab whose address contains "${only}" (FLOW_MCP_TAB).`);
  if (existing) {
    await ensureEnglish(existing);
    return existing;
  }
  const page = await context.newPage();
  await page.goto(inEnglish(FLOW_URL), { waitUntil: "domcontentloaded" });
  await ensureEnglish(page);
  return page;
}

// Reloads Flow in English when it is showing in another language (a page the user opened by hand, or Flow redirecting
// to an address without hl). Sign-in pages are left alone.
export async function ensureEnglish(page: Page): Promise<void> {
  if (!/^https:\/\/flow\.google\.com\//.test(page.url())) return;
  const lang = () => page.evaluate(() => document.documentElement.lang).catch(() => "");
  const now = await lang();
  if (!now || /^en\b/i.test(now)) return;
  await page.goto(inEnglish(page.url()), { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.documentElement.lang, null, { timeout: 15_000 }).catch(() => {});
  const after = await lang();
  if (after && !/^en\b/i.test(after)) {
    throw new Error(
      `Flow is showing in "${after}" and would not switch to English. flow-mcp finds Flow's buttons by their English names. ` +
        `Add ?hl=en to the end of Flow's address in the Flow Chrome window, or set your Google account's language to English (myaccount.google.com/language).`,
    );
  }
}
