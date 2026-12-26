export type NotesLanguage = 'Hindi' | 'English' | 'Hinglish' | string;

export type NotesDensity = 'concise' | 'detailed' | 'comprehensive';

export type HandwritingStyle =
  | 'clean_student'
  | 'premium_notebook'
  | 'exam_revision';

export type SubjectCategory =
  | 'Mathematics'
  | 'Reasoning'
  | 'Science'
  | 'History'
  | 'Geography'
  | 'General Studies'
  | string;

export type ProcessingStageId =
  | 'validating_video'
  | 'fetching_metadata'
  | 'extracting_transcript'
  | 'transcribing_audio'
  | 'analyzing_visuals'
  | 'understanding_structure'
  | 'organizing_content'
  | 'creating_pages'
  | 'rendering_pdf'
  | 'completed';

export type StageStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'skipped'
  | 'failed';

export interface ProcessingStageState {
  id: ProcessingStageId;
  label: string;
  status: StageStatus;
  detail?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface NotesGenerationOptions {
  language: NotesLanguage;
  density: NotesDensity;
  handwritingStyle: HandwritingStyle;
  includeDiagrams: boolean;
  includeSolvedExamples: boolean;
  includeTeacherTricks: boolean;
  includeTimestamps: boolean;
}

export interface UserRecord {
  id: string;
  email: string;
  fullName: string;
  role: 'user' | 'admin';
  createdAt: string;
  updatedAt: string;
}

export interface TeacherProfile {
  id: string;
  ownerId: string | null;
  name: string;
  subjectExpertise: string;
  preferredExplanationStyle: string;
  teachingCharacteristics: string;
  preferredNotesFormatting: string;
  typicalTerminology: string;
  profileDescription: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface YouTubeMetadata {
  valid: boolean;
  videoId: string;
  normalizedUrl: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  durationSeconds: number | null;
  durationFormatted: string | null;
  captionsAvailable: boolean | null;
  availableCaptionLanguages: string[];
  errorCode?: string;
  errorMessage?: string;
}

export interface TranscriptSegment {
  startSec: number;
  endSec: number;
  text: string;
}

export interface VisualFrameObservation {
  timestampSec: number;
  summary: string;
  boardText?: string;
  diagramDetected?: boolean;
}

export interface LectureRecord {
  id: string;
  ownerId: string;
  youtubeUrl: string | null;
  videoId: string | null;
  title: string;
  channelName: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  sourceType: 'youtube' | 'uploaded_transcript' | 'uploaded_media';
  status: string;
  metadataJson: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface LectureTranscriptRecord {
  id: string;
  lectureId: string;
  source: 'youtube_captions' | 'speech_to_text' | 'manual_upload';
  language: string;
  rawText: string;
  segments: TranscriptSegment[];
  visualFrames: VisualFrameObservation[];
  createdAt: string;
}

export type NoteBlockType =
  | 'heading'
  | 'subheading'
  | 'definition'
  | 'concept_explanation'
  | 'formula'
  | 'derivation'
  | 'solved_example'
  | 'practice_question'
  | 'shortcut_trick'
  | 'comparison_table'
  | 'diagram_spec'
  | 'timeline'
  | 'flowchart'
  | 'teacher_statement'
  | 'exam_tip'
  | 'revision_point';

export type SourceAttribution = 'teacher' | 'ai_clarification';

export interface NoteBlock {
  id: string;
  type: NoteBlockType;
  title?: string;
  content: string;
  steps?: string[];
  tableHeaders?: string[];
  tableRows?: string[][];
  diagram?: {
    kind: 'flowchart' | 'timeline' | 'concept_map' | 'geometry' | 'science_diagram' | 'coordinate_graph' | 'custom_svg';
    caption: string;
    nodes?: { id: string; label: string; sublabel?: string }[];
    edges?: { from: string; to: string; label?: string }[];
    timelineItems?: { dateOrStep: string; event: string; detail?: string }[];
    mathPoints?: { label: string; x: number; y: number }[];
    svgMarkup?: string;
    generatedImagePath?: string;
  };
  timestampSec?: number | null;
  timestampLabel?: string | null;
  sourceAttribution: SourceAttribution;
  highlightColor?: 'none' | 'blue' | 'red' | 'green';
}

export interface StructuredTopic {
  id: string;
  order: number;
  title: string;
  timestampStartSec?: number | null;
  timestampEndSec?: number | null;
  subtopics: string[];
  observedPedagogicalFlow: string[];
  blocks: NoteBlock[];
}

export interface StructuredLectureAnalysis {
  lectureTitle: string;
  language: NotesLanguage;
  detectedSubject: SubjectCategory;
  subjectConfidenceReason: string;
  observedTeachingSequence: string[];
  topicsCovered: string[];
  keyTakeaways: string[];
  topics: StructuredTopic[];
  sourceNotes: {
    transcriptUsed: boolean;
    visualFramesAnalyzed: number;
    limitations?: string;
  };
}

export interface LectureAnalysisRecord {
  id: string;
  lectureId: string;
  teacherProfileId: string | null;
  detectedSubject: SubjectCategory;
  teachingSequence: string[];
  structuredJson: StructuredLectureAnalysis;
  modelProvider: string;
  modelName: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotesDocumentRecord {
  id: string;
  ownerId: string;
  lectureId: string;
  lectureAnalysisId: string | null;
  teacherProfileId: string | null;
  teacherName?: string;
  title: string;
  subject: SubjectCategory;
  language: NotesLanguage;
  density: NotesDensity;
  handwritingStyle: HandwritingStyle;
  options: NotesGenerationOptions;
  pageCount: number;
  pdfStoragePath: string | null;
  processingSummary: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt: string;
  updatedAt: string;
}

export interface NotesPageRecord {
  id: string;
  documentId: string;
  pageNumber: number;
  sectionLabel: string;
  htmlContent: string;
  blocks: NoteBlock[];
  imageStoragePath: string | null;
  widthPx: number;
  heightPx: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProcessingJobRecord {
  id: string;
  ownerId: string;
  lectureId: string;
  documentId: string | null;
  lectureTitle?: string;
  currentStage: ProcessingStageId;
  stages: ProcessingStageState[];
  status: 'pending' | 'running' | 'completed' | 'failed';
  errorCode: string | null;
  errorMessage: string | null;
  recoverySuggestion: string | null;
  payload: Record<string, unknown>;
  retryCount: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationSettings {
  defaultLanguage: NotesLanguage;
  defaultDensity: NotesDensity;
  defaultHandwritingStyle: HandwritingStyle;
  llmProvider: 'gemini' | 'openai' | 'anthropic' | 'groq' | 'custom';
  llmModel: string;
  llmBaseUrl?: string;
  sttProvider: 'openai' | 'groq' | 'deepgram';
  visionProvider: 'gemini' | 'openai';
  imageProvider: 'none' | 'openai' | 'gemini';
  maxVideoDurationSeconds: number;
  maxUploadSizeMb: number;
  maxProcessingTimeSeconds: number;
  maxAiOutputTokens: number;
  // Optional server-stored overrides (masked when sent to client)
  geminiApiKey?: string;
  openaiApiKey?: string;
  anthropicApiKey?: string;
  customLlmApiKey?: string;
  groqApiKey?: string;
  deepgramApiKey?: string;
  youtubeApiKey?: string;
}
