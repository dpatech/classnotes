import { z } from "zod";

export const youtubeValidateSchema = z.object({
  url: z.string().trim().min(1, "YouTube URL is required").max(500),
});

export const lectureOptionsSchema = z.object({
  language: z.string().trim().min(2).max(40).default("Hindi"),
  density: z.enum(["concise", "detailed", "comprehensive"]).default("detailed"),
  handwritingStyle: z
    .enum(["clean_student", "premium_notebook", "exam_revision"])
    .default("clean_student"),
  includeDiagrams: z.boolean().default(true),
  includeSolvedExamples: z.boolean().default(true),
  includeTeacherTricks: z.boolean().default(true),
  includeTimestamps: z.boolean().default(true),
});

export const submitLectureSchema = z.object({
  youtubeUrl: z.string().trim().max(500).optional().nullable(),
  titleOverride: z.string().trim().max(240).optional().nullable(),
  teacherProfileId: z.string().trim().min(1, "Teacher profile is required"),
  manualTranscriptText: z.string().max(1_000_000).optional().nullable(),
  options: lectureOptionsSchema,
});

export const teacherProfileSchema = z.object({
  name: z.string().trim().min(1, "Teacher name is required").max(100),
  subjectExpertise: z.string().trim().max(300).default(""),
  preferredExplanationStyle: z.string().trim().max(500).default(""),
  teachingCharacteristics: z.string().trim().max(600).default(""),
  preferredNotesFormatting: z.string().trim().max(600).default(""),
  typicalTerminology: z.string().trim().max(400).default(""),
  profileDescription: z.string().trim().max(1000).default(""),
});

export const settingsPatchSchema = z.object({
  defaultLanguage: z.string().trim().min(2).max(40).optional(),
  defaultDensity: z.enum(["concise", "detailed", "comprehensive"]).optional(),
  defaultHandwritingStyle: z
    .enum(["clean_student", "premium_notebook", "exam_revision"])
    .optional(),
  llmProvider: z.enum(["gemini", "openai", "anthropic", "groq", "custom"]).optional(),
  llmModel: z.string().trim().max(120).optional(),
  llmBaseUrl: z.string().trim().max(300).optional(),
  sttProvider: z.enum(["openai", "groq", "deepgram"]).optional(),
  visionProvider: z.enum(["gemini", "openai"]).optional(),
  imageProvider: z.enum(["none", "openai", "gemini"]).optional(),
  maxVideoDurationSeconds: z.number().int().min(60).max(43200).optional(),
  maxUploadSizeMb: z.number().int().min(1).max(1024).optional(),
  maxProcessingTimeSeconds: z.number().int().min(30).max(3600).optional(),
  maxAiOutputTokens: z.number().int().min(1024).max(65536).optional(),
  geminiApiKey: z.string().trim().max(300).optional(),
  openaiApiKey: z.string().trim().max(300).optional(),
  anthropicApiKey: z.string().trim().max(300).optional(),
  customLlmApiKey: z.string().trim().max(300).optional(),
  groqApiKey: z.string().trim().max(300).optional(),
  deepgramApiKey: z.string().trim().max(300).optional(),
  youtubeApiKey: z.string().trim().max(300).optional(),
});
