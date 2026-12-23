import type { Page } from "playwright-core";
import { getFlowPage } from "./chrome.js";
import { COMPUTER } from "./platform.js";

export type FlowLayoutKind = "classic" | "agent-first" | "signed-out" | "home" | "unknown";
export type FlowHostKind = "flow.google.com" | "labs.google" | "accounts.google.com" | "other";

export interface FlowControlSnapshot {
  prompt_box: boolean;
  agent_toggle: boolean;
  agent_instructions: boolean;
  settings_trigger: boolean;
  start_generation: boolean;
  new_project_button: boolean;
  projects_tab: boolean;
  create_collection: boolean;
  toggle_library: boolean;
  download_button: boolean;
  slash_commands_hint: boolean;
  sign_in_button: boolean;
}

export interface FlowUiSnapshot {
  url: string;
  lang: string;
  controls: FlowControlSnapshot;
}

export function sanitizeFlowUrl(rawUrl: string): { host_kind: FlowHostKind; route_pattern: string } {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    const host_kind: FlowHostKind =
      host === "flow.google.com"
        ? "flow.google.com"
        : host === "labs.google"
          ? "labs.google"
          : host === "accounts.google.com"
            ? "accounts.google.com"
            : "other";
    // Replace UUIDs / numeric ids / project tokens so bug reports never leak private project links or account indexes.
    const route_pattern = u.pathname
      .replace(/\/u\/\d+/g, "/u/<n>")
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>")
      .replace(/\/[A-Za-z0-9_-]{20,}/g, "/<id>");
    return { host_kind, route_pattern: route_pattern || "/" };
  } catch {
    return { host_kind: "other", route_pattern: "/" };
  }
}

export function classifyFlowLayout(snapshot: FlowUiSnapshot) {
  const { host_kind, route_pattern } = sanitizeFlowUrl(snapshot.url);
  const c = snapshot.controls;
  const in_project = route_pattern.includes("/project/") || route_pattern.includes("/scene/") || route_pattern.includes("/collection/");

  let layout: FlowLayoutKind = "unknown";
  if (host_kind === "accounts.google.com" || c.sign_in_button) {
    layout = "signed-out";
  } else if (!in_project && (c.new_project_button || c.projects_tab)) {
    layout = "home";
  } else if (c.agent_toggle && (c.settings_trigger || c.prompt_box)) {
    layout = "classic";
  } else if ((c.slash_commands_hint || c.agent_instructions) && !c.agent_toggle) {
    layout = "agent-first";
  } else if (c.prompt_box && !c.agent_toggle && !c.settings_trigger) {
    layout = "agent-first";
  }

  const warnings: string[] = [];
  if (snapshot.lang && !/^en\b/i.test(snapshot.lang)) {
    warnings.push(`Flow language is "${snapshot.lang}". Selectors expect English (?hl=en).`);
  }
  if (layout === "signed-out") {
    warnings.push("Chrome is signed out. Run `npm run login` and sign in manually.");
  }
  if (layout === "home") {
    warnings.push("Flow is on the home/projects screen, not inside a project. Open a project or call flow_new_project.");
  }
  if (layout === "unknown") {
    warnings.push("Unrecognized Flow layout. Google may have updated the UI — share issue_report_markdown on GitHub.");
  }
  if (in_project && !c.prompt_box) {
    warnings.push("Inside a project, but no prompt box was detected.");
  }
  if (in_project && !c.create_collection && !c.toggle_library) {
    warnings.push("Library / Create collection controls were not visible (batch collection downloads may need opening the left sidebar).");
  }

  const report = {
    host_kind,
    route_pattern,
    lang: snapshot.lang || "unknown",
    in_project,
    layout,
    controls: c,
    warnings,
    environment: {
      platform: process.platform,
      computer: COMPUTER,
      node: process.version,
    },
  };

  const issue_report_markdown = [
    "### Flow UI Probe Report (sanitized)",
    `- **Layout**: \`${layout}\` (${host_kind}\`${route_pattern}\`)`,
    `- **Language**: \`${report.lang}\` | **In project**: \`${in_project}\``,
    `- **Env**: \`${process.platform}\` / Node \`${process.version}\``,
    `- **Controls found**: ${Object.entries(c).filter(([, v]) => v).map(([k]) => `\`${k}\``).join(", ") || "_none_"}`,
    `- **Controls missing**: ${Object.entries(c).filter(([, v]) => !v).map(([k]) => `\`${k}\``).join(", ") || "_none_"}`,
    ...(warnings.length ? [`- **Warnings**:\n${warnings.map((w) => `  - ${w}`).join("\n")}`] : []),
  ].join("\n");

  return { ...report, issue_report_markdown };
}

async function readPageControls(page: Page): Promise<FlowUiSnapshot> {
  return page.evaluate(() => {
    const visible = (el: Element | null): boolean => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const s = window.getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const hasRoleText = (roles: string[], re: RegExp): boolean => {
      const sel = roles.map((r) => `[role="${r}"], ${r === "button" ? "button" : r === "textbox" ? "textarea, input" : r}`).join(", ");
      for (const el of document.querySelectorAll(sel)) {
        const label = `${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("placeholder") ?? ""} ${(el.textContent ?? "").slice(0, 120)}`.trim();
        if (re.test(label) && visible(el)) return true;
      }
      return false;
    };
    const hasSelector = (sel: string): boolean => {
      for (const el of document.querySelectorAll(sel)) {
        if (visible(el)) return true;
      }
      return false;
    };
    const bodySample = (document.body?.innerText ?? "").slice(0, 6000);

    return {
      url: location.href,
      lang: document.documentElement.lang || "",
      controls: {
        prompt_box: hasSelector("textarea, [contenteditable='true'][role='textbox'], [contenteditable='true']"),
        agent_toggle: hasRoleText(["button", "switch", "tab"], /\bagent\b/i) && !/agent instructions/i.test(bodySample.slice(0, 200)),
        agent_instructions: hasRoleText(["button", "textbox"], /agent instructions/i) || /agent instructions/i.test(bodySample),
        settings_trigger: hasSelector(".settings-trigger") || hasRoleText(["button"], /\bsettings\b/i),
        start_generation: hasRoleText(["button"], /start generation|generate|create/i),
        new_project_button: hasRoleText(["button", "link"], /new project/i),
        projects_tab: hasRoleText(["button", "tab"], /^projects$/i),
        create_collection: hasRoleText(["button"], /create collection/i),
        toggle_library: hasRoleText(["button"], /toggle library|library/i),
        download_button: hasRoleText(["button"], /\bdownload\b/i),
        slash_commands_hint: /\/(image|video|animate)\b/i.test(bodySample),
        sign_in_button: hasRoleText(["button", "link"], /\bsign in\b/i),
      },
    };
  });
}

// Read-only canary check of the currently open Flow tab: never clicks generation buttons, never reads account emails,
// prompts, cookies, or private project data.
export async function probeFlowUi() {
  const page = await getFlowPage();
  const snapshot = await readPageControls(page);
  return classifyFlowLayout(snapshot);
}
