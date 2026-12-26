"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Save, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface SettingsPayload {
  defaultLanguage: string;
  defaultDensity: "concise" | "detailed" | "comprehensive";
  defaultHandwritingStyle: "clean_student" | "premium_notebook" | "exam_revision";
  llmProvider: "gemini" | "openai" | "anthropic" | "groq" | "custom";
  llmModel: string;
  llmBaseUrl: string;
  sttProvider: "openai" | "groq" | "deepgram";
  visionProvider: "gemini" | "openai";
  imageProvider: "none" | "openai" | "gemini";
  maxVideoDurationSeconds: number;
  maxUploadSizeMb: number;
  maxProcessingTimeSeconds: number;
  maxAiOutputTokens: number;
  keyStatus: Record<string, boolean>;
  maskedKeys: Record<string, string>;
}

interface HealthInfo {
  databaseMode: string;
  supabaseConfigured: boolean;
  supabaseAuthEnabled: boolean;
  chromiumAvailable: boolean;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [openaiApiKey, setOpenaiApiKey] = useState("");
  const [anthropicApiKey, setAnthropicApiKey] = useState("");
  const [customLlmApiKey, setCustomLlmApiKey] = useState("");
  const [groqApiKey, setGroqApiKey] = useState("");
  const [deepgramApiKey, setDeepgramApiKey] = useState("");
  const [youtubeApiKey, setYoutubeApiKey] = useState("");

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const applyLoadedSettings = (sData: { settings: SettingsPayload }) => {
    setSettings(sData.settings);
    setGeminiApiKey(sData.settings.maskedKeys?.geminiApiKey || "");
    setOpenaiApiKey(sData.settings.maskedKeys?.openaiApiKey || "");
    setAnthropicApiKey(sData.settings.maskedKeys?.anthropicApiKey || "");
    setCustomLlmApiKey(sData.settings.maskedKeys?.customLlmApiKey || "");
    setGroqApiKey(sData.settings.maskedKeys?.groqApiKey || "");
    setDeepgramApiKey(sData.settings.maskedKeys?.deepgramApiKey || "");
    setYoutubeApiKey(sData.settings.maskedKeys?.youtubeApiKey || "");
  };

