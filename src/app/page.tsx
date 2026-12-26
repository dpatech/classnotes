"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FilePlus2,
  FileText,
  Loader2,
  PlaySquare,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatRelativeDate } from "@/lib/utils";
import type {
  LectureRecord,
  NotesDocumentRecord,
  ProcessingJobRecord,
} from "@/types";

interface DashboardData {
  totalDocuments: number;
  totalLectures: number;
  activeJobsCount: number;
  failedJobsCount: number;
  recentLectures: LectureRecord[];
  recentDocuments: NotesDocumentRecord[];
  recentJobs: ProcessingJobRecord[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((d) => {
        if (active) setData(d);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <Card className="bg-white">
        <CardContent className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-600">
              <Sparkles className="h-3.5 w-3.5" />
              ClassToNotes AI Workspace
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Turn YouTube Lectures into Clean Handwritten Notes
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              Preserves the teacher&apos;s exact explanation sequence, formulas, shortcuts,
              diagrams, and subject-specific structure in Hindi, English, or Hinglish—exported
              as crisp A4 notebook PDFs.
            </p>
          </div>
          <Link href="/create" className="shrink-0">
            <Button size="lg">
              <FilePlus2 className="h-4.5 w-4.5" />
              Create New Notes
            </Button>
          </Link>
        </CardContent>
      </Card>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Total Documents</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {loading ? "—" : data?.totalDocuments ?? 0}
              </p>
            </div>
            <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
              <FileText className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Processed Lectures</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {loading ? "—" : data?.totalLectures ?? 0}
              </p>
            </div>
            <div className="rounded-lg bg-slate-100 p-2.5 text-slate-700">
              <PlaySquare className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Active Processing</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {loading ? "—" : data?.activeJobsCount ?? 0}
              </p>
            </div>
            <div className="rounded-lg bg-amber-50 p-2.5 text-amber-600">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Failed Jobs</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {loading ? "—" : data?.failedJobsCount ?? 0}
              </p>
            </div>
            <div className="rounded-lg bg-red-50 p-2.5 text-red-600">
              <AlertCircle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Generated Notes & Recent Lectures */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent Generated Notes</CardTitle>
            <Link
              href="/notes"
              className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="py-8 flex justify-center text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : !data?.recentDocuments.length ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No notes documents generated yet. Click{" "}
                <Link href="/create" className="text-blue-600 font-medium hover:underline">
                  Create New Notes
                </Link>{" "}
                to start.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recentDocuments.map((doc) => (
                  <Link
                    key={doc.id}
                    href={`/notes/${doc.id}`}
                    className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {doc.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {doc.subject} • {doc.language} • {doc.pageCount} page(s)
                      </p>
                    </div>
                    <Badge tone={doc.status === "completed" ? "green" : "amber"}>
                      {doc.status}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent Lectures &amp; Processing Status</CardTitle>
            <Link
              href="/history"
              className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
            >
              History <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="py-8 flex justify-center text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : !data?.recentJobs.length ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No lecture processing jobs yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recentJobs.map((job) => (
                  <Link
                    key={job.id}
                    href={`/jobs/${job.id}`}
                    className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {job.lectureTitle || "Lecture Job"}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Stage: {job.currentStage.replace(/_/g, " ")} •{" "}
                        {formatRelativeDate(job.createdAt)}
                      </p>
                    </div>
                    {job.status === "completed" ? (
                      <Badge tone="green">
                        <CheckCircle2 className="h-3 w-3" /> Completed
                      </Badge>
                    ) : job.status === "failed" ? (
                      <Badge tone="red">
                        <AlertCircle className="h-3 w-3" /> Failed
                      </Badge>
                    ) : (
                      <Badge tone="blue">
                        <Loader2 className="h-3 w-3 animate-spin" /> {job.status}
                      </Badge>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
