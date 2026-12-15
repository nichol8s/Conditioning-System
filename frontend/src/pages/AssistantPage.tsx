import React, { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot, Check, Copy, Send, Square, Trash2 } from "lucide-react";
import { apiFetch } from "../api/client";
import { useBackendStatus } from "../hooks/useBackendStatus";
import { useAppStore } from "../stores/useAppStore";
import type { Asset } from "../types";
import { ErrorBanner, PageHeader, StatusPill } from "../components/DesignSystem";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  provider?: string;
  model?: string | null;
  refs?: string[];
}

const SUGGESTED_QUESTIONS = [
  "Why is this machine showing abnormal vibration?",
  "Explain the latest FFT analysis.",
  "Summarise recent maintenance activity.",
  "What caused the latest warning?",
  "Compare current and historical machine conditions.",
];

export function AssistantPage() {
  const { selectedAssetId, setSelectedAssetId, operatingMode } = useAppStore();
  const backend = useBackendStatus();
  const [question, setQuestion] = useState("");
  const [useLlm, setUseLlm] = useState(true);
  const [loading, setLoading] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const initialMsg: ChatMessage = {
    role: "assistant",
    text: "VERTEX Intelligence ready. Select an asset context and ask about vibration telemetry, FFT harmonics, thermal trends, open alerts, or maintenance history. Every response is grounded strictly in persisted system records.",
    provider: "system",
  };
  const [messages, setMessages] = useState<ChatMessage[]>([initialMsg]);
  React.useEffect(()=>{
    setMessages([initialMsg]); setErrMsg(null)
    return ()=>abortRef.current?.abort()
  },[selectedAssetId,operatingMode])

  const { data: assets = [] } = useQuery({
    queryKey: ["assets"],
    queryFn: () => apiFetch<Asset[]>("/assets"),
    enabled: backend.isOnline,
  });

  const ask = async (qText?: string) => {
    const q = (qText ?? question).trim();
    if (!q || loading) return;
    setErrMsg(null);
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    if (!qText) setQuestion("");
    setLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await apiFetch<{ provider: string; model: string | null; answer: string; doc_references?: string[] }>("/assistant/query", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({
          question: q,
          asset_id: selectedAssetId,
          data_source: operatingMode,
          use_llm: useLlm,
        }),
      });
      if(controller.signal.aborted)return
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: res.answer, provider: res.provider, model: res.model, refs: res.doc_references },
      ]);
    } catch (e) {
      if ((e as Error).message.includes("timed out") || (e as Error).name === "AbortError") {
        setErrMsg("Request cancelled or timed out.");
      } else {
        setErrMsg((e as Error).message);
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  const copyText = async (idx: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const ollamaOnline = Boolean(backend.readiness?.ollama_available);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <PageHeader
        eyebrow="INTELLIGENCE // READ-ONLY REASONING"
        title="VERTEX Intelligence"
        description="Conversational maintenance diagnostics grounded in real database records, with automatic deterministic summary fallback when Ollama is unavailable."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill
              status={ollamaOnline ? "accent" : "experimental"}
              label={ollamaOnline ? "Ollama: qwen3:4b Ready" : "Ollama Offline (Fallback Active)"}
            />
            <button
              type="button"
              onClick={() => setMessages([initialMsg])}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] border border-[#242424] hover:border-[#363636] text-xs text-[#A3A3A3]"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          </div>
        }
      />

      {errMsg && <ErrorBanner message={errMsg} />}

      {/* Context Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111111] border border-[#242424] rounded-xl px-4 py-3 text-xs">
        <div className="flex flex-wrap min-w-0 items-center gap-2">
          <span className="text-[#888888]">Asset Context:</span>
          <select
            aria-label="Assistant Asset Context"
            value={selectedAssetId ?? ""}
            onChange={(e) => setSelectedAssetId(e.target.value ? Number(e.target.value) : null)}
            className="bg-[#080808] border border-[#242424] rounded-lg px-2.5 py-1 text-[#F5F5F5]"
          >
            {assets.length === 0 ? <option value="">No Assets</option> : assets.map((a) => <option key={a.id} value={a.id}>{a.asset_code} — {a.name}</option>)}
          </select>
        </div>

        <label className="flex items-center gap-2 text-[#A3A3A3] cursor-pointer">
          <input type="checkbox" checked={useLlm} onChange={(e) => setUseLlm(e.target.checked)} className="accent-[#00E5B0]" />
          <span>Use local Ollama LLM (auto-fallback if offline)</span>
        </label>
      </div>

      {/* Suggested Questions */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => ask(q)}
            className="px-3 py-1.5 rounded-full bg-[#111111] border border-[#242424] hover:border-[#00E5B0]/50 text-xs text-[#A3A3A3] hover:text-[#F5F5F5] transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Conversation Thread */}
      <div className="break-words space-y-4 min-h-[240px]" aria-live="polite">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`p-5 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
              m.role === "user"
                ? "bg-[#00E5B0]/10 border border-[#00E5B0]/30 ml-10 text-[#F5F5F5]"
                : "bg-[#111111] border border-[#242424] mr-6 text-[#E5E5E5]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between mb-2">
              <div className="flex flex-wrap items-center gap-2">
                {m.role === "assistant" && <Bot className="w-3.5 h-3.5 text-[#00E5B0]" />}
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#888888]">
                  {m.role === "user" ? "Operator" : "VERTEX Intelligence"}
                </span>
                {m.provider && (
                  <StatusPill
                    status={m.provider === "ollama" ? "accent" : "info"}
                    label={m.model ? `${m.provider}: ${m.model}` : m.provider}
                  />
                )}
              </div>
              {m.role === "assistant" && (
                <button
                  type="button"
                  onClick={() => copyText(idx, m.text)}
                  aria-label="Copy response"
                  className="p-1 rounded hover:bg-[#161616] text-[#737373] hover:text-[#F5F5F5]"
                >
                  {copiedIdx === idx ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
            <div>{m.text}</div>
            {m.refs && m.refs.length > 0 && (
              <div className="mt-2 pt-2 border-t border-[#242424] text-[11px] font-mono text-[#737373]">
                References: {m.refs.join(", ")}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex items-center justify-between bg-[#111111] border border-[#242424] rounded-xl px-4 py-3 text-xs text-[#00E5B0]">
            <span>Querying system records and reasoning engine...</span>
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#FF4545]/20 text-[#FF4545] hover:bg-[#FF4545]/30"
            >
              <Square className="w-3 h-3" /> Stop
            </button>
          </div>
        )}
      </div>

      {/* Prompt Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
        className="glass sticky bottom-4 flex gap-2.5 p-3"
      >
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about machine vibration, FFT peaks, alerts, or maintenance history..."
          className="min-w-0 flex-1 bg-[#111111] border border-[#242424] rounded-xl px-4 py-3 text-sm text-[#F5F5F5] placeholder-[#666666] focus:outline-none focus:border-[#00E5B0]"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#00E5B0] hover:bg-[#00cca0] text-black text-sm font-semibold disabled:opacity-50"
        >
          <Send className="w-4 h-4" /> Ask
        </button>
      </form>
    </div>
  );
}
