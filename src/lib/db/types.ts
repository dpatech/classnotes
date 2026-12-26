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

export interface GeneratedAssetRecord {
  id: string;
  ownerId: string;
  documentId: string | null;
  pageId: string | null;
  assetType:
    | "pdf"
    | "page_png"
    | "diagram_svg"
    | "diagram_png"
    | "uploaded_media"
    | "uploaded_transcript";
  storagePath: string;
  mimeType: string;
  byteSize: number;
  createdAt: string;
}

export interface DashboardSummary {
  totalDocuments: number;
  totalLectures: number;
  activeJobsCount: number;
  failedJobsCount: number;
  recentLectures: LectureRecord[];
  recentDocuments: NotesDocumentRecord[];
  recentJobs: ProcessingJobRecord[];
}

export interface DatabaseRepository {
  readonly mode: "sqlite" | "supabase";

  // Users
  getOrCreateDefaultUser(): Promise<UserRecord>;
  getUserById(id: string): Promise<UserRecord | null>;
  upsertUser(user: Partial<UserRecord> & { id: string; email: string }): Promise<UserRecord>;

  // Teacher Profiles
  listTeacherProfiles(ownerId: string): Promise<TeacherProfile[]>;
  getTeacherProfile(id: string, ownerId: string): Promise<TeacherProfile | null>;
  createTeacherProfile(
    ownerId: string,
    input: Omit<TeacherProfile, "id" | "ownerId" | "createdAt" | "updatedAt">
  ): Promise<TeacherProfile>;
  updateTeacherProfile(
    id: string,
    ownerId: string,
    patch: Partial<Omit<TeacherProfile, "id" | "ownerId" | "createdAt" | "updatedAt">>
  ): Promise<TeacherProfile | null>;
  deleteTeacherProfile(id: string, ownerId: string): Promise<boolean>;

  // Lectures
  createLecture(
    input: Omit<LectureRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<LectureRecord>;
  getLecture(id: string, ownerId: string): Promise<LectureRecord | null>;
  listLectures(ownerId: string, limit?: number): Promise<LectureRecord[]>;
  updateLecture(
    id: string,
    ownerId: string,
    patch: Partial<Omit<LectureRecord, "id" | "ownerId" | "createdAt" | "updatedAt">>
  ): Promise<LectureRecord | null>;

  // Transcripts
  saveLectureTranscript(
    input: Omit<LectureTranscriptRecord, "id" | "createdAt">
  ): Promise<LectureTranscriptRecord>;
  getTranscriptByLectureId(lectureId: string): Promise<LectureTranscriptRecord | null>;

  // Lecture Analysis
  saveLectureAnalysis(
    input: Omit<LectureAnalysisRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<LectureAnalysisRecord>;
  getAnalysisByLectureId(lectureId: string): Promise<LectureAnalysisRecord | null>;
  getAnalysisById(id: string): Promise<LectureAnalysisRecord | null>;

  // Notes Documents
  createNotesDocument(
    input: Omit<NotesDocumentRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<NotesDocumentRecord>;
  getNotesDocument(id: string, ownerId: string): Promise<NotesDocumentRecord | null>;
  listNotesDocuments(ownerId: string, limit?: number): Promise<NotesDocumentRecord[]>;
  updateNotesDocument(
    id: string,
    ownerId: string,
    patch: Partial<Omit<NotesDocumentRecord, "id" | "ownerId" | "createdAt" | "updatedAt">>
  ): Promise<NotesDocumentRecord | null>;
  deleteNotesDocument(id: string, ownerId: string): Promise<boolean>;

  // Notes Pages
  replaceDocumentPages(
    documentId: string,
    pages: Array<Omit<NotesPageRecord, "id" | "createdAt" | "updatedAt">>
  ): Promise<NotesPageRecord[]>;
  upsertSinglePage(
    documentId: string,
    page: Omit<NotesPageRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<NotesPageRecord>;
  getDocumentPages(documentId: string): Promise<NotesPageRecord[]>;
  getPageByNumber(documentId: string, pageNumber: number): Promise<NotesPageRecord | null>;

  // Processing Jobs
  createProcessingJob(
    input: Omit<ProcessingJobRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<ProcessingJobRecord>;
  getProcessingJob(id: string, ownerId: string): Promise<ProcessingJobRecord | null>;
  listProcessingJobs(ownerId: string, limit?: number): Promise<ProcessingJobRecord[]>;
  updateProcessingJob(
    id: string,
    patch: Partial<Omit<ProcessingJobRecord, "id" | "ownerId" | "createdAt" | "updatedAt">>
  ): Promise<ProcessingJobRecord | null>;

  // Generated Assets
  recordAsset(input: Omit<GeneratedAssetRecord, "id" | "createdAt">): Promise<GeneratedAssetRecord>;
  listAssetsByDocument(documentId: string, ownerId: string): Promise<GeneratedAssetRecord[]>;
  deleteAssetsByDocument(documentId: string, ownerId: string): Promise<void>;

  // Application Settings
  getApplicationSettings(ownerId: string): Promise<ApplicationSettings>;
  saveApplicationSettings(
    ownerId: string,
    settings: ApplicationSettings
  ): Promise<ApplicationSettings>;

  // Dashboard
  getDashboardSummary(ownerId: string): Promise<DashboardSummary>;
}
