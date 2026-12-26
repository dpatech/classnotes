import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_LOCAL_USER_ID,
  DEFAULT_TEACHER_AADITYA_ID,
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

export class SupabaseDatabaseRepository implements DatabaseRepository {
  readonly mode = "supabase" as const;
  private client: SupabaseClient;

  constructor() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    this.client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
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
      metadataJson: (row.metadata_json as Record<string, unknown>) || {},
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
      segments: (row.segments_json as LectureTranscriptRecord["segments"]) || [],
      visualFrames:
        (row.visual_frames_json as LectureTranscriptRecord["visualFrames"]) || [],
      createdAt: String(row.created_at),
    };
  }

  private mapAnalysis(row: Record<string, unknown>): LectureAnalysisRecord {
    return {
      id: String(row.id),
      lectureId: String(row.lecture_id),
      teacherProfileId: row.teacher_profile_id ? String(row.teacher_profile_id) : null,
      detectedSubject: String(row.detected_subject),
      teachingSequence: (row.teaching_sequence_json as string[]) || [],
      structuredJson: row.structured_json as LectureAnalysisRecord["structuredJson"],
      modelProvider: String(row.model_provider || ""),
      modelName: String(row.model_name || ""),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapDocument(row: Record<string, unknown>): NotesDocumentRecord {
    const teacherRel = row.teacher_profiles as { name?: string } | null | undefined;
    return {
      id: String(row.id),
      ownerId: String(row.owner_id),
      lectureId: String(row.lecture_id),
      lectureAnalysisId: row.lecture_analysis_id ? String(row.lecture_analysis_id) : null,
      teacherProfileId: row.teacher_profile_id ? String(row.teacher_profile_id) : null,
      teacherName: teacherRel?.name || undefined,
      title: String(row.title),
      subject: String(row.subject),
      language: String(row.language),
      density: row.density as NotesDocumentRecord["density"],
      handwritingStyle: row.handwriting_style as NotesDocumentRecord["handwritingStyle"],
      options: (row.options_json as NotesDocumentRecord["options"]) || {},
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
      blocks: (row.blocks_json as NotesPageRecord["blocks"]) || [],
      imageStoragePath: row.image_storage_path ? String(row.image_storage_path) : null,
      widthPx: Number(row.width_px || 794),
      heightPx: Number(row.height_px || 1123),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapJob(row: Record<string, unknown>): ProcessingJobRecord {
    const lecRel = row.lectures as { title?: string } | null | undefined;
    return {
      id: String(row.id),
      ownerId: String(row.owner_id),
      lectureId: String(row.lecture_id),
      documentId: row.document_id ? String(row.document_id) : null,
      lectureTitle: lecRel?.title || undefined,
      currentStage: row.current_stage as ProcessingJobRecord["currentStage"],
      stages: (row.stages_json as ProcessingJobRecord["stages"]) || [],
      status: row.status as ProcessingJobRecord["status"],
      errorCode: row.error_code ? String(row.error_code) : null,
      errorMessage: row.error_message ? String(row.error_message) : null,
      recoverySuggestion: row.recovery_suggestion ? String(row.recovery_suggestion) : null,
      payload: (row.payload_json as Record<string, unknown>) || {},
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
    const existing = await this.getUserById(DEFAULT_LOCAL_USER_ID);
    if (existing) return existing;
    return this.upsertUser({
      id: DEFAULT_LOCAL_USER_ID,
      email: "workspace@classtonotes.local",
      fullName: "Workspace Administrator",
      role: "admin",
    });
  }

  async getUserById(id: string): Promise<UserRecord | null> {
    const { data, error } = await this.client
      .from("users")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(`Supabase getUserById: ${error.message}`);
    return data ? this.mapUser(data) : null;
  }

  async upsertUser(
    user: Partial<UserRecord> & { id: string; email: string }
  ): Promise<UserRecord> {
    const { data, error } = await this.client
      .from("users")
      .upsert(
        {
          id: user.id,
          email: user.email,
          full_name: user.fullName || "Student User",
          role: user.role || "user",
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();
    if (error) throw new Error(`Supabase upsertUser: ${error.message}`);
    return this.mapUser(data);
  }

  async listTeacherProfiles(ownerId: string): Promise<TeacherProfile[]> {
    const { data, error } = await this.client
      .from("teacher_profiles")
      .select("*")
      .or(`owner_id.eq.${ownerId},owner_id.is.null`)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true });
    if (error) throw new Error(`Supabase listTeacherProfiles: ${error.message}`);

    if (!data || data.length === 0) {
      await this.client.from("teacher_profiles").upsert({
        id: DEFAULT_TEACHER_AADITYA_ID,
        owner_id: null,
        name: "Aaditya",
        profile_description:
          "Default teacher profile. Configure subject expertise, explanation style, and formatting preferences in Teachers settings.",
        is_default: true,
      });
      return this.listTeacherProfiles(ownerId);
    }
    return data.map((r) => this.mapTeacher(r));
  }

  async getTeacherProfile(id: string, ownerId: string): Promise<TeacherProfile | null> {
    const { data, error } = await this.client
      .from("teacher_profiles")
      .select("*")
      .eq("id", id)
      .or(`owner_id.eq.${ownerId},owner_id.is.null`)
      .maybeSingle();
    if (error) throw new Error(`Supabase getTeacherProfile: ${error.message}`);
    return data ? this.mapTeacher(data) : null;
  }

  async createTeacherProfile(
    ownerId: string,
    input: Omit<TeacherProfile, "id" | "ownerId" | "createdAt" | "updatedAt">
  ): Promise<TeacherProfile> {
    const { data, error } = await this.client
      .from("teacher_profiles")
      .insert({
        owner_id: ownerId,
        name: input.name,
        subject_expertise: input.subjectExpertise,
        preferred_explanation_style: input.preferredExplanationStyle,
        teaching_characteristics: input.teachingCharacteristics,
        preferred_notes_formatting: input.preferredNotesFormatting,
        typical_terminology: input.typicalTerminology,
        profile_description: input.profileDescription,
        is_default: input.isDefault,
      })
      .select("*")
      .single();
    if (error) throw new Error(`Supabase createTeacherProfile: ${error.message}`);
    return this.mapTeacher(data);
  }

  async updateTeacherProfile(
    id: string,
    ownerId: string,
    patch: Partial<Omit<TeacherProfile, "id" | "ownerId" | "createdAt" | "updatedAt">>
  ): Promise<TeacherProfile | null> {
    const payload: Record<string, unknown> = {};
    if (patch.name !== undefined) payload.name = patch.name;
    if (patch.subjectExpertise !== undefined) payload.subject_expertise = patch.subjectExpertise;
    if (patch.preferredExplanationStyle !== undefined)
      payload.preferred_explanation_style = patch.preferredExplanationStyle;
    if (patch.teachingCharacteristics !== undefined)
      payload.teaching_characteristics = patch.teachingCharacteristics;
    if (patch.preferredNotesFormatting !== undefined)
      payload.preferred_notes_formatting = patch.preferredNotesFormatting;
    if (patch.typicalTerminology !== undefined)
      payload.typical_terminology = patch.typicalTerminology;
    if (patch.profileDescription !== undefined)
      payload.profile_description = patch.profileDescription;
    if (patch.isDefault !== undefined) payload.is_default = patch.isDefault;

    const { data, error } = await this.client
      .from("teacher_profiles")
      .update(payload)
      .eq("id", id)
      .or(`owner_id.eq.${ownerId},owner_id.is.null`)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(`Supabase updateTeacherProfile: ${error.message}`);
    return data ? this.mapTeacher(data) : null;
  }

  async deleteTeacherProfile(id: string, ownerId: string): Promise<boolean> {
    const { error } = await this.client
      .from("teacher_profiles")
      .delete()
      .eq("id", id)
      .eq("owner_id", ownerId)
      .eq("is_default", false);
    if (error) throw new Error(`Supabase deleteTeacherProfile: ${error.message}`);
    return true;
  }

  async createLecture(
    input: Omit<LectureRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<LectureRecord> {
    const { data, error } = await this.client
      .from("lectures")
      .insert({
        owner_id: input.ownerId,
        youtube_url: input.youtubeUrl,
        video_id: input.videoId,
        title: input.title,
        channel_name: input.channelName,
        thumbnail_url: input.thumbnailUrl,
        duration_seconds: input.durationSeconds,
        source_type: input.sourceType,
        status: input.status,
        metadata_json: input.metadataJson,
      })
      .select("*")
      .single();
    if (error) throw new Error(`Supabase createLecture: ${error.message}`);
    return this.mapLecture(data);
  }

  async getLecture(id: string, ownerId: string): Promise<LectureRecord | null> {
    const { data, error } = await this.client
      .from("lectures")
      .select("*")
      .eq("id", id)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (error) throw new Error(`Supabase getLecture: ${error.message}`);
    return data ? this.mapLecture(data) : null;
  }

  async listLectures(ownerId: string, limit = 50): Promise<LectureRecord[]> {
    const { data, error } = await this.client
      .from("lectures")
      .select("*")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(`Supabase listLectures: ${error.message}`);
    return (data || []).map((r) => this.mapLecture(r));
  }

  async updateLecture(
    id: string,
    ownerId: string,
    patch: Partial<Omit<LectureRecord, "id" | "ownerId" | "createdAt" | "updatedAt">>
  ): Promise<LectureRecord | null> {
    const payload: Record<string, unknown> = {};
    if (patch.title !== undefined) payload.title = patch.title;
    if (patch.channelName !== undefined) payload.channel_name = patch.channelName;
    if (patch.thumbnailUrl !== undefined) payload.thumbnail_url = patch.thumbnailUrl;
    if (patch.durationSeconds !== undefined) payload.duration_seconds = patch.durationSeconds;
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.metadataJson !== undefined) payload.metadata_json = patch.metadataJson;

    const { data, error } = await this.client
      .from("lectures")
      .update(payload)
      .eq("id", id)
      .eq("owner_id", ownerId)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(`Supabase updateLecture: ${error.message}`);
    return data ? this.mapLecture(data) : null;
  }

  async saveLectureTranscript(
    input: Omit<LectureTranscriptRecord, "id" | "createdAt">
  ): Promise<LectureTranscriptRecord> {
    await this.client
      .from("lecture_transcripts")
      .delete()
      .eq("lecture_id", input.lectureId);
    const { data, error } = await this.client
      .from("lecture_transcripts")
      .insert({
        lecture_id: input.lectureId,
        source: input.source,
        language: input.language,
        raw_text: input.rawText,
        segments_json: input.segments,
        visual_frames_json: input.visualFrames,
      })
      .select("*")
      .single();
    if (error) throw new Error(`Supabase saveLectureTranscript: ${error.message}`);
    return this.mapTranscript(data);
  }

  async getTranscriptByLectureId(
    lectureId: string
  ): Promise<LectureTranscriptRecord | null> {
    const { data, error } = await this.client
      .from("lecture_transcripts")
      .select("*")
      .eq("lecture_id", lectureId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(`Supabase getTranscriptByLectureId: ${error.message}`);
    return data ? this.mapTranscript(data) : null;
  }

  async saveLectureAnalysis(
    input: Omit<LectureAnalysisRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<LectureAnalysisRecord> {
    await this.client.from("lecture_analysis").delete().eq("lecture_id", input.lectureId);
    const { data, error } = await this.client
      .from("lecture_analysis")
      .insert({
        lecture_id: input.lectureId,
        teacher_profile_id: input.teacherProfileId,
        detected_subject: input.detectedSubject,
        teaching_sequence_json: input.teachingSequence,
        structured_json: input.structuredJson,
        model_provider: input.modelProvider,
        model_name: input.modelName,
      })
      .select("*")
      .single();
    if (error) throw new Error(`Supabase saveLectureAnalysis: ${error.message}`);
    return this.mapAnalysis(data);
  }

  async getAnalysisByLectureId(
    lectureId: string
  ): Promise<LectureAnalysisRecord | null> {
    const { data, error } = await this.client
      .from("lecture_analysis")
      .select("*")
      .eq("lecture_id", lectureId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(`Supabase getAnalysisByLectureId: ${error.message}`);
    return data ? this.mapAnalysis(data) : null;
  }

  async getAnalysisById(id: string): Promise<LectureAnalysisRecord | null> {
    const { data, error } = await this.client
      .from("lecture_analysis")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(`Supabase getAnalysisById: ${error.message}`);
    return data ? this.mapAnalysis(data) : null;
  }

  async createNotesDocument(
    input: Omit<NotesDocumentRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<NotesDocumentRecord> {
    const { data, error } = await this.client
      .from("notes_documents")
      .insert({
        owner_id: input.ownerId,
        lecture_id: input.lectureId,
        lecture_analysis_id: input.lectureAnalysisId,
        teacher_profile_id: input.teacherProfileId,
        title: input.title,
        subject: input.subject,
        language: input.language,
        density: input.density,
        handwriting_style: input.handwritingStyle,
        options_json: input.options,
        page_count: input.pageCount,
        pdf_storage_path: input.pdfStoragePath,
        processing_summary: input.processingSummary,
        status: input.status,
      })
      .select("*, teacher_profiles(name)")
      .single();
    if (error) throw new Error(`Supabase createNotesDocument: ${error.message}`);
    return this.mapDocument(data);
  }

  async getNotesDocument(id: string, ownerId: string): Promise<NotesDocumentRecord | null> {
    const { data, error } = await this.client
      .from("notes_documents")
      .select("*, teacher_profiles(name)")
      .eq("id", id)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (error) throw new Error(`Supabase getNotesDocument: ${error.message}`);
    return data ? this.mapDocument(data) : null;
  }

  async listNotesDocuments(ownerId: string, limit = 50): Promise<NotesDocumentRecord[]> {
    const { data, error } = await this.client
      .from("notes_documents")
      .select("*, teacher_profiles(name)")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(`Supabase listNotesDocuments: ${error.message}`);
    return (data || []).map((r) => this.mapDocument(r));
  }

  async updateNotesDocument(
    id: string,
    ownerId: string,
    patch: Partial<Omit<NotesDocumentRecord, "id" | "ownerId" | "createdAt" | "updatedAt">>
  ): Promise<NotesDocumentRecord | null> {
    const payload: Record<string, unknown> = {};
    if (patch.lectureAnalysisId !== undefined)
      payload.lecture_analysis_id = patch.lectureAnalysisId;
    if (patch.title !== undefined) payload.title = patch.title;
    if (patch.subject !== undefined) payload.subject = patch.subject;
    if (patch.language !== undefined) payload.language = patch.language;
    if (patch.density !== undefined) payload.density = patch.density;
    if (patch.handwritingStyle !== undefined)
      payload.handwriting_style = patch.handwritingStyle;
    if (patch.options !== undefined) payload.options_json = patch.options;
    if (patch.pageCount !== undefined) payload.page_count = patch.pageCount;
    if (patch.pdfStoragePath !== undefined) payload.pdf_storage_path = patch.pdfStoragePath;
    if (patch.processingSummary !== undefined)
      payload.processing_summary = patch.processingSummary;
    if (patch.status !== undefined) payload.status = patch.status;

    const { data, error } = await this.client
      .from("notes_documents")
      .update(payload)
      .eq("id", id)
      .eq("owner_id", ownerId)
      .select("*, teacher_profiles(name)")
      .maybeSingle();
    if (error) throw new Error(`Supabase updateNotesDocument: ${error.message}`);
    return data ? this.mapDocument(data) : null;
  }

  async deleteNotesDocument(id: string, ownerId: string): Promise<boolean> {
    const { error } = await this.client
      .from("notes_documents")
      .delete()
      .eq("id", id)
      .eq("owner_id", ownerId);
    if (error) throw new Error(`Supabase deleteNotesDocument: ${error.message}`);
    return true;
  }

  async replaceDocumentPages(
    documentId: string,
    pages: Array<Omit<NotesPageRecord, "id" | "createdAt" | "updatedAt">>
  ): Promise<NotesPageRecord[]> {
    await this.client.from("notes_pages").delete().eq("document_id", documentId);
    if (pages.length === 0) return [];
    const { data, error } = await this.client
      .from("notes_pages")
      .insert(
        pages.map((p) => ({
          document_id: documentId,
          page_number: p.pageNumber,
          section_label: p.sectionLabel,
          html_content: p.htmlContent,
          blocks_json: p.blocks,
          image_storage_path: p.imageStoragePath,
          width_px: p.widthPx,
          height_px: p.heightPx,
        }))
      )
      .select("*")
      .order("page_number", { ascending: true });
    if (error) throw new Error(`Supabase replaceDocumentPages: ${error.message}`);
    return (data || []).map((r) => this.mapPage(r));
  }

  async upsertSinglePage(
    documentId: string,
    page: Omit<NotesPageRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<NotesPageRecord> {
    const { data, error } = await this.client
      .from("notes_pages")
      .upsert(
        {
          document_id: documentId,
          page_number: page.pageNumber,
          section_label: page.sectionLabel,
          html_content: page.htmlContent,
          blocks_json: page.blocks,
          image_storage_path: page.imageStoragePath,
          width_px: page.widthPx,
          height_px: page.heightPx,
        },
        { onConflict: "document_id,page_number" }
      )
      .select("*")
      .single();
    if (error) throw new Error(`Supabase upsertSinglePage: ${error.message}`);
    return this.mapPage(data);
  }

  async getDocumentPages(documentId: string): Promise<NotesPageRecord[]> {
    const { data, error } = await this.client
      .from("notes_pages")
      .select("*")
      .eq("document_id", documentId)
      .order("page_number", { ascending: true });
    if (error) throw new Error(`Supabase getDocumentPages: ${error.message}`);
    return (data || []).map((r) => this.mapPage(r));
  }

  async getPageByNumber(
    documentId: string,
    pageNumber: number
  ): Promise<NotesPageRecord | null> {
    const { data, error } = await this.client
      .from("notes_pages")
      .select("*")
      .eq("document_id", documentId)
      .eq("page_number", pageNumber)
      .maybeSingle();
    if (error) throw new Error(`Supabase getPageByNumber: ${error.message}`);
    return data ? this.mapPage(data) : null;
  }

  async createProcessingJob(
    input: Omit<ProcessingJobRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<ProcessingJobRecord> {
    const { data, error } = await this.client
      .from("processing_jobs")
      .insert({
        owner_id: input.ownerId,
        lecture_id: input.lectureId,
        document_id: input.documentId,
        current_stage: input.currentStage,
        stages_json: input.stages,
        status: input.status,
        error_code: input.errorCode,
        error_message: input.errorMessage,
        recovery_suggestion: input.recoverySuggestion,
        payload_json: input.payload,
        retry_count: input.retryCount,
        started_at: input.startedAt,
        completed_at: input.completedAt,
      })
      .select("*, lectures(title)")
      .single();
    if (error) throw new Error(`Supabase createProcessingJob: ${error.message}`);
    return this.mapJob(data);
  }

  async getProcessingJob(id: string, ownerId: string): Promise<ProcessingJobRecord | null> {
    const { data, error } = await this.client
      .from("processing_jobs")
      .select("*, lectures(title)")
      .eq("id", id)
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (error) throw new Error(`Supabase getProcessingJob: ${error.message}`);
    return data ? this.mapJob(data) : null;
  }

  async listProcessingJobs(ownerId: string, limit = 50): Promise<ProcessingJobRecord[]> {
    const { data, error } = await this.client
      .from("processing_jobs")
      .select("*, lectures(title)")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(`Supabase listProcessingJobs: ${error.message}`);
    return (data || []).map((r) => this.mapJob(r));
  }

  async updateProcessingJob(
    id: string,
    patch: Partial<Omit<ProcessingJobRecord, "id" | "ownerId" | "createdAt" | "updatedAt">>
  ): Promise<ProcessingJobRecord | null> {
    const payload: Record<string, unknown> = {};
    if (patch.documentId !== undefined) payload.document_id = patch.documentId;
    if (patch.currentStage !== undefined) payload.current_stage = patch.currentStage;
    if (patch.stages !== undefined) payload.stages_json = patch.stages;
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.errorCode !== undefined) payload.error_code = patch.errorCode;
    if (patch.errorMessage !== undefined) payload.error_message = patch.errorMessage;
    if (patch.recoverySuggestion !== undefined)
      payload.recovery_suggestion = patch.recoverySuggestion;
    if (patch.payload !== undefined) payload.payload_json = patch.payload;
    if (patch.retryCount !== undefined) payload.retry_count = patch.retryCount;
    if (patch.startedAt !== undefined) payload.started_at = patch.startedAt;
    if (patch.completedAt !== undefined) payload.completed_at = patch.completedAt;

    const { data, error } = await this.client
      .from("processing_jobs")
      .update(payload)
      .eq("id", id)
      .select("*, lectures(title)")
      .maybeSingle();
    if (error) throw new Error(`Supabase updateProcessingJob: ${error.message}`);
    return data ? this.mapJob(data) : null;
  }

  async recordAsset(
    input: Omit<GeneratedAssetRecord, "id" | "createdAt">
  ): Promise<GeneratedAssetRecord> {
    const { data, error } = await this.client
      .from("generated_assets")
      .insert({
        owner_id: input.ownerId,
        document_id: input.documentId,
        page_id: input.pageId,
        asset_type: input.assetType,
        storage_path: input.storagePath,
        mime_type: input.mimeType,
        byte_size: input.byteSize,
      })
      .select("*")
      .single();
    if (error) throw new Error(`Supabase recordAsset: ${error.message}`);
    return this.mapAsset(data);
  }

  async listAssetsByDocument(
    documentId: string,
    ownerId: string
  ): Promise<GeneratedAssetRecord[]> {
    const { data, error } = await this.client
      .from("generated_assets")
      .select("*")
      .eq("document_id", documentId)
      .eq("owner_id", ownerId);
    if (error) throw new Error(`Supabase listAssetsByDocument: ${error.message}`);
    return (data || []).map((r) => this.mapAsset(r));
  }

  async deleteAssetsByDocument(documentId: string, ownerId: string): Promise<void> {
    await this.client
      .from("generated_assets")
      .delete()
      .eq("document_id", documentId)
      .eq("owner_id", ownerId);
  }

  async getApplicationSettings(ownerId: string): Promise<ApplicationSettings> {
    const { data, error } = await this.client
      .from("application_settings")
      .select("settings_json")
      .eq("owner_id", ownerId)
      .maybeSingle();
    if (error) throw new Error(`Supabase getApplicationSettings: ${error.message}`);
    return {
      ...defaultSettings(),
      ...((data?.settings_json as Partial<ApplicationSettings>) || {}),
    };
  }

  async saveApplicationSettings(
    ownerId: string,
    settings: ApplicationSettings
  ): Promise<ApplicationSettings> {
    const { error } = await this.client.from("application_settings").upsert(
      {
        owner_id: ownerId,
        settings_json: settings,
      },
      { onConflict: "owner_id" }
    );
    if (error) throw new Error(`Supabase saveApplicationSettings: ${error.message}`);
    return this.getApplicationSettings(ownerId);
  }

  async getDashboardSummary(ownerId: string): Promise<DashboardSummary> {
    const [recentLectures, recentDocuments, recentJobs] = await Promise.all([
      this.listLectures(ownerId, 6),
      this.listNotesDocuments(ownerId, 6),
      this.listProcessingJobs(ownerId, 6),
    ]);

    const [{ count: totalDocs }, { count: totalLectures }, { count: activeJobs }, { count: failedJobs }] =
      await Promise.all([
        this.client
          .from("notes_documents")
          .select("*", { count: "exact", head: true })
          .eq("owner_id", ownerId)
          .eq("status", "completed"),
        this.client
          .from("lectures")
          .select("*", { count: "exact", head: true })
          .eq("owner_id", ownerId),
        this.client
          .from("processing_jobs")
          .select("*", { count: "exact", head: true })
          .eq("owner_id", ownerId)
          .in("status", ["pending", "running"]),
        this.client
          .from("processing_jobs")
          .select("*", { count: "exact", head: true })
          .eq("owner_id", ownerId)
          .eq("status", "failed"),
      ]);

    return {
      totalDocuments: totalDocs || 0,
      totalLectures: totalLectures || 0,
      activeJobsCount: activeJobs || 0,
      failedJobsCount: failedJobs || 0,
      recentLectures,
      recentDocuments,
      recentJobs,
    };
  }
}
