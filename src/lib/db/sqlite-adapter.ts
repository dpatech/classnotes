import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import {
  DEFAULT_LOCAL_USER_ID,
  DEFAULT_TEACHER_AADITYA_ID,
  getDataDir,
  getProcessingLimits,
} from "@/lib/config";
import type {
  ApplicationSettings,
  LectureAnalysisRecord,
  LectureRecord,
  LectureTranscriptRecord,
  NotesDocumentRecord,
  NotesPageRecord,
  ProcessingJobRecord,
  TeacherProfile,
  UserRecord,
} from "@/types";
import type {
  DashboardSummary,
  DatabaseRepository,
  GeneratedAssetRecord,
} from "./types";

function nowIso(): string {
  return new Date().toISOString();
}

function defaultSettings(): ApplicationSettings {
  const limits = getProcessingLimits();
  return {
    defaultLanguage: "Hindi",
    defaultDensity: "detailed",
    defaultHandwritingStyle: "clean_student",
    llmProvider:
      (process.env.AI_LLM_PROVIDER as ApplicationSettings["llmProvider"]) || "gemini",
    llmModel: process.env.GEMINI_MODEL || process.env.OPENAI_MODEL || "gemini-3.5-flash",
    llmBaseUrl: process.env.LLM_BASE_URL || "",
    sttProvider:
      (process.env.AI_STT_PROVIDER as ApplicationSettings["sttProvider"]) || "openai",
    visionProvider:
      (process.env.AI_VISION_PROVIDER as ApplicationSettings["visionProvider"]) || "gemini",
    imageProvider:
      (process.env.AI_IMAGE_PROVIDER as ApplicationSettings["imageProvider"]) || "none",
    maxVideoDurationSeconds: limits.maxVideoDurationSeconds,
    maxUploadSizeMb: limits.maxUploadSizeMb,
    maxProcessingTimeSeconds: limits.maxProcessingTimeSeconds,
    maxAiOutputTokens: limits.maxAiOutputTokens,
  };
}

export class SqliteDatabaseRepository implements DatabaseRepository {
  readonly mode = "sqlite" as const;
  private db: DatabaseSync;

  constructor(dbPath?: string) {
    const dir = getDataDir();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const targetPath = dbPath || path.join(dir, "classtonotes.db");
    this.db = new DatabaseSync(targetPath);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.initSchema();
  }

