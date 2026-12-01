import { badRequest, HttpError } from "../lib/errors";
import { OpenAiSettings, getIntegrationSettings } from "./integrationSettings.service";

interface ChatMessage {
  role: "system" | "user";
  content: string;
}

function chatCompletionsUrl(value: string) {
  const url = value.trim().replace(/\/+$/, "");
  if (/\/chat\/completions$/i.test(url)) return url;
  if (/\/v1$/i.test(url)) return `${url}/chat/completions`;
  return `${url}/v1/chat/completions`;
}

export interface AiUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface AiResponse {
  text: string;
  usage: AiUsage;
  model: string;
}

async function postJson<T>(provider: string, url: string, headers: Record<string, string>, body: unknown): Promise<{ ok: boolean; status: number; data: T }> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60_000);
    let res: Response;
    try {
      res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }
    const raw = await res.text();
    let data: T;
    try {
      data = raw ? JSON.parse(raw) as T : {} as T;
    } catch {
      const preview = raw.replace(/\s+/g, " ").slice(0, 180);
      throw new HttpError(502, `${provider} returned an invalid response (HTTP ${res.status})${preview ? `: ${preview}` : ""}`);
    }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const message = err instanceof Error && err.name === "AbortError"
      ? "request timed out after 60 seconds"
      : err instanceof Error ? err.message : "unknown connection error";
    throw new HttpError(502, `${provider} connection failed: ${message}`);
  }
}

async function askOpenAi(settings: OpenAiSettings, messages: ChatMessage[]): Promise<AiResponse> {
  if (!settings.apiKey) {
    throw badRequest("AI features are not configured — set an OpenAI API key in Settings → Integrations");
  }
  const { ok, status, data } = await postJson<{
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    error?: { message: string };
  }>("OpenAI", settings.apiUrl, {
      Authorization: `Bearer ${settings.apiKey}`,
      "Content-Type": "application/json",
    }, {
      model: settings.model,
      messages,
      temperature: 0.6,
    });
  if (!ok || data.error) {
    throw new HttpError(502, `OpenAI request failed: ${data.error?.message ?? `HTTP ${status}`}`);
  }
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw badRequest("AI returned an empty response");

  const promptTokens = data.usage?.prompt_tokens ?? 0;
  const completionTokens = data.usage?.completion_tokens ?? 0;
  return {
    text,
    model: settings.model,
    usage: {
      promptTokens,
      completionTokens,
      totalTokens: data.usage?.total_tokens ?? promptTokens + completionTokens,
      estimatedCostUsd:
        (promptTokens / 1_000_000) * settings.inputPricePerMillion +
        (completionTokens / 1_000_000) * settings.outputPricePerMillion,
    },
  };
}

/** Hetzner implements OpenAI Chat Completions but uses its own token and model catalog. */
async function askHetzner(settings: OpenAiSettings, messages: ChatMessage[]): Promise<AiResponse> {
  if (!settings.hetznerApiKey) {
    throw badRequest("AI features are not configured — set a Hetzner Inference Token in Settings → Integrations");
  }
  const { ok, status, data } = await postJson<{
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    error?: { message?: string } | string;
  }>("Hetzner AI", chatCompletionsUrl(settings.hetznerApiUrl), { Authorization: `Bearer ${settings.hetznerApiKey}`, "Content-Type": "application/json" }, { model: settings.hetznerModel, messages, temperature: 0.6 });
  if (!ok || data.error) {
    const message = typeof data.error === "string" ? data.error : data.error?.message;
    throw new HttpError(502, `Hetzner AI request failed: ${message ?? `HTTP ${status}`}`);
  }
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw badRequest("Hetzner AI returned an empty response");
  const promptTokens = data.usage?.prompt_tokens ?? 0;
  const completionTokens = data.usage?.completion_tokens ?? 0;
  return { text, model: settings.hetznerModel, usage: {
    promptTokens, completionTokens, totalTokens: data.usage?.total_tokens ?? promptTokens + completionTokens,
    estimatedCostUsd: (promptTokens / 1_000_000) * settings.hetznerInputPricePerMillion + (completionTokens / 1_000_000) * settings.hetznerOutputPricePerMillion,
  } };
}

/** Google Gemini (generateContent) — a different request/response shape from OpenAI's
 * chat completions: the system prompt is its own top-level field rather than a message
 * with role "system", and there's no "model" role in the conversation array here since
 * this app only ever sends one system + one user message per call. */
async function askGemini(settings: OpenAiSettings, messages: ChatMessage[]): Promise<AiResponse> {
  if (!settings.geminiApiKey) {
    throw badRequest("AI features are not configured — set a Gemini API key in Settings → Integrations");
  }
  const systemMessage = messages.find((m) => m.role === "system");
  const userMessages = messages.filter((m) => m.role === "user");
  const url = `${settings.geminiApiUrl}/${settings.geminiModel}:generateContent?key=${settings.geminiApiKey}`;
  const { ok, status, data } = await postJson<{
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; totalTokenCount?: number };
    error?: { message: string };
  }>("Google Gemini", url, { "Content-Type": "application/json" }, {
      ...(systemMessage ? { systemInstruction: { parts: [{ text: systemMessage.content }] } } : {}),
      contents: userMessages.map((m) => ({ role: "user", parts: [{ text: m.content }] })),
    });
  if (!ok || data.error) {
    throw new HttpError(502, `Google Gemini request failed: ${data.error?.message ?? `HTTP ${status}`}`);
  }
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw badRequest("AI returned an empty response");

  const promptTokens = data.usageMetadata?.promptTokenCount ?? 0;
  // Thinking-enabled Gemini models (2.5+/3.x) bill a "thoughts" token count that's part of
  // totalTokenCount but excluded from candidatesTokenCount — folding it into
  // completionTokens (thoughts are billed at the output rate) is what makes the cost
  // estimate below match totalTokenCount instead of silently missing most of the bill.
  const completionTokens = (data.usageMetadata?.candidatesTokenCount ?? 0) + (data.usageMetadata?.thoughtsTokenCount ?? 0);
  return {
    text,
    model: settings.geminiModel,
    usage: {
      promptTokens,
      completionTokens,
      totalTokens: data.usageMetadata?.totalTokenCount ?? promptTokens + completionTokens,
      estimatedCostUsd:
        (promptTokens / 1_000_000) * settings.geminiInputPricePerMillion +
        (completionTokens / 1_000_000) * settings.geminiOutputPricePerMillion,
    },
  };
}

/** Calls whichever AI provider is configured in Settings → Integrations (falling back to
 * env vars if never configured there). Throws a 400 if the active provider has no key
 * set, so the caller gets a clear message instead of a silent failure. */
export async function askAI(messages: ChatMessage[]): Promise<AiResponse> {
  const settings = (await getIntegrationSettings()).openai;
  if (settings.provider === "gemini") return askGemini(settings, messages);
  if (settings.provider === "hetzner") return askHetzner(settings, messages);
  return askOpenAi(settings, messages);
}
