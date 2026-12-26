"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatRelativeDate } from "@/lib/utils";
import type { ProcessingJobRecord } from "@/types";

export default function ProcessingHistoryPage() {
  const [jobs, setJobs] = useState<ProcessingJobRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  async function refreshJobs() {
    const res = await fetch("/api/jobs");
    if (res.ok) {
      const data = await res.json();
      setJobs(data.jobs || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    const poll = async () => {
      const res = await fetch("/api/jobs");
      if (res.ok && active) {
        const data = await res.json();
        setJobs(data.jobs || []);
      }
      if (active) setLoading(false);
    };
    void poll();
    const timer = setInterval(poll, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  async function handleRetry(id: string) {
    setRetryingId(id);
    try {
      await fetch(`/api/jobs/${id}/retry`, { method: "POST" });
      await refreshJobs();
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Processing History
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Monitor active background jobs, inspect stage failures, and retry failed tasks.
        </p>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : jobs.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-slate-500">
            No processing jobs recorded yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => (
            <Card key={job.id}>
              <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {job.lectureTitle || "Lecture Job"}
                    </span>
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
                    {job.retryCount > 0 && (
                      <Badge tone="amber">Retries: {job.retryCount}</Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Stage: {job.currentStage.replace(/_/g, " ")} • Created{" "}
                    {formatRelativeDate(job.createdAt)}
                  </p>
                  {job.errorMessage && (
                    <p className="text-xs text-red-700 mt-1">
                      <strong>{job.errorCode || "Error"}:</strong> {job.errorMessage}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link href={`/jobs/${job.id}`}>
                    <Button variant="outline" size="sm">
                      Stage Details
                    </Button>
                  </Link>
                  {job.status === "completed" && job.documentId && (
                    <Link href={`/notes/${job.documentId}`}>
                      <Button size="sm">
                        Open Notes <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  )}
                  {job.status === "failed" && (
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={retryingId === job.id}
                      onClick={() => handleRetry(job.id)}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          retryingId === job.id ? "animate-spin" : ""
                        }`}
                      />
                      Retry
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
