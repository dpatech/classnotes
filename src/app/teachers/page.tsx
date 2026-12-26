"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Save, Trash2, UserCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { TeacherProfile } from "@/types";

interface TeacherFormState {
  name: string;
  subjectExpertise: string;
  preferredExplanationStyle: string;
  teachingCharacteristics: string;
  preferredNotesFormatting: string;
  typicalTerminology: string;
  profileDescription: string;
}

const EMPTY_FORM: TeacherFormState = {
  name: "",
  subjectExpertise: "",
  preferredExplanationStyle: "",
  teachingCharacteristics: "",
  preferredNotesFormatting: "",
  typicalTerminology: "",
  profileDescription: "",
};

export default function TeachersPage() {
  const [teachers, setTeachers] = useState<TeacherProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<TeacherFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadTeachers() {
    const res = await fetch("/api/teachers");
    if (res.ok) {
      const data = await res.json();
      setTeachers(data.teachers || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/teachers")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setTeachers(data.teachers || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function startNew() {
    setEditingId("new");
    setForm(EMPTY_FORM);
    setError(null);
  }

  function startEdit(t: TeacherProfile) {
    setEditingId(t.id);
    setForm({
      name: t.name,
      subjectExpertise: t.subjectExpertise,
      preferredExplanationStyle: t.preferredExplanationStyle,
      teachingCharacteristics: t.teachingCharacteristics,
      preferredNotesFormatting: t.preferredNotesFormatting,
      typicalTerminology: t.typicalTerminology,
      profileDescription: t.profileDescription,
    });
    setError(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const isNew = editingId === "new";
      const res = await fetch(
        isNew ? "/api/teachers" : `/api/teachers/${editingId}`,
        {
          method: isNew ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save teacher profile");
        return;
      }
      setEditingId(null);
      await loadTeachers();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this teacher profile?")) return;
    const res = await fetch(`/api/teachers/${id}`, { method: "DELETE" });
    if (res.ok) {
      setTeachers((prev) => prev.filter((t) => t.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Teacher Profiles
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Configure administrator-verified teaching preferences, terminology, and
            notes formatting styles without fabricating characteristics.
          </p>
        </div>
        <Button onClick={startNew}>
          <Plus className="h-4 w-4" /> Add Teacher
        </Button>
      </div>

      {editingId && (
        <Card className="border-blue-200">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>
              {editingId === "new" ? "Add Teacher Profile" : "Edit Teacher Profile"}
            </CardTitle>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Teacher Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subject Expertise
                  </label>
                  <input
                    type="text"
                    value={form.subjectExpertise}
                    onChange={(e) =>
                      setForm({ ...form, subjectExpertise: e.target.value })
                    }
                    placeholder="e.g., Mathematics, General Studies, Physics"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Preferred Explanation Style
                  </label>
                  <textarea
                    rows={2}
                    value={form.preferredExplanationStyle}
                    onChange={(e) =>
                      setForm({ ...form, preferredExplanationStyle: e.target.value })
                    }
                    placeholder="e.g., Concept intuition first, followed by formula and worked examples"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Teaching Characteristics
                  </label>
                  <textarea
                    rows={2}
                    value={form.teachingCharacteristics}
                    onChange={(e) =>
                      setForm({ ...form, teachingCharacteristics: e.target.value })
                    }
                    placeholder="Configured by administrator based on real lectures"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Preferred Notes Formatting
                  </label>
                  <textarea
                    rows={2}
                    value={form.preferredNotesFormatting}
                    onChange={(e) =>
                      setForm({ ...form, preferredNotesFormatting: e.target.value })
                    }
                    placeholder="e.g., Highlight exam shortcuts separately, box final formulas"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Typical Terminology
                  </label>
                  <textarea
                    rows={2}
                    value={form.typicalTerminology}
                    onChange={(e) =>
                      setForm({ ...form, typicalTerminology: e.target.value })
                    }
                    placeholder="Domain terms or bilingual terminology conventions"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Profile Description
                </label>
                <textarea
                  rows={2}
                  value={form.profileDescription}
                  onChange={(e) =>
                    setForm({ ...form, profileDescription: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {error && <p className="text-xs text-red-600">{error}</p>}

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingId(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  <Save className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Profile"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="py-12 flex justify-center text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {teachers.map((t) => (
            <Card key={t.id}>
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-slate-900">
                        {t.name}
                      </h3>
                      {t.isDefault && (
                        <Badge tone="blue">
                          <UserCheck className="h-3 w-3" /> Default
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t.subjectExpertise || "Subject expertise not yet configured"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => startEdit(t)}
                    >
                      <Pencil className="h-3.5 w-3.5" /> Configure
                    </Button>
                    {!t.isDefault && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(t.id)}
                        className="text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-600">
                  {t.profileDescription || "No description configured."}
                </p>

                <div className="grid grid-cols-1 gap-1.5 text-xs text-slate-600 border-t border-slate-100 pt-2.5">
                  <div>
                    <span className="font-medium text-slate-700">Explanation style:</span>{" "}
                    {t.preferredExplanationStyle || "Learned dynamically per lecture"}
                  </div>
                  <div>
                    <span className="font-medium text-slate-700">Notes formatting:</span>{" "}
                    {t.preferredNotesFormatting || "Standard structured student notes"}
                  </div>
                  {t.typicalTerminology && (
                    <div>
                      <span className="font-medium text-slate-700">Terminology:</span>{" "}
                      {t.typicalTerminology}
                    </div>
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
