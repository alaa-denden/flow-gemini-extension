import { fishKey } from "./fish.js";

const API_BASE = "https://api.fish.audio";

export interface FishAgentSummary {
  id: string;
  name: string;
  description?: string;
  status?: string;
  published_version?: number | null;
  updated_at?: string;
}

export interface FishAgentInput {
  name: string;
  description?: string;
  system_prompt?: string;
  first_message?: string;
  speaking_language?: string;
  llm_model?: string;
  voice_id?: string;
  template?: string;
}

// Pure payload builder so unit tests verify OpenAPI structure without hitting the network.
export function buildFishAgentPayload(input: FishAgentInput): Record<string, unknown> {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new Error("Agent name is required.");
  const config: Record<string, unknown> = {};
  if (input.system_prompt?.trim() || input.first_message?.trim()) {
    config.prompt = {
      ...(input.system_prompt?.trim() ? { system_prompt: input.system_prompt.trim() } : {}),
      ...(input.first_message?.trim() ? { first_message: input.first_message.trim() } : {}),
    };
  }
  if (input.speaking_language?.trim() || input.voice_id?.trim()) {
    config.voice = {
      ...(input.speaking_language?.trim() ? { speaking_language: input.speaking_language.trim() } : {}),
      ...(input.voice_id?.trim() ? { voice_id: input.voice_id.trim() } : {}),
    };
  }
  if (input.llm_model?.trim()) {
    config.llm = { model: input.llm_model.trim() };
  }
  return {
    name,
    ...(input.description?.trim() ? { description: input.description.trim().slice(0, 400) } : {}),
    ...(input.template?.trim() ? { template: input.template.trim() } : {}),
    ...(Object.keys(config).length ? { config } : {}),
  };
}

async function fishAgentFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = fishKey();
  if (!key) {
    throw new Error("No Fish AI / Fish Audio key set. Add it in Keys & Accounts (/#keys) or set FISH_API_KEY.");
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(25_000),
  });
  const text = await res.text().catch(() => "");
  if (!res.ok) {
    const scope = res.headers.get("x-fish-required-scope");
    if (res.status === 403 && scope) {
      throw new Error(`Fish AI key is missing required scope "${scope}". Enable it at https://fish.audio/app/api-keys/.`);
    }
    throw new Error(`Fish AI API error (HTTP ${res.status})${text ? `: ${text.slice(0, 220)}` : "."}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

export async function probeFishKeyScopes(key: string): Promise<{ tts: boolean; agents: boolean; required_tts_scope?: string }> {
  const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const [ttsRes, agentsRes] = await Promise.all([
    fetch(`${API_BASE}/v1/tts`, { method: "POST", headers: { ...headers, model: "s3-pro" }, body: "{}", signal: AbortSignal.timeout(12_000) }).catch(() => null),
    fetch(`${API_BASE}/v1/agent/agents`, { method: "GET", headers, signal: AbortSignal.timeout(12_000) }).catch(() => null),
  ]);
  const tts = Boolean(ttsRes && [200, 400, 422].includes(ttsRes.status));
  const agents = Boolean(agentsRes && agentsRes.ok);
  const required_tts_scope = ttsRes?.status === 403 ? ttsRes.headers.get("x-fish-required-scope") || "tts:write" : undefined;
  return { tts, agents, ...(required_tts_scope ? { required_tts_scope } : {}) };
}

export async function listFishAgents(): Promise<{ agents: FishAgentSummary[]; has_more?: boolean }> {
  const data = await fishAgentFetch<{ agents?: FishAgentSummary[]; has_more?: boolean }>("/v1/agent/agents");
  return { agents: data.agents ?? [], has_more: Boolean(data.has_more) };
}

export async function listFishAgentModels(): Promise<{ llm_models: { id: string; included_in_conversation_rate?: boolean; reference_latency_ms?: number }[] }> {
  const data = await fishAgentFetch<{ llm_models?: { id: string; included_in_conversation_rate?: boolean; reference_latency_ms?: number }[] }>("/v1/agent/llm-models");
  return { llm_models: data.llm_models ?? [] };
}

export async function listFishAgentTemplates(): Promise<{ templates: { key: string; direction?: string; industry?: string; languages?: string[]; i18n?: { en?: { name?: string; description?: string } } }[] }> {
  const data = await fishAgentFetch<{ templates?: { key: string; direction?: string; industry?: string; languages?: string[]; i18n?: { en?: { name?: string; description?: string } } }[] }>("/v1/agent/templates");
  return { templates: data.templates ?? [] };
}

export async function createFishAgent(input: FishAgentInput): Promise<Record<string, unknown>> {
  return fishAgentFetch<Record<string, unknown>>("/v1/agent/agents", {
    method: "POST",
    body: JSON.stringify(buildFishAgentPayload(input)),
  });
}

export async function publishFishAgent(agentId: string): Promise<Record<string, unknown>> {
  const id = encodeURIComponent(agentId.trim());
  if (!id) throw new Error("agent_id is required.");
  return fishAgentFetch<Record<string, unknown>>(`/v1/agent/agents/${id}/publish`, {
    method: "POST",
    body: "{}",
  });
}

export async function createFishAgentSession(agentId: string, metadata?: Record<string, unknown>): Promise<Record<string, unknown>> {
  const id = agentId.trim();
  if (!id) throw new Error("agent_id is required.");
  return fishAgentFetch<Record<string, unknown>>("/v1/agent/sessions", {
    method: "POST",
    body: JSON.stringify({ agent_id: id, ...(metadata ? { metadata } : {}) }),
  });
}

export async function deleteFishAgent(agentId: string): Promise<{ deleted: true; id: string }> {
  const id = agentId.trim();
  if (!id) throw new Error("agent_id is required.");
  await fishAgentFetch(`/v1/agent/agents/${encodeURIComponent(id)}`, { method: "DELETE" });
  return { deleted: true, id };
}

export async function fishAgentsOverview(): Promise<{
  key_set: boolean;
  scopes: { tts: boolean; agents: boolean; required_tts_scope?: string };
  agents: FishAgentSummary[];
  llm_models: { id: string; included_in_conversation_rate?: boolean; reference_latency_ms?: number }[];
  templates: { key: string; name: string; description: string; industry?: string }[];
}> {
  const key = fishKey();
  if (!key) {
    return { key_set: false, scopes: { tts: false, agents: false }, agents: [], llm_models: [], templates: [] };
  }
  const scopes = await probeFishKeyScopes(key);
  if (!scopes.agents) {
    return { key_set: true, scopes, agents: [], llm_models: [], templates: [] };
  }
  const [agentsRes, modelsRes, tmplRes] = await Promise.all([
    listFishAgents().catch(() => ({ agents: [] })),
    listFishAgentModels().catch(() => ({ llm_models: [] })),
    listFishAgentTemplates().catch(() => ({ templates: [] })),
  ]);
  return {
    key_set: true,
    scopes,
    agents: agentsRes.agents,
    llm_models: modelsRes.llm_models.slice(0, 12),
    templates: tmplRes.templates.slice(0, 12).map((t) => ({
      key: t.key,
      name: t.i18n?.en?.name || t.key,
      description: t.i18n?.en?.description || "",
      industry: t.industry,
    })),
  };
}
