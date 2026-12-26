"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Eye, FilePlus2, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatRelativeDate } from "@/lib/utils";
import type { NotesDocumentRecord } from "@/types";

export default function MyNotesPage() {
  const [docs, setDocs] = useState<NotesDocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/notes")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setDocs(data.documents || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleDelete(id: string) {
    if (!confirm("Delete this notes document and its generated PDF/pages?")) return;
    const res = await fetch(`/api/notes/${id}`, { method: "DELETE" });
    if (res.ok) {
      setDocs((prev) => prev.filter((d) => d.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            My Notes
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Browse, preview, regenerate, and download your handwritten lecture notebooks.
          </p>
        </div>
        <Link href="/create">
          <Button>
            <FilePlus2 className="h-4 w-4" />
            Create New Notes
          </Button>
        </Link>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : docs.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-600">
              No handwritten notes have been generated yet.
            </p>
            <Link href="/create">
              <Button>Create Your First Notes</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {docs.map((doc) => (
            <Card key={doc.id} className="overflow-hidden flex flex-col">
              <Link
                href={`/notes/${doc.id}`}
                className="block bg-slate-100 border-b border-slate-200 aspect-[3/2] overflow-hidden relative"
              >
                {doc.pageCount > 0 ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/notes/${doc.id}/pages/1/image`}
                    alt={`${doc.title} Page 1`}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    No preview
                  </div>
                )}
              </Link>
              <CardContent className="p-4 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="blue">{doc.subject}</Badge>
                    <Badge tone="default">{doc.language}</Badge>
                    <Badge tone="green">{doc.pageCount} pages</Badge>
                  </div>
                  <Link href={`/notes/${doc.id}`}>
                    <h3 className="text-sm font-semibold text-slate-900 hover:text-blue-600 line-clamp-2 mt-1">
                      {doc.title}
                    </h3>
                  </Link>
                  <p className="text-xs text-slate-500">
                    Teacher: {doc.teacherName || "Aaditya"} •{" "}
                    {formatRelativeDate(doc.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <Link href={`/notes/${doc.id}`} className="flex-1">
                    <Button variant="outline" size="sm" className="w-full">
                      <Eye className="h-3.5 w-3.5" /> Preview
                    </Button>
                  </Link>
                  {doc.pdfStoragePath && (
                    <a href={`/api/notes/${doc.id}/pdf`}>
                      <Button variant="primary" size="sm">
                        <Download className="h-3.5 w-3.5" /> PDF
                      </Button>
                    </a>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(doc.id)}
                    aria-label="Delete document"
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