  async function loadAll() {
    const [sRes, hRes] = await Promise.all([
      fetch("/api/settings"),
      fetch("/api/health"),
    ]);
    if (sRes.ok) {
      applyLoadedSettings(await sRes.json());
    }
    if (hRes.ok) {
      setHealth(await hRes.json());
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/settings"), fetch("/api/health")]).then(
      async ([sRes, hRes]) => {
        if (!active) return;
        if (sRes.ok) applyLoadedSettings(await sRes.json());
        if (hRes.ok) setHealth(await hRes.json());
      }
    );
    return () => {
      active = false;
    };
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultLanguage: settings.defaultLanguage,
          defaultDensity: settings.defaultDensity,
          defaultHandwritingStyle: settings.defaultHandwritingStyle,
          llmProvider: settings.llmProvider,
          llmModel: settings.llmModel,
          llmBaseUrl: settings.llmBaseUrl,
          sttProvider: settings.sttProvider,
          visionProvider: settings.visionProvider,
          imageProvider: settings.imageProvider,
          maxVideoDurationSeconds: Number(settings.maxVideoDurationSeconds),
          maxUploadSizeMb: Number(settings.maxUploadSizeMb),
          maxProcessingTimeSeconds: Number(settings.maxProcessingTimeSeconds),
          maxAiOutputTokens: Number(settings.maxAiOutputTokens),
          geminiApiKey,
          openaiApiKey,
          anthropicApiKey,
          customLlmApiKey,
          groqApiKey,
          deepgramApiKey,
          youtubeApiKey,
        }),
      });
      if (res.ok) {
        setSavedMsg("Settings saved securely on server.");
        await loadAll();
      } else {
        const err = await res.json();
        setSavedMsg(err.error || "Failed to save settings.");
      }
    } finally {
      setSaving(false);
    }
  }

  if (!settings) {
    return (
      <div className="py-12 flex justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Application Settings
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Configure AI providers, default note generation options, processing limits,
          and server-side credentials.
        </p>
      </div>

      {/* Infrastructure Status */}
      {health && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-blue-600" />
              Runtime Environment Status
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Badge tone="blue">Database Mode: {health.databaseMode.toUpperCase()}</Badge>
            <Badge tone={health.supabaseConfigured ? "green" : "default"}>
              Supabase: {health.supabaseConfigured ? "Connected" : "Local SQLite fallback"}
            </Badge>
            <Badge tone={health.chromiumAvailable ? "green" : "red"}>
              Chromium PDF Engine:{" "}
              {health.chromiumAvailable ? "Ready" : "Executable not found"}
            </Badge>
            <Badge tone={settings.keyStatus.gemini ? "green" : "default"}>
              Gemini Key: {settings.keyStatus.gemini ? "Configured" : "Not set"}
            </Badge>
            <Badge tone={settings.keyStatus.openai ? "green" : "default"}>
              OpenAI Key: {settings.keyStatus.openai ? "Configured" : "Not set"}
            </Badge>
          </CardContent>
        </Card>
      )}

      {/* AI Providers */}
      <Card>
        <CardHeader>
          <CardTitle>AI &amp; Speech-to-Text Providers</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Primary LLM Provider
            </label>
            <select
              value={settings.llmProvider}
              onChange={(e) => {
                const nextProv = e.target.value as SettingsPayload["llmProvider"];
                const defaultModels: Record<SettingsPayload["llmProvider"], string> = {
                  gemini: "gemini-3.5-flash",
                  openai: "gpt-4o-mini",
                  anthropic: "claude-3-5-sonnet-latest",
                  groq: "llama-3.3-70b-versatile",
                  custom: "llama3.1",
                };
                setSettings({
                  ...settings,
                  llmProvider: nextProv,
                  llmModel: defaultModels[nextProv],
                });
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="groq">Groq (Llama 3.3 70B)</option>
              <option value="custom">Custom OpenAI-Compatible (Ollama / OpenRouter)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              LLM Model Name
            </label>
            <input
              type="text"
              value={settings.llmModel}
              onChange={(e) => setSettings({ ...settings, llmModel: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {settings.llmProvider === "custom" && (
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Custom OpenAI-Compatible Base URL
              </label>
              <input
                type="url"
                value={settings.llmBaseUrl}
                onChange={(e) => setSettings({ ...settings, llmBaseUrl: e.target.value })}
                placeholder="http://localhost:11434/v1"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Speech-to-Text (STT) Provider
            </label>
            <select
              value={settings.sttProvider}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  sttProvider: e.target.value as SettingsPayload["sttProvider"],
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="openai">OpenAI Whisper</option>
              <option value="groq">Groq Whisper</option>
              <option value="deepgram">Deepgram Nova-2</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Visual Frame Analysis Provider
            </label>
            <select
              value={settings.visionProvider}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  visionProvider: e.target.value as SettingsPayload["visionProvider"],
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="gemini">Google Gemini Multimodal</option>
              <option value="openai">OpenAI Vision</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Server-side API Keys */}
      <Card>
        <CardHeader>
          <CardTitle>API Credentials (Stored Server-Side Only)</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              GEMINI_API_KEY
            </label>
            <input
              type="password"
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              placeholder="AIza..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              OPENAI_API_KEY
            </label>
            <input
              type="password"
              value={openaiApiKey}
              onChange={(e) => setOpenaiApiKey(e.target.value)}
              placeholder="sk-..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              ANTHROPIC_API_KEY
            </label>
            <input
              type="password"
              value={anthropicApiKey}
              onChange={(e) => setAnthropicApiKey(e.target.value)}
              placeholder="sk-ant-..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              GROQ_API_KEY (STT)
            </label>
            <input
              type="password"
              value={groqApiKey}
              onChange={(e) => setGroqApiKey(e.target.value)}
              placeholder="gsk_..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              DEEPGRAM_API_KEY (STT)
            </label>
            <input
              type="password"
              value={deepgramApiKey}
              onChange={(e) => setDeepgramApiKey(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              YOUTUBE_API_KEY (Optional metadata enrichment)
            </label>
            <input
              type="password"
              value={youtubeApiKey}
              onChange={(e) => setYoutubeApiKey(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              LLM_API_KEY (Custom Endpoint)
            </label>
            <input
              type="password"
              value={customLlmApiKey}
              onChange={(e) => setCustomLlmApiKey(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </CardContent>
      </Card>

      {/* Limits & Defaults */}
      <Card>
        <CardHeader>
          <CardTitle>Default Note Settings &amp; Resource Limits</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Notes Language
            </label>
            <select
              value={settings.defaultLanguage}
              onChange={(e) =>
                setSettings({ ...settings, defaultLanguage: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="Hindi">Hindi</option>
              <option value="English">English</option>
              <option value="Hinglish">Hinglish</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Notes Density
            </label>
            <select
              value={settings.defaultDensity}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  defaultDensity: e.target.value as SettingsPayload["defaultDensity"],
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="concise">Concise</option>
              <option value="detailed">Detailed</option>
              <option value="comprehensive">Comprehensive</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Max Video Duration (seconds)
            </label>
            <input
              type="number"
              min={60}
              max={43200}
              value={settings.maxVideoDurationSeconds}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maxVideoDurationSeconds: Number(e.target.value),
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Max Upload Size (MB)
            </label>
            <input
              type="number"
              min={1}
              max={1024}
              value={settings.maxUploadSizeMb}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maxUploadSizeMb: Number(e.target.value),
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Max Processing Timeout (seconds)
            </label>
            <input
              type="number"
              min={30}
              max={3600}
              value={settings.maxProcessingTimeSeconds}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maxProcessingTimeSeconds: Number(e.target.value),
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Max AI Output Tokens
            </label>
            <input
              type="number"
              min={1024}
              max={65536}
              value={settings.maxAiOutputTokens}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maxAiOutputTokens: Number(e.target.value),
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </CardContent>
      </Card>

      {savedMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {savedMsg}
        </div>
      )}

      <div className="flex justify-end">
        <Button type="submit" disabled={saving} size="lg">
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save Settings"}
        </Button>
      </div>
    </form>
  );
}
