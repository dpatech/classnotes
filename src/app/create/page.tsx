"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  FileAudio,
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Upload,
  PlaySquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type {
  HandwritingStyle,
  NotesDensity,
  TeacherProfile,
  YouTubeMetadata,
} from "@/types";

export default function CreateNotesPage() {
  const router = useRouter();
  const [teachers, setTeachers] = useState<TeacherProfile[]>([]);
  const [teacherId, setTeacherId] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [metadata, setMetadata] = useState<YouTubeMetadata | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Fallback / authorized uploads
  const [showFallback, setShowFallback] = useState(false);
  const [titleOverride, setTitleOverride] = useState("");
  const [manualTranscriptText, setManualTranscriptText] = useState("");
  const [transcriptFile, setTranscriptFile] = useState<File | null>(null);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [frameFiles, setFrameFiles] = useState<File[]>([]);

  // Language & Additional Settings
  const [languageChoice, setLanguageChoice] = useState("Hindi");
  const [customLanguage, setCustomLanguage] = useState("");
  const [density, setDensity] = useState<NotesDensity>("detailed");
  const [handwritingStyle, setHandwritingStyle] =
    useState<HandwritingStyle>("clean_student");
  const [includeDiagrams, setIncludeDiagrams] = useState(true);
  const [includeSolvedExamples, setIncludeSolvedExamples] = useState(true);
  const [includeTeacherTricks, setIncludeTeacherTricks] = useState(true);
  const [includeTimestamps, setIncludeTimestamps] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/teachers")
      .then((r) => r.json())
      .then((d) => {
        const list: TeacherProfile[] = d.teachers || [];
        setTeachers(list);
        if (list.length > 0) {
          const aaditya = list.find((t) => t.name.toLowerCase() === "aaditya");
          setTeacherId((aaditya || list[0]).id);
        }
      });

    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        const s = d.settings;
        if (s?.defaultLanguage) {
          if (["Hindi", "English", "Hinglish"].includes(s.defaultLanguage)) {
            setLanguageChoice(s.defaultLanguage);
          } else {
            setLanguageChoice("custom");
            setCustomLanguage(s.defaultLanguage);
          }
        }
        if (s?.defaultDensity) setDensity(s.defaultDensity);
        if (s?.defaultHandwritingStyle) setHandwritingStyle(s.defaultHandwritingStyle);
      })
      .catch(() => {});
  }, []);

  const selectedTeacher = teachers.find((t) => t.id === teacherId) || null;

  async function handleVerifyVideo() {
    setVerifying(true);
    setVerifyError(null);
    setMetadata(null);
    try {
      const res = await fetch("/api/youtube/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: youtubeUrl }),
      });
      const data = (await res.json()) as YouTubeMetadata;
      if (!res.ok || !data.valid) {
        setVerifyError(
          data.errorMessage || "Could not verify this YouTube lecture URL."
        );
        setShowFallback(true);
      } else {
        setMetadata(data);
        if (!titleOverride) setTitleOverride(data.title);
        if (data.captionsAvailable === false) {
          setShowFallback(true);
        }
      }
    } catch {
      setVerifyError("Network error while verifying YouTube URL.");
    } finally {
      setVerifying(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const finalLanguage =
      languageChoice === "custom" ? customLanguage.trim() : languageChoice;
    if (!finalLanguage) {
      setSubmitError("Please specify a valid output language.");
      return;
    }

    if (
      !youtubeUrl.trim() &&
      !transcriptFile &&
      !manualTranscriptText.trim() &&
      !mediaFile
    ) {
      setSubmitError(
        "Please enter a YouTube lecture URL or upload a transcript / authorized media file."
      );
      return;
    }

    setSubmitting(true);
    try {
      const form = new FormData();
      if (youtubeUrl.trim()) form.append("youtubeUrl", youtubeUrl.trim());
      if (titleOverride.trim()) form.append("titleOverride", titleOverride.trim());
      form.append("teacherProfileId", teacherId);
      if (manualTranscriptText.trim()) {
        form.append("manualTranscriptText", manualTranscriptText.trim());
      }
      if (transcriptFile) form.append("transcriptFile", transcriptFile);
      if (mediaFile) form.append("mediaFile", mediaFile);
      for (const f of frameFiles) {
        form.append("frameFiles", f);
      }
      form.append(
        "options",
        JSON.stringify({
          language: finalLanguage,
          density,
          handwritingStyle,
          includeDiagrams,
          includeSolvedExamples,
          includeTeacherTricks,
          includeTimestamps,
        })
      );

      const res = await fetch("/api/lectures/submit", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "Failed to start lecture processing.");
        return;
      }

      router.push(`/jobs/${data.jobId}`);
    } catch {
      setSubmitError("Unexpected network error while submitting lecture.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Create New Handwritten Notes
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Submit a YouTube lecture URL (or authorized transcript/audio), choose your
          teacher profile and language, and generate structured notebook pages.
        </p>
      </div>

      {/* A. YouTube Video URL */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PlaySquare className="h-5 w-5 text-red-600" />
            1. YouTube Lecture Input
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleVerifyVideo}
              disabled={verifying || !youtubeUrl.trim()}
            >
              {verifying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Verifying...
                </>
              ) : (
                "Verify Video"
              )}
            </Button>
          </div>

          {verifyError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 flex items-start gap-2.5">
              <AlertTriangle className="h-4.5 w-4.5 shrink-0 mt-0.5 text-red-600" />
              <div>
                <p className="font-medium">{verifyError}</p>
                <p className="text-xs mt-1 text-red-700">
                  You can provide a transcript (.txt/.srt/.vtt) or authorized audio/video
                  file below instead.
                </p>
              </div>
            </div>
          )}

          {metadata && metadata.valid && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row gap-4">
              {metadata.thumbnailUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={metadata.thumbnailUrl}
                  alt={metadata.title}
                  className="w-full sm:w-48 h-28 object-cover rounded-lg border border-slate-200 shrink-0"
                />
              )}
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="green">
                    <CheckCircle2 className="h-3 w-3" /> Verified ID: {metadata.videoId}
                  </Badge>
                  {metadata.durationFormatted && (
                    <Badge tone="default">Duration: {metadata.durationFormatted}</Badge>
                  )}
                  {metadata.captionsAvailable === true && (
                    <Badge tone="blue">Captions available</Badge>
                  )}
                  {metadata.captionsAvailable === false && (
                    <Badge tone="amber">Captions unavailable — upload fallback recommended</Badge>
                  )}
                </div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {metadata.title}
                </h3>
                <p className="text-xs text-slate-600">
                  Channel: {metadata.channelName || "Unknown"}
                </p>
              </div>
            </div>
          )}

          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowFallback((v) => !v)}
              className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
            >
              <Upload className="h-3.5 w-3.5" />
              {showFallback
                ? "Hide manual transcript / authorized media upload"
                : "Upload transcript (.txt/.srt/.vtt), authorized audio/video, or board images"}
            </button>
          </div>

          {showFallback && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Lecture Title (Optional override)
                </label>
                <input
                  type="text"
                  value={titleOverride}
                  onChange={(e) => setTitleOverride(e.target.value)}
                  placeholder="e.g., Quadratic Equations — Lecture 1"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1.5">
                    <FileText className="h-3.5 w-3.5 text-blue-600" />
                    Upload Transcript (.txt, .srt, .vtt)
                  </label>
                  <input
                    type="file"
                    accept=".txt,.srt,.vtt"
                    onChange={(e) => setTranscriptFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-slate-50"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1.5">
                    <FileAudio className="h-3.5 w-3.5 text-blue-600" />
                    Upload Authorized Audio/Video (.mp3, .wav, .m4a, .mp4, .webm)
                  </label>
                  <input
                    type="file"
                    accept="audio/*,video/*"
                    onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-blue-600" />
                  Optional Board / Slide Screenshots (up to 6 images for visual analysis)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  onChange={(e) =>
                    setFrameFiles(Array.from(e.target.files || []).slice(0, 6))
                  }
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Or Paste Transcript Text Directly
                </label>
                <textarea
                  rows={4}
                  value={manualTranscriptText}
                  onChange={(e) => setManualTranscriptText(e.target.value)}
                  placeholder="[00:00] Welcome students. Today we will learn..."
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* B & C: Teacher Profile & Language */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>2. Teacher Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Select Teacher
              </label>
              <select
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.subjectExpertise ? ` (${t.subjectExpertise})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {selectedTeacher && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
                <p className="font-medium text-slate-800">{selectedTeacher.name}</p>
                <p>
                  {selectedTeacher.profileDescription ||
                    "Administrator-configurable teacher profile."}
                </p>
                {selectedTeacher.preferredExplanationStyle && (
                  <p>
                    <span className="font-medium">Style:</span>{" "}
                    {selectedTeacher.preferredExplanationStyle}
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>3. Notes Language</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {["Hindi", "English", "Hinglish", "custom"].map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguageChoice(lang)}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    languageChoice === lang
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {lang === "custom" ? "Other..." : lang}
                </button>
              ))}
            </div>

            {languageChoice === "custom" && (
              <input
                type="text"
                value={customLanguage}
                onChange={(e) => setCustomLanguage(e.target.value)}
                placeholder="Enter language name (e.g., Marathi, Bengali, Tamil)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            )}

            <p className="text-xs text-slate-500">
              Technical terms, subject terminology, and LaTeX mathematical notation are
              preserved accurately in all languages.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* D. Additional Settings */}
      <Card>
        <CardHeader>
          <CardTitle>4. Notes Composition &amp; Appearance Settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Notes Density
              </label>
              <select
                value={density}
                onChange={(e) => setDensity(e.target.value as NotesDensity)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                <option value="concise">Concise (Core concepts &amp; formulas)</option>
                <option value="detailed">Detailed (Balanced classroom notes)</option>
                <option value="comprehensive">
                  Comprehensive (Every derivation, example &amp; detail)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Handwriting Appearance
              </label>
              <select
                value={handwritingStyle}
                onChange={(e) =>
                  setHandwritingStyle(e.target.value as HandwritingStyle)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                <option value="clean_student">Clean Student Notes</option>
                <option value="premium_notebook">Premium Notebook</option>
                <option value="exam_revision">Exam Revision Notes</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {[
              {
                label: "Include Diagrams",
                value: includeDiagrams,
                setter: setIncludeDiagrams,
              },
              {
                label: "Include Solved Examples",
                value: includeSolvedExamples,
                setter: setIncludeSolvedExamples,
              },
              {
                label: "Include Teacher's Tricks",
                value: includeTeacherTricks,
                setter: setIncludeTeacherTricks,
              },
              {
                label: "Include Timestamps",
                value: includeTimestamps,
                setter: setIncludeTimestamps,
              },
            ].map((toggle) => (
              <label
                key={toggle.label}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 cursor-pointer"
              >
                <span className="text-xs font-medium text-slate-800">
                  {toggle.label}
                </span>
                <input
                  type="checkbox"
                  checked={toggle.value}
                  onChange={(e) => toggle.setter(e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
              </label>
            ))}
          </div>
        </CardContent>
      </Card>

      {submitError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {submitError}
        </div>
      )}

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="h-4.5 w-4.5 animate-spin" />
              Starting Processing Pipeline...
            </>
          ) : (
            <>
              <Sparkles className="h-4.5 w-4.5" />
              Generate Handwritten Study Notes
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
