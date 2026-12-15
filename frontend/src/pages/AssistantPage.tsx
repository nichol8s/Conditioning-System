import React, { useState } from "react";
import { Bot, Send } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAppStore } from "../stores/useAppStore";
import { ErrorBanner, StatusBadge } from "../components/UiPrimitives";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  provider?: string;
  model?: string | null;
}

export function AssistantPage() {
  const { selectedAssetId, operatingMode } = useAppStore();
  const [question, setQuestion] = useState("");
  const [useLlm, setUseLlm] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hello, I am VERTEX Intelligence (read-only maintenance assistant). Ask about an asset's latest vibration, thermal, health assessment, alerts, or maintenance records.",
      provider: "system",
    },
  ]);

  const ask = async (qText?: string) => {
    const q = (qText ?? question).trim();
    if (!q) return;
    setErrMsg(null);
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    if (!qText) setQuestion("");
    setLoading(true);
    try {
      const res = await apiFetch<{ provider: string; model: string | null; answer: string }>("/assistant/query", {
        method: "POST",
        body: JSON.stringify({
          question: q,
          asset_id: selectedAssetId,
          data_source: operatingMode,
          use_llm: useLlm,
        }),
      });
      setMessages((prev) => [...prev, { role: "assistant", text: res.answer, provider: res.provider, model: res.model }]);
    } catch (e) {
      setErrMsg((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2"><Bot className="w-5 h-5 text-cyan-400" /> VERTEX Intelligence</h1>
          <p className="text-xs text-slate-400">Read-only maintenance assistant grounded in database records with deterministic non-LLM fallback</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-300 bg-vertex-panel border border-vertex-border rounded-lg px-3 py-1.5">
          <input type="checkbox" checked={useLlm} onChange={(e) => setUseLlm(e.target.checked)} />
          <span>Use Local Ollama LLM (falls back automatically if offline)</span>
        </label>
      </div>

      {errMsg && <ErrorBanner message={errMsg} />}

      <div className="flex flex-wrap gap-2 text-xs">
        {[
          "What is the current health and vibration condition of the selected asset?",
          "Summarize open alerts and maintenance work orders.",
          "Are any sensors disconnected or missing data?",
        ].map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => ask(chip)}
            className="px-3 py-1.5 rounded-full bg-vertex-panel border border-vertex-border hover:border-cyan-500/50 text-slate-300"
          >
            {chip}
          </button>
        ))}
      </div>

      <div className="bg-vertex-panel border border-vertex-border rounded-xl p-4 space-y-3 min-h-[340px] max-h-[500px] overflow-y-auto">
        {messages.map((m, idx) => (
          <div key={idx} className={`p-3 rounded-lg text-xs whitespace-pre-wrap ${m.role === "user" ? "bg-cyan-500/15 border border-cyan-500/30 ml-8" : "bg-vertex-surface border border-vertex-border mr-8"}`}>
            <div className="flex items-center justify-between mb-1 text-[11px] text-slate-400">
              <span className="font-semibold">{m.role === "user" ? "Operator" : "VERTEX Intelligence"}</span>
              {m.provider && <StatusBadge status={m.provider === "ollama" ? "active" : "info"} label={m.model ? `${m.provider}: ${m.model}` : m.provider} />}
            </div>
            <div className="text-slate-200 leading-relaxed">{m.text}</div>
          </div>
        ))}
        {loading && <div className="text-xs text-cyan-400">Querying records...</div>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
        className="flex gap-2"
      >
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about asset condition, alerts, predictions, or maintenance..."
          className="flex-1 bg-vertex-panel border border-vertex-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-cyan-500"
        />
        <button type="submit" disabled={loading} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-semibold">
          <Send className="w-4 h-4" /> Send
        </button>
      </form>
    </div>
  );
}