  close() {
    this.db.close();
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        full_name TEXT NOT NULL DEFAULT 'Student User',
        role TEXT NOT NULL DEFAULT 'user',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS teacher_profiles (
        id TEXT PRIMARY KEY,
        owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        subject_expertise TEXT NOT NULL DEFAULT '',
        preferred_explanation_style TEXT NOT NULL DEFAULT '',
        teaching_characteristics TEXT NOT NULL DEFAULT '',
        preferred_notes_formatting TEXT NOT NULL DEFAULT '',
        typical_terminology TEXT NOT NULL DEFAULT '',
        profile_description TEXT NOT NULL DEFAULT '',
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_teacher_profiles_owner ON teacher_profiles(owner_id);

      CREATE TABLE IF NOT EXISTS lectures (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        youtube_url TEXT,
        video_id TEXT,
        title TEXT NOT NULL,
        channel_name TEXT,
        thumbnail_url TEXT,
        duration_seconds INTEGER,
        source_type TEXT NOT NULL DEFAULT 'youtube',
        status TEXT NOT NULL DEFAULT 'pending',
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_lectures_owner ON lectures(owner_id);
      CREATE INDEX IF NOT EXISTS idx_lectures_video_id ON lectures(video_id);

      CREATE TABLE IF NOT EXISTS lecture_transcripts (
        id TEXT PRIMARY KEY,
        lecture_id TEXT NOT NULL REFERENCES lectures(id) ON DELETE CASCADE,
        source TEXT NOT NULL,
        language TEXT NOT NULL DEFAULT 'en',
        raw_text TEXT NOT NULL,
        segments_json TEXT NOT NULL DEFAULT '[]',
        visual_frames_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_lecture_transcripts_lecture ON lecture_transcripts(lecture_id);

      CREATE TABLE IF NOT EXISTS lecture_analysis (
        id TEXT PRIMARY KEY,
        lecture_id TEXT NOT NULL REFERENCES lectures(id) ON DELETE CASCADE,
        teacher_profile_id TEXT REFERENCES teacher_profiles(id) ON DELETE SET NULL,
        detected_subject TEXT NOT NULL DEFAULT 'General Studies',
        teaching_sequence_json TEXT NOT NULL DEFAULT '[]',
        structured_json TEXT NOT NULL DEFAULT '{}',
        model_provider TEXT NOT NULL DEFAULT '',
        model_name TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_lecture_analysis_lecture ON lecture_analysis(lecture_id);

      CREATE TABLE IF NOT EXISTS notes_documents (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        lecture_id TEXT NOT NULL REFERENCES lectures(id) ON DELETE CASCADE,
        lecture_analysis_id TEXT REFERENCES lecture_analysis(id) ON DELETE SET NULL,
        teacher_profile_id TEXT REFERENCES teacher_profiles(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        subject TEXT NOT NULL DEFAULT 'General Studies',
        language TEXT NOT NULL DEFAULT 'Hindi',
        density TEXT NOT NULL DEFAULT 'detailed',
        handwriting_style TEXT NOT NULL DEFAULT 'clean_student',
        options_json TEXT NOT NULL DEFAULT '{}',
        page_count INTEGER NOT NULL DEFAULT 0,
        pdf_storage_path TEXT,
        processing_summary TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_notes_documents_owner ON notes_documents(owner_id);

      CREATE TABLE IF NOT EXISTS notes_pages (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES notes_documents(id) ON DELETE CASCADE,
        page_number INTEGER NOT NULL,
        section_label TEXT NOT NULL DEFAULT '',
        html_content TEXT NOT NULL,
        blocks_json TEXT NOT NULL DEFAULT '[]',
        image_storage_path TEXT,
        width_px INTEGER NOT NULL DEFAULT 794,
        height_px INTEGER NOT NULL DEFAULT 1123,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(document_id, page_number)
      );
      CREATE INDEX IF NOT EXISTS idx_notes_pages_document ON notes_pages(document_id);

      CREATE TABLE IF NOT EXISTS processing_jobs (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        lecture_id TEXT NOT NULL REFERENCES lectures(id) ON DELETE CASCADE,
        document_id TEXT REFERENCES notes_documents(id) ON DELETE SET NULL,
        current_stage TEXT NOT NULL DEFAULT 'validating_video',
        stages_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'pending',
        error_code TEXT,
        error_message TEXT,
        recovery_suggestion TEXT,
        payload_json TEXT NOT NULL DEFAULT '{}',
        retry_count INTEGER NOT NULL DEFAULT 0,
        started_at TEXT,
        completed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_processing_jobs_owner ON processing_jobs(owner_id);

      CREATE TABLE IF NOT EXISTS generated_assets (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        document_id TEXT REFERENCES notes_documents(id) ON DELETE CASCADE,
        page_id TEXT REFERENCES notes_pages(id) ON DELETE CASCADE,
        asset_type TEXT NOT NULL,
        storage_path TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        byte_size INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_generated_assets_document ON generated_assets(document_id);

      CREATE TABLE IF NOT EXISTS application_settings (
        id TEXT PRIMARY KEY,
        owner_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        settings_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    const ts = nowIso();
    this.db
      .prepare(
        `INSERT OR IGNORE INTO users (id, email, full_name, role, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        DEFAULT_LOCAL_USER_ID,
        "workspace@classtonotes.local",
        "Workspace Administrator",
        "admin",
        ts,
        ts
      );

    this.db
      .prepare(
        `INSERT OR IGNORE INTO teacher_profiles (
          id, owner_id, name, subject_expertise, preferred_explanation_style,
          teaching_characteristics, preferred_notes_formatting, typical_terminology,
          profile_description, is_default, created_at, updated_at
        ) VALUES (?, NULL, ?, '', '', '', '', '', ?, 1, ?, ?)`
      )
      .run(
        DEFAULT_TEACHER_AADITYA_ID,
        "Aaditya",
        "Default teacher profile. Configure subject expertise, explanation style, and formatting preferences in Teachers settings.",
        ts,
        ts
      );
  }

  private mapUser(row: Record<string, unknown>): UserRecord {
    return {
      id: String(row.id),
      email: String(row.email),
      fullName: String(row.full_name),
      role: row.role === "admin" ? "admin" : "user",
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapTeacher(row: Record<string, unknown>): TeacherProfile {
    return {
      id: String(row.id),
      ownerId: row.owner_id ? String(row.owner_id) : null,
      name: String(row.name),
      subjectExpertise: String(row.subject_expertise || ""),
      preferredExplanationStyle: String(row.preferred_explanation_style || ""),
      teachingCharacteristics: String(row.teaching_characteristics || ""),
      preferredNotesFormatting: String(row.preferred_notes_formatting || ""),
      typicalTerminology: String(row.typical_terminology || ""),
      profileDescription: String(row.profile_description || ""),
      isDefault: Boolean(row.is_default),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapLecture(row: Record<string, unknown>): LectureRecord {
    return {
      id: String(row.id),
      ownerId: String(row.owner_id),
      youtubeUrl: row.youtube_url ? String(row.youtube_url) : null,
      videoId: row.video_id ? String(row.video_id) : null,
      title: String(row.title),
      channelName: row.channel_name ? String(row.channel_name) : null,
      thumbnailUrl: row.thumbnail_url ? String(row.thumbnail_url) : null,
      durationSeconds:
        row.duration_seconds !== null && row.duration_seconds !== undefined
          ? Number(row.duration_seconds)
          : null,
      sourceType: row.source_type as LectureRecord["sourceType"],
      status: String(row.status),
      metadataJson: JSON.parse(String(row.metadata_json || "{}")),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapTranscript(row: Record<string, unknown>): LectureTranscriptRecord {
    return {
      id: String(row.id),
      lectureId: String(row.lecture_id),
      source: row.source as LectureTranscriptRecord["source"],
      language: String(row.language),
      rawText: String(row.raw_text),
      segments: JSON.parse(String(row.segments_json || "[]")),
      visualFrames: JSON.parse(String(row.visual_frames_json || "[]")),
      createdAt: String(row.created_at),
    };
  }

  private mapAnalysis(row: Record<string, unknown>): LectureAnalysisRecord {
    return {
      id: String(row.id),
      lectureId: String(row.lecture_id),
      teacherProfileId: row.teacher_profile_id ? String(row.teacher_profile_id) : null,
      detectedSubject: String(row.detected_subject),
      teachingSequence: JSON.parse(String(row.teaching_sequence_json || "[]")),
      structuredJson: JSON.parse(String(row.structured_json || "{}")),
      modelProvider: String(row.model_provider || ""),
      modelName: String(row.model_name || ""),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapDocument(row: Record<string, unknown>): NotesDocumentRecord {
    return {
      id: String(row.id),
      ownerId: String(row.owner_id),
      lectureId: String(row.lecture_id),
      lectureAnalysisId: row.lecture_analysis_id ? String(row.lecture_analysis_id) : null,
      teacherProfileId: row.teacher_profile_id ? String(row.teacher_profile_id) : null,
      teacherName: row.teacher_name ? String(row.teacher_name) : undefined,
      title: String(row.title),
      subject: String(row.subject),
      language: String(row.language),
      density: row.density as NotesDocumentRecord["density"],
      handwritingStyle: row.handwriting_style as NotesDocumentRecord["handwritingStyle"],
      options: JSON.parse(String(row.options_json || "{}")),
      pageCount: Number(row.page_count || 0),
      pdfStoragePath: row.pdf_storage_path ? String(row.pdf_storage_path) : null,
      processingSummary: String(row.processing_summary || ""),
      status: row.status as NotesDocumentRecord["status"],
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapPage(row: Record<string, unknown>): NotesPageRecord {
    return {
      id: String(row.id),
      documentId: String(row.document_id),
      pageNumber: Number(row.page_number),
      sectionLabel: String(row.section_label || ""),
      htmlContent: String(row.html_content),
      blocks: JSON.parse(String(row.blocks_json || "[]")),
      imageStoragePath: row.image_storage_path ? String(row.image_storage_path) : null,
      widthPx: Number(row.width_px || 794),
      heightPx: Number(row.height_px || 1123),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapJob(row: Record<string, unknown>): ProcessingJobRecord {
    return {
      id: String(row.id),
      ownerId: String(row.owner_id),
      lectureId: String(row.lecture_id),
      documentId: row.document_id ? String(row.document_id) : null,
      lectureTitle: row.lecture_title ? String(row.lecture_title) : undefined,
      currentStage: row.current_stage as ProcessingJobRecord["currentStage"],
      stages: JSON.parse(String(row.stages_json || "[]")),
      status: row.status as ProcessingJobRecord["status"],
      errorCode: row.error_code ? String(row.error_code) : null,
      errorMessage: row.error_message ? String(row.error_message) : null,
      recoverySuggestion: row.recovery_suggestion ? String(row.recovery_suggestion) : null,
      payload: JSON.parse(String(row.payload_json || "{}")),
      retryCount: Number(row.retry_count || 0),
      startedAt: row.started_at ? String(row.started_at) : null,
      completedAt: row.completed_at ? String(row.completed_at) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapAsset(row: Record<string, unknown>): GeneratedAssetRecord {
    return {
      id: String(row.id),
      ownerId: String(row.owner_id),
      documentId: row.document_id ? String(row.document_id) : null,
      pageId: row.page_id ? String(row.page_id) : null,
      assetType: row.asset_type as GeneratedAssetRecord["assetType"],
      storagePath: String(row.storage_path),
      mimeType: String(row.mime_type),
      byteSize: Number(row.byte_size || 0),
      createdAt: String(row.created_at),
    };
  }

  async getOrCreateDefaultUser(): Promise<UserRecord> {
    const row = this.db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(DEFAULT_LOCAL_USER_ID) as Record<string, unknown> | undefined;
    if (row) return this.mapUser(row);
    const ts = nowIso();
    this.db
      .prepare(
        "INSERT INTO users (id, email, full_name, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run(
        DEFAULT_LOCAL_USER_ID,
        "workspace@classtonotes.local",
        "Workspace Administrator",
        "admin",
        ts,
        ts
      );
    return this.getUserById(DEFAULT_LOCAL_USER_ID) as Promise<UserRecord>;
  }

  async getUserById(id: string): Promise<UserRecord | null> {
    const row = this.db.prepare("SELECT * FROM users WHERE id = ?").get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapUser(row) : null;
  }

  async upsertUser(
    user: Partial<UserRecord> & { id: string; email: string }
  ): Promise<UserRecord> {
    const ts = nowIso();
    const existing = await this.getUserById(user.id);
    if (existing) {
      this.db
        .prepare(
          "UPDATE users SET email = ?, full_name = ?, role = ?, updated_at = ? WHERE id = ?"
        )
        .run(
          user.email,
          user.fullName ?? existing.fullName,
          user.role ?? existing.role,
          ts,
          user.id
        );
    } else {
      this.db
        .prepare(
          "INSERT INTO users (id, email, full_name, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
        )
        .run(
          user.id,
          user.email,
          user.fullName || "Student User",
          user.role || "user",
          ts,
          ts
        );
    }
    return (await this.getUserById(user.id))!;
  }

  async listTeacherProfiles(ownerId: string): Promise<TeacherProfile[]> {
    const rows = this.db
      .prepare(
        "SELECT * FROM teacher_profiles WHERE owner_id = ? OR owner_id IS NULL ORDER BY is_default DESC, created_at ASC"
      )
      .all(ownerId) as Record<string, unknown>[];
    return rows.map((r) => this.mapTeacher(r));
  }

  async getTeacherProfile(id: string, ownerId: string): Promise<TeacherProfile | null> {
    const row = this.db
      .prepare(
        "SELECT * FROM teacher_profiles WHERE id = ? AND (owner_id = ? OR owner_id IS NULL)"
      )
      .get(id, ownerId) as Record<string, unknown> | undefined;
    return row ? this.mapTeacher(row) : null;
  }

  async createTeacherProfile(
    ownerId: string,
    input: Omit<TeacherProfile, "id" | "ownerId" | "createdAt" | "updatedAt">
  ): Promise<TeacherProfile> {
    const id = crypto.randomUUID();
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO teacher_profiles (
          id, owner_id, name, subject_expertise, preferred_explanation_style,
          teaching_characteristics, preferred_notes_formatting, typical_terminology,
          profile_description, is_default, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        ownerId,
        input.name,
        input.subjectExpertise || "",
        input.preferredExplanationStyle || "",
        input.teachingCharacteristics || "",
        input.preferredNotesFormatting || "",
        input.typicalTerminology || "",
        input.profileDescription || "",
        input.isDefault ? 1 : 0,
        ts,
        ts
      );
    return (await this.getTeacherProfile(id, ownerId))!;
  }

  async updateTeacherProfile(
    id: string,
    ownerId: string,
    patch: Partial<Omit<TeacherProfile, "id" | "ownerId" | "createdAt" | "updatedAt">>
  ): Promise<TeacherProfile | null> {
    const existing = await this.getTeacherProfile(id, ownerId);
    if (!existing) return null;
    const ts = nowIso();
    this.db
      .prepare(
        `UPDATE teacher_profiles SET
          name = ?, subject_expertise = ?, preferred_explanation_style = ?,
          teaching_characteristics = ?, preferred_notes_formatting = ?,
          typical_terminology = ?, profile_description = ?, is_default = ?, updated_at = ?
         WHERE id = ? AND (owner_id = ? OR owner_id IS NULL)`
      )
      .run(
        patch.name ?? existing.name,
        patch.subjectExpertise ?? existing.subjectExpertise,
        patch.preferredExplanationStyle ?? existing.preferredExplanationStyle,
        patch.teachingCharacteristics ?? existing.teachingCharacteristics,
        patch.preferredNotesFormatting ?? existing.preferredNotesFormatting,
        patch.typicalTerminology ?? existing.typicalTerminology,
        patch.profileDescription ?? existing.profileDescription,
        patch.isDefault !== undefined ? (patch.isDefault ? 1 : 0) : existing.isDefault ? 1 : 0,
        ts,
        id,
        ownerId
      );
    return this.getTeacherProfile(id, ownerId);
  }

  async deleteTeacherProfile(id: string, ownerId: string): Promise<boolean> {
    const existing = await this.getTeacherProfile(id, ownerId);
    if (!existing || existing.isDefault) return false;
    const res = this.db
      .prepare("DELETE FROM teacher_profiles WHERE id = ? AND owner_id = ?")
      .run(id, ownerId);
    return res.changes > 0;
  }

  async createLecture(
    input: Omit<LectureRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<LectureRecord> {
    const id = crypto.randomUUID();
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO lectures (
          id, owner_id, youtube_url, video_id, title, channel_name, thumbnail_url,
          duration_seconds, source_type, status, metadata_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.ownerId,
        input.youtubeUrl,
        input.videoId,
        input.title,
        input.channelName,
        input.thumbnailUrl,
        input.durationSeconds,
        input.sourceType,
        input.status,
        JSON.stringify(input.metadataJson || {}),
        ts,
        ts
      );
    return (await this.getLecture(id, input.ownerId))!;
  }

  async getLecture(id: string, ownerId: string): Promise<LectureRecord | null> {
    const row = this.db
      .prepare("SELECT * FROM lectures WHERE id = ? AND owner_id = ?")
      .get(id, ownerId) as Record<string, unknown> | undefined;
    return row ? this.mapLecture(row) : null;
  }

  async listLectures(ownerId: string, limit = 50): Promise<LectureRecord[]> {
    const rows = this.db
      .prepare("SELECT * FROM lectures WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?")
      .all(ownerId, limit) as Record<string, unknown>[];
    return rows.map((r) => this.mapLecture(r));
  }

  async updateLecture(
    id: string,
    ownerId: string,
    patch: Partial<Omit<LectureRecord, "id" | "ownerId" | "createdAt" | "updatedAt">>
  ): Promise<LectureRecord | null> {
    const existing = await this.getLecture(id, ownerId);
    if (!existing) return null;
    const ts = nowIso();
    this.db
      .prepare(
        `UPDATE lectures SET
          title = ?, channel_name = ?, thumbnail_url = ?, duration_seconds = ?,
          status = ?, metadata_json = ?, updated_at = ?
         WHERE id = ? AND owner_id = ?`
      )
      .run(
        patch.title ?? existing.title,
        patch.channelName !== undefined ? patch.channelName : existing.channelName,
        patch.thumbnailUrl !== undefined ? patch.thumbnailUrl : existing.thumbnailUrl,
        patch.durationSeconds !== undefined ? patch.durationSeconds : existing.durationSeconds,
        patch.status ?? existing.status,
        JSON.stringify(patch.metadataJson ?? existing.metadataJson),
        ts,
        id,
        ownerId
      );
    return this.getLecture(id, ownerId);
  }

  async saveLectureTranscript(
    input: Omit<LectureTranscriptRecord, "id" | "createdAt">
  ): Promise<LectureTranscriptRecord> {
    const id = crypto.randomUUID();
    const ts = nowIso();
    this.db.prepare("DELETE FROM lecture_transcripts WHERE lecture_id = ?").run(input.lectureId);
    this.db
      .prepare(
        `INSERT INTO lecture_transcripts (
          id, lecture_id, source, language, raw_text, segments_json, visual_frames_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.lectureId,
        input.source,
        input.language,
        input.rawText,
        JSON.stringify(input.segments || []),
        JSON.stringify(input.visualFrames || []),
        ts
      );
    return (await this.getTranscriptByLectureId(input.lectureId))!;
  }

  async getTranscriptByLectureId(
    lectureId: string
  ): Promise<LectureTranscriptRecord | null> {
    const row = this.db
      .prepare("SELECT * FROM lecture_transcripts WHERE lecture_id = ? ORDER BY created_at DESC LIMIT 1")
      .get(lectureId) as Record<string, unknown> | undefined;
    return row ? this.mapTranscript(row) : null;
  }

  async saveLectureAnalysis(
    input: Omit<LectureAnalysisRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<LectureAnalysisRecord> {
    const id = crypto.randomUUID();
    const ts = nowIso();
    this.db.prepare("DELETE FROM lecture_analysis WHERE lecture_id = ?").run(input.lectureId);
    this.db
      .prepare(
        `INSERT INTO lecture_analysis (
          id, lecture_id, teacher_profile_id, detected_subject, teaching_sequence_json,
          structured_json, model_provider, model_name, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.lectureId,
        input.teacherProfileId,
        input.detectedSubject,
        JSON.stringify(input.teachingSequence || []),
        JSON.stringify(input.structuredJson),
        input.modelProvider,
        input.modelName,
        ts,
        ts
      );
    return (await this.getAnalysisById(id))!;
  }

  async getAnalysisByLectureId(
    lectureId: string
  ): Promise<LectureAnalysisRecord | null> {
    const row = this.db
      .prepare("SELECT * FROM lecture_analysis WHERE lecture_id = ? ORDER BY created_at DESC LIMIT 1")
      .get(lectureId) as Record<string, unknown> | undefined;
    return row ? this.mapAnalysis(row) : null;
  }

  async getAnalysisById(id: string): Promise<LectureAnalysisRecord | null> {
    const row = this.db
      .prepare("SELECT * FROM lecture_analysis WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapAnalysis(row) : null;
  }

  async createNotesDocument(
    input: Omit<NotesDocumentRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<NotesDocumentRecord> {
    const id = crypto.randomUUID();
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO notes_documents (
          id, owner_id, lecture_id, lecture_analysis_id, teacher_profile_id,
          title, subject, language, density, handwriting_style, options_json,
          page_count, pdf_storage_path, processing_summary, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.ownerId,
        input.lectureId,
        input.lectureAnalysisId,
        input.teacherProfileId,
        input.title,
        input.subject,
        input.language,
        input.density,
        input.handwritingStyle,
        JSON.stringify(input.options || {}),
        input.pageCount || 0,
        input.pdfStoragePath,
        input.processingSummary || "",
        input.status,
        ts,
        ts
      );
    return (await this.getNotesDocument(id, input.ownerId))!;
  }

  async getNotesDocument(id: string, ownerId: string): Promise<NotesDocumentRecord | null> {
    const row = this.db
      .prepare(
        `SELECT d.*, t.name as teacher_name
         FROM notes_documents d
         LEFT JOIN teacher_profiles t ON t.id = d.teacher_profile_id
         WHERE d.id = ? AND d.owner_id = ?`
      )
      .get(id, ownerId) as Record<string, unknown> | undefined;
    return row ? this.mapDocument(row) : null;
  }

  async listNotesDocuments(ownerId: string, limit = 50): Promise<NotesDocumentRecord[]> {
    const rows = this.db
      .prepare(
        `SELECT d.*, t.name as teacher_name
         FROM notes_documents d
         LEFT JOIN teacher_profiles t ON t.id = d.teacher_profile_id
         WHERE d.owner_id = ?
         ORDER BY d.created_at DESC
         LIMIT ?`
      )
      .all(ownerId, limit) as Record<string, unknown>[];
    return rows.map((r) => this.mapDocument(r));
  }

  async updateNotesDocument(
    id: string,
    ownerId: string,
    patch: Partial<Omit<NotesDocumentRecord, "id" | "ownerId" | "createdAt" | "updatedAt">>
  ): Promise<NotesDocumentRecord | null> {
    const existing = await this.getNotesDocument(id, ownerId);
    if (!existing) return null;
    const ts = nowIso();
    this.db
      .prepare(
        `UPDATE notes_documents SET
          lecture_analysis_id = ?, title = ?, subject = ?, language = ?,
          density = ?, handwriting_style = ?, options_json = ?,
          page_count = ?, pdf_storage_path = ?, processing_summary = ?,
          status = ?, updated_at = ?
         WHERE id = ? AND owner_id = ?`
      )
      .run(
        patch.lectureAnalysisId !== undefined
          ? patch.lectureAnalysisId
          : existing.lectureAnalysisId,
        patch.title ?? existing.title,
        patch.subject ?? existing.subject,
        patch.language ?? existing.language,
        patch.density ?? existing.density,
        patch.handwritingStyle ?? existing.handwritingStyle,
        JSON.stringify(patch.options ?? existing.options),
        patch.pageCount !== undefined ? patch.pageCount : existing.pageCount,
        patch.pdfStoragePath !== undefined
          ? patch.pdfStoragePath
          : existing.pdfStoragePath,
        patch.processingSummary ?? existing.processingSummary,
        patch.status ?? existing.status,
        ts,
        id,
        ownerId
      );
    return this.getNotesDocument(id, ownerId);
  }

  async deleteNotesDocument(id: string, ownerId: string): Promise<boolean> {
    const res = this.db
      .prepare("DELETE FROM notes_documents WHERE id = ? AND owner_id = ?")
      .run(id, ownerId);
    return res.changes > 0;
  }

  async replaceDocumentPages(
    documentId: string,
    pages: Array<Omit<NotesPageRecord, "id" | "createdAt" | "updatedAt">>
  ): Promise<NotesPageRecord[]> {
    const ts = nowIso();
    this.db.prepare("DELETE FROM notes_pages WHERE document_id = ?").run(documentId);
    const stmt = this.db.prepare(
      `INSERT INTO notes_pages (
        id, document_id, page_number, section_label, html_content, blocks_json,
        image_storage_path, width_px, height_px, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const p of pages) {
      stmt.run(
        crypto.randomUUID(),
        documentId,
        p.pageNumber,
        p.sectionLabel || "",
        p.htmlContent,
        JSON.stringify(p.blocks || []),
        p.imageStoragePath,
        p.widthPx || 794,
        p.heightPx || 1123,
        ts,
        ts
      );
    }
    return this.getDocumentPages(documentId);
  }

  async upsertSinglePage(
    documentId: string,
    page: Omit<NotesPageRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<NotesPageRecord> {
    const ts = nowIso();
    const existing = await this.getPageByNumber(documentId, page.pageNumber);
    if (existing) {
      this.db
        .prepare(
          `UPDATE notes_pages SET
            section_label = ?, html_content = ?, blocks_json = ?,
            image_storage_path = ?, width_px = ?, height_px = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          page.sectionLabel || "",
          page.htmlContent,
          JSON.stringify(page.blocks || []),
          page.imageStoragePath,
          page.widthPx || 794,
          page.heightPx || 1123,
          ts,
          existing.id
        );
    } else {
      this.db
        .prepare(
          `INSERT INTO notes_pages (
            id, document_id, page_number, section_label, html_content, blocks_json,
            image_storage_path, width_px, height_px, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          crypto.randomUUID(),
          documentId,
          page.pageNumber,
          page.sectionLabel || "",
          page.htmlContent,
          JSON.stringify(page.blocks || []),
          page.imageStoragePath,
          page.widthPx || 794,
          page.heightPx || 1123,
          ts,
          ts
        );
    }
    return (await this.getPageByNumber(documentId, page.pageNumber))!;
  }

  async getDocumentPages(documentId: string): Promise<NotesPageRecord[]> {
    const rows = this.db
      .prepare("SELECT * FROM notes_pages WHERE document_id = ? ORDER BY page_number ASC")
      .all(documentId) as Record<string, unknown>[];
    return rows.map((r) => this.mapPage(r));
  }

  async getPageByNumber(
    documentId: string,
    pageNumber: number
  ): Promise<NotesPageRecord | null> {
    const row = this.db
      .prepare("SELECT * FROM notes_pages WHERE document_id = ? AND page_number = ?")
      .get(documentId, pageNumber) as Record<string, unknown> | undefined;
    return row ? this.mapPage(row) : null;
  }

  async createProcessingJob(
    input: Omit<ProcessingJobRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<ProcessingJobRecord> {
    const id = crypto.randomUUID();
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO processing_jobs (
          id, owner_id, lecture_id, document_id, current_stage, stages_json, status,
          error_code, error_message, recovery_suggestion, payload_json, retry_count,
          started_at, completed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.ownerId,
        input.lectureId,
        input.documentId,
        input.currentStage,
        JSON.stringify(input.stages || []),
        input.status,
        input.errorCode,
        input.errorMessage,
        input.recoverySuggestion,
        JSON.stringify(input.payload || {}),
        input.retryCount || 0,
        input.startedAt,
        input.completedAt,
        ts,
        ts
      );
    return (await this.getProcessingJob(id, input.ownerId))!;
  }

  async getProcessingJob(id: string, ownerId: string): Promise<ProcessingJobRecord | null> {
    const row = this.db
      .prepare(
        `SELECT j.*, l.title as lecture_title
         FROM processing_jobs j
         LEFT JOIN lectures l ON l.id = j.lecture_id
         WHERE j.id = ? AND j.owner_id = ?`
      )
      .get(id, ownerId) as Record<string, unknown> | undefined;
    return row ? this.mapJob(row) : null;
  }

  async listProcessingJobs(ownerId: string, limit = 50): Promise<ProcessingJobRecord[]> {
    const rows = this.db
      .prepare(
        `SELECT j.*, l.title as lecture_title
         FROM processing_jobs j
         LEFT JOIN lectures l ON l.id = j.lecture_id
         WHERE j.owner_id = ?
         ORDER BY j.created_at DESC
         LIMIT ?`
      )
      .all(ownerId, limit) as Record<string, unknown>[];
    return rows.map((r) => this.mapJob(r));
  }

  async updateProcessingJob(
    id: string,
    patch: Partial<Omit<ProcessingJobRecord, "id" | "ownerId" | "createdAt" | "updatedAt">>
  ): Promise<ProcessingJobRecord | null> {
    const row = this.db.prepare("SELECT * FROM processing_jobs WHERE id = ?").get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return null;
    const existing = this.mapJob(row);
    const ts = nowIso();
    this.db
      .prepare(
        `UPDATE processing_jobs SET
          document_id = ?, current_stage = ?, stages_json = ?, status = ?,
          error_code = ?, error_message = ?, recovery_suggestion = ?, payload_json = ?,
          retry_count = ?, started_at = ?, completed_at = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        patch.documentId !== undefined ? patch.documentId : existing.documentId,
        patch.currentStage ?? existing.currentStage,
        JSON.stringify(patch.stages ?? existing.stages),
        patch.status ?? existing.status,
        patch.errorCode !== undefined ? patch.errorCode : existing.errorCode,
        patch.errorMessage !== undefined ? patch.errorMessage : existing.errorMessage,
        patch.recoverySuggestion !== undefined
          ? patch.recoverySuggestion
          : existing.recoverySuggestion,
        JSON.stringify(patch.payload ?? existing.payload),
        patch.retryCount !== undefined ? patch.retryCount : existing.retryCount,
        patch.startedAt !== undefined ? patch.startedAt : existing.startedAt,
        patch.completedAt !== undefined ? patch.completedAt : existing.completedAt,
        ts,
        id
      );
    return this.getProcessingJob(id, existing.ownerId);
  }

  async recordAsset(
    input: Omit<GeneratedAssetRecord, "id" | "createdAt">
  ): Promise<GeneratedAssetRecord> {
    const id = crypto.randomUUID();
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO generated_assets (
          id, owner_id, document_id, page_id, asset_type, storage_path, mime_type, byte_size, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.ownerId,
        input.documentId,
        input.pageId,
        input.assetType,
        input.storagePath,
        input.mimeType,
        input.byteSize,
        ts
      );
    const row = this.db.prepare("SELECT * FROM generated_assets WHERE id = ?").get(id) as Record<
      string,
      unknown
    >;
    return this.mapAsset(row);
  }

  async listAssetsByDocument(
    documentId: string,
    ownerId: string
  ): Promise<GeneratedAssetRecord[]> {
    const rows = this.db
      .prepare("SELECT * FROM generated_assets WHERE document_id = ? AND owner_id = ?")
      .all(documentId, ownerId) as Record<string, unknown>[];
    return rows.map((r) => this.mapAsset(r));
  }

  async deleteAssetsByDocument(documentId: string, ownerId: string): Promise<void> {
    this.db
      .prepare("DELETE FROM generated_assets WHERE document_id = ? AND owner_id = ?")
      .run(documentId, ownerId);
  }

  async getApplicationSettings(ownerId: string): Promise<ApplicationSettings> {
    const row = this.db
      .prepare("SELECT settings_json FROM application_settings WHERE owner_id = ?")
      .get(ownerId) as { settings_json: string } | undefined;
    const base = defaultSettings();
    if (!row) return base;
    return {
      ...base,
      ...JSON.parse(row.settings_json || "{}"),
    };
  }

  async saveApplicationSettings(
    ownerId: string,
    settings: ApplicationSettings
  ): Promise<ApplicationSettings> {
    const ts = nowIso();
    const existing = this.db
      .prepare("SELECT id FROM application_settings WHERE owner_id = ?")
      .get(ownerId) as { id: string } | undefined;
    const json = JSON.stringify(settings);
    if (existing) {
      this.db
        .prepare("UPDATE application_settings SET settings_json = ?, updated_at = ? WHERE owner_id = ?")
        .run(json, ts, ownerId);
    } else {
      this.db
        .prepare(
          "INSERT INTO application_settings (id, owner_id, settings_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
        )
        .run(crypto.randomUUID(), ownerId, json, ts, ts);
    }
    return this.getApplicationSettings(ownerId);
  }

  async getDashboardSummary(ownerId: string): Promise<DashboardSummary> {
    const totalDocsRow = this.db
      .prepare("SELECT COUNT(*) as c FROM notes_documents WHERE owner_id = ? AND status = 'completed'")
      .get(ownerId) as { c: number };
    const totalLecturesRow = this.db
      .prepare("SELECT COUNT(*) as c FROM lectures WHERE owner_id = ?")
      .get(ownerId) as { c: number };
    const activeJobsRow = this.db
      .prepare("SELECT COUNT(*) as c FROM processing_jobs WHERE owner_id = ? AND status IN ('pending', 'running')")
      .get(ownerId) as { c: number };
    const failedJobsRow = this.db
      .prepare("SELECT COUNT(*) as c FROM processing_jobs WHERE owner_id = ? AND status = 'failed'")
      .get(ownerId) as { c: number };

    const [recentLectures, recentDocuments, recentJobs] = await Promise.all([
      this.listLectures(ownerId, 6),
      this.listNotesDocuments(ownerId, 6),
      this.listProcessingJobs(ownerId, 6),
    ]);

    return {
      totalDocuments: Number(totalDocsRow.c || 0),
      totalLectures: Number(totalLecturesRow.c || 0),
      activeJobsCount: Number(activeJobsRow.c || 0),
      failedJobsCount: Number(failedJobsRow.c || 0),
      recentLectures,
      recentDocuments,
      recentJobs,
    };
  }
}
