"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  ExternalLink,
  KeyRound,
  Loader2,
  MinusCircle,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { ProcessingJobRecord } from "@/types";

export default function JobProgressPage() {
  const params = useParams<{ id: string }>();
  const jobId = params.id;
  const [job, setJob] = useState<ProcessingJobRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);

  // Inline credential recovery state when MISSING_LLM_CREDENTIALS occurs
  const [quickProvider, setQuickProvider] = useState<
    "gemini" | "openai" | "anthropic" | "groq" | "custom"
  >("gemini");
  const [quickApiKey, setQuickApiKey] = useState("");
  const [quickBaseUrl, setQuickBaseUrl] = useState("http://localhost:11434/v1");
  const [quickModel, setQuickModel] = useState("gemini-3.5-flash");
  const [quickError, setQuickError] = useState<string | null>(null);

  const fetchJob = useCallback(async () => {
    const res = await fetch(`/api/jobs/${jobId}`);
    if (res.ok) {
      const data = await res.json();
      setJob(data.job);
    }
    setLoading(false);
  }, [jobId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/jobs/${jobId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setJob(data.job);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [jobId]);

  useEffect(() => {
    if (!job || job.status === "completed" || job.status === "failed") return;
    const timer = setInterval(() => {
      void fetchJob();
    }, 1500);
    return () => clearInterval(timer);
  }, [job, fetchJob]);

  async function handleRetry() {
    setRetrying(true);
    try {
      const res = await fetch(`/api/jobs/${jobId}/retry`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setJob(data.job);
      }
    } finally {
      setRetrying(false);
    }
  }

  async function handleSaveCredentialsAndRetry(e: React.FormEvent) {
    e.preventDefault();
    setQuickError(null);
    if (quickProvider !== "custom" && !quickApiKey.trim()) {
      setQuickError("Please paste an API key for the selected provider.");
      return;
    }
    if (quickProvider === "custom" && !quickBaseUrl.trim()) {
      setQuickError("Please provide your OpenAI-compatible Base URL (e.g. Ollama).");
      return;
    }

    setRetrying(true);
    try {
      const patch: Record<string, string> = {
        llmProvider: quickProvider,
        llmModel: quickModel.trim(),
      };
      if (quickProvider === "gemini") patch.geminiApiKey = quickApiKey.trim();
      if (quickProvider === "openai") patch.openaiApiKey = quickApiKey.trim();
      if (quickProvider === "anthropic") patch.anthropicApiKey = quickApiKey.trim();
      if (quickProvider === "groq") patch.groqApiKey = quickApiKey.trim();
      if (quickProvider === "custom") {
        patch.llmBaseUrl = quickBaseUrl.trim();
        if (quickApiKey.trim()) patch.customLlmApiKey = quickApiKey.trim();
      }

      const saveRes = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!saveRes.ok) {
        const err = await saveRes.json();
        setQuickError(err.error || "Failed to save provider settings.");
        return;
      }

      const retryRes = await fetch(`/api/jobs/${jobId}/retry`, { method: "POST" });
      if (retryRes.ok) {
        const data = await retryRes.json();
        setJob(data.job);
      }
    } finally {
      setRetrying(false);
    }
  }

  if (loading) {
    return (
      <div className="py-16 flex justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!job) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-slate-600">
          Processing job not found.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {job.lectureTitle || "Lecture Processing Pipeline"}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Background Job ID: {job.id} • Safe to close this tab and check Processing History
            later.
          </p>
        </div>
        <Badge
          tone={
            job.status === "completed"
              ? "green"
              : job.status === "failed"
              ? "red"
              : "blue"
          }
        >
          {job.status.toUpperCase()}
        </Badge>
      </div>

      {job.status === "failed" && (
        <Card className="border-red-200 bg-red-50/60">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-start gap-2.5 text-red-900">
              <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-semibold">
                  Failed at stage: {job.currentStage.replace(/_/g, " ")} (
                  {job.errorCode || "ERROR"})
                </p>
                <p className="text-sm text-red-800">{job.errorMessage}</p>
                {job.recoverySuggestion && (
                  <p className="text-xs text-red-700">
                    <strong>Recommended recovery:</strong> {job.recoverySuggestion}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={handleRetry} disabled={retrying} variant="destructive" size="sm">
                <RefreshCw className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`} />
                Retry Job
              </Button>
              <Link href="/settings">
                <Button variant="outline" size="sm">
                  Open Full Settings
                </Button>
              </Link>
              <Link href="/create">
                <Button variant="outline" size="sm">
                  Upload Transcript / Media Instead
                </Button>
              </Link>
            </div>

            {job.errorCode === "MISSING_LLM_CREDENTIALS" && (
              <form
                onSubmit={handleSaveCredentialsAndRetry}
                className="mt-3 rounded-xl border border-red-200 bg-white p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <KeyRound className="h-4 w-4 text-blue-600" />
                  Quick Fix: Connect an AI Provider &amp; Resume from Cached Transcript
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      AI Provider
                    </label>
                    <select
                      value={quickProvider}
                      onChange={(e) => {
                        const prov = e.target.value as typeof quickProvider;
                        setQuickProvider(prov);
                        const defaults: Record<typeof quickProvider, string> = {
                          gemini: "gemini-3.5-flash",
                          openai: "gpt-4o-mini",
                          anthropic: "claude-3-5-sonnet-latest",
                          groq: "llama-3.3-70b-versatile",
                          custom: "llama3.1",
                        };
                        setQuickModel(defaults[prov]);
                      }}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                    >
                      <option value="gemini">Google Gemini (GEMINI_API_KEY)</option>
                      <option value="openai">OpenAI (OPENAI_API_KEY)</option>
                      <option value="groq">Groq (GROQ_API_KEY)</option>
                      <option value="anthropic">Anthropic Claude (ANTHROPIC_API_KEY)</option>
                      <option value="custom">Local Ollama / OpenRouter (Custom URL)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Model
                    </label>
                    <input
                      type="text"
                      value={quickModel}
                      onChange={(e) => setQuickModel(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {quickProvider === "custom" && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Base URL (e.g., http://localhost:11434/v1 for Ollama)
                    </label>
                    <input
                      type="url"
                      value={quickBaseUrl}
                      onChange={(e) => setQuickBaseUrl(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {quickProvider === "custom"
                      ? "API Key (leave blank for local Ollama)"
                      : "API Key"}
                  </label>
                  <input
                    type="password"
                    value={quickApiKey}
                    onChange={(e) => setQuickApiKey(e.target.value)}
                    placeholder={
                      quickProvider === "gemini"
                        ? "AIza..."
                        : quickProvider === "groq"
                        ? "gsk_..."
                        : "Paste API key..."
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                {quickError && (
                  <p className="text-xs text-red-700 font-medium">{quickError}</p>
                )}

                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={retrying}>
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`}
                    />
                    Save Credentials &amp; Retry Stage 6
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {job.status === "completed" && job.documentId && (
        <Card className="border-emerald-200 bg-emerald-50/60">
          <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-2.5 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div>
                <p className="text-sm font-semibold">
                  Handwritten study notes &amp; PDF generated successfully!
                </p>
                <p className="text-xs text-emerald-700">
                  Preview notebook pages, regenerate individual pages, or download the A4 PDF.
                </p>
              </div>
            </div>
            <Link href={`/notes/${job.documentId}`}>
              <Button size="md">
                Open Notes Preview
                <ExternalLink className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Real-Time Processing Stages</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-slate-100">
          {job.stages.map((stage, idx) => (
            <div key={stage.id} className="py-3 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5">
                  {stage.status === "completed" ? (
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                  ) : stage.status === "running" ? (
                    <Loader2 className="h-4.5 w-4.5 text-blue-600 animate-spin" />
                  ) : stage.status === "failed" ? (
                    <AlertCircle className="h-4.5 w-4.5 text-red-600" />
                  ) : stage.status === "skipped" ? (
                    <MinusCircle className="h-4.5 w-4.5 text-slate-400" />
                  ) : (
                    <Circle className="h-4.5 w-4.5 text-slate-300" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {idx + 1}. {stage.label}
                  </p>
                  {stage.detail && (
                    <p className="text-xs text-slate-500 mt-0.5">{stage.detail}</p>
                  )}
                </div>
              </div>
              <Badge
                tone={
                  stage.status === "completed"
                    ? "green"
                    : stage.status === "running"
                    ? "blue"
                    : stage.status === "failed"
                    ? "red"
                    : "default"
                }
              >
                {stage.status}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
