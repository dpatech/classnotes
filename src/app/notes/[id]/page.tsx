"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  ImageDown,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { NotesDocumentRecord, NotesPageRecord } from "@/types";

interface NoteDetailPayload {
  document: NotesDocumentRecord;
  pages: NotesPageRecord[];
  analysis: {
    detectedSubject: string;
    teachingSequence: string[];
    topicsCovered: string[];
    keyTakeaways: string[];
    modelProvider: string;
    modelName: string;
  } | null;
}

export default function NoteDetailPage() {
  const params = useParams<{ id: string }>();
  const docId = params.id;

  const [data, setData] = useState<NoteDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [fullscreen, setFullscreen] = useState(false);
  const [regeneratingPage, setRegeneratingPage] = useState(false);
  const [regeneratingDoc, setRegeneratingDoc] = useState(false);
  const [cacheBust, setCacheBust] = useState(() => Date.now());
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const loadDoc = useCallback(async () => {
    const res = await fetch(`/api/notes/${docId}`);
    if (res.ok) {
      const payload = (await res.json()) as NoteDetailPayload;
      setData(payload);
      setCurrentPage((prev) =>
        Math.min(Math.max(1, prev), Math.max(1, payload.pages.length))
      );
    }
    setLoading(false);
  }, [docId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/notes/${docId}`)
      .then((r) => (r.ok ? (r.json() as Promise<NoteDetailPayload>) : null))
      .then((payload) => {
        if (active && payload) {
          setData(payload);
          setCurrentPage((prev) =>
            Math.min(Math.max(1, prev), Math.max(1, payload.pages.length))
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [docId]);

  async function handleRegeneratePage() {
    setRegeneratingPage(true);
    setActionMessage(null);
    try {
      const res = await fetch(
        `/api/notes/${docId}/pages/${currentPage}/regenerate`,
        { method: "POST" }
      );
      if (res.ok) {
        await loadDoc();
        setCacheBust(Date.now());
        setActionMessage(`Regenerated page ${currentPage} and refreshed PDF.`);
      } else {
        const err = await res.json();
        setActionMessage(err.error || "Failed to regenerate page.");
      }
    } finally {
      setRegeneratingPage(false);
    }
  }

  async function handleRegenerateDocument() {
    setRegeneratingDoc(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/notes/${docId}/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        await loadDoc();
        setCacheBust(Date.now());
        setActionMessage("Complete document regenerated from stored lecture analysis.");
      } else {
        const err = await res.json();
        setActionMessage(err.error || "Failed to regenerate document.");
      }
    } finally {
      setRegeneratingDoc(false);
    }
  }

  if (loading) {
    return (
      <div className="py-16 flex justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!data?.document) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-slate-600">
          Notes document not found.
        </CardContent>
      </Card>
    );
  }

  const { document: doc, pages, analysis } = data;
  const totalPages = pages.length;
  const pageImgUrl = `/api/notes/${doc.id}/pages/${currentPage}/image?t=${cacheBust}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/notes"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to My Notes
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRegeneratePage}
            disabled={regeneratingPage || regeneratingDoc || totalPages === 0}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${regeneratingPage ? "animate-spin" : ""}`}
            />
            Regenerate Page {currentPage}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRegenerateDocument}
            disabled={regeneratingDoc || regeneratingPage}
          >
            <RotateCcw
              className={`h-3.5 w-3.5 ${regeneratingDoc ? "animate-spin" : ""}`}
            />
            Regenerate Complete Document
          </Button>
          {totalPages > 0 && (
            <a href={`/api/notes/${doc.id}/pages/${currentPage}/image?download=1`}>
              <Button variant="outline" size="sm">
                <ImageDown className="h-3.5 w-3.5" />
                Download Page PNG
              </Button>
            </a>
          )}
          {doc.pdfStoragePath && (
            <a href={`/api/notes/${doc.id}/pdf`}>
              <Button size="sm">
                <Download className="h-3.5 w-3.5" />
                Download Complete PDF
              </Button>
            </a>
          )}
        </div>
      </div>

      {actionMessage && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-800">
          {actionMessage}
        </div>
      )}

      {/* Lecture & Output Metadata Summary */}
      <Card>
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-slate-900">{doc.title}</h1>
              <p className="text-xs text-slate-500">{doc.processingSummary}</p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Badge tone="blue">Teacher: {doc.teacherName || "Aaditya"}</Badge>
              <Badge tone="default">Language: {doc.language}</Badge>
              <Badge tone="green">Subject: {doc.subject}</Badge>
              <Badge tone="default">{totalPages} Page(s)</Badge>
            </div>
          </div>

          {analysis && (
            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-3 md:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Topics Covered
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(analysis.topicsCovered || []).map((topic, idx) => (
                    <Badge key={idx} tone="default">
                      {topic}
                    </Badge>
                  ))}
                </div>
              </div>
              {analysis.teachingSequence?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    Observed Teaching Sequence
                  </p>
                  <p className="text-xs text-slate-700">
                    {analysis.teachingSequence.join(" → ")}
                  </p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Notebook Page Viewer */}
      <Card className={fullscreen ? "fixed inset-4 z-50 flex flex-col shadow-2xl" : ""}>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </Button>
            <span className="text-xs font-medium text-slate-700 px-2">
              Page {currentPage} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <CardTitle className="text-xs font-medium text-slate-500 hidden sm:block">
            {pages[currentPage - 1]?.sectionLabel || doc.subject}
          </CardTitle>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setZoom((z) => Math.max(50, z - 15))}
              aria-label="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </Button>
            <span className="text-xs font-medium text-slate-700 w-11 text-center">
              {zoom}%
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setZoom((z) => Math.min(180, z + 15))}
              aria-label="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFullscreen((v) => !v)}
              aria-label="Toggle full screen"
            >
              {fullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </Button>
          </div>
        </CardHeader>

        <CardContent
          className={`bg-slate-100 p-4 sm:p-6 overflow-auto flex flex-col items-center ${
            fullscreen ? "flex-1" : "max-h-[82vh]"
          }`}
        >
          {totalPages === 0 ? (
            <div className="py-16 text-sm text-slate-500">
              No rendered pages available yet.
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={pageImgUrl}
              alt={`Notebook Page ${currentPage}`}
              style={{ width: `${Math.round((794 * zoom) / 100)}px` }}
              className="max-w-none rounded-lg border border-slate-300 bg-white shadow-md"
            />
          )}
        </CardContent>

        {totalPages > 1 && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 flex items-center gap-2 overflow-x-auto">
            {pages.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setCurrentPage(p.pageNumber)}
                className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  p.pageNumber === currentPage
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                Page {p.pageNumber}
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
