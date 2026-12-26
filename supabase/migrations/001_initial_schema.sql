-- ============================================================================
-- ClassToNotes AI — Supabase PostgreSQL Initial Schema Migration
-- Includes all 10 core domain tables, indexes, constraints, RLS, and seeds.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. users
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL DEFAULT 'Student User',
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. teacher_profiles
CREATE TABLE IF NOT EXISTS public.teacher_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  subject_expertise TEXT NOT NULL DEFAULT '',
  preferred_explanation_style TEXT NOT NULL DEFAULT '',
  teaching_characteristics TEXT NOT NULL DEFAULT '',
  preferred_notes_formatting TEXT NOT NULL DEFAULT '',
  typical_terminology TEXT NOT NULL DEFAULT '',
  profile_description TEXT NOT NULL DEFAULT '',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_teacher_profiles_owner ON public.teacher_profiles(owner_id);

-- 3. lectures
CREATE TABLE IF NOT EXISTS public.lectures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  youtube_url TEXT,
  video_id TEXT,
  title TEXT NOT NULL,
  channel_name TEXT,
  thumbnail_url TEXT,
  duration_seconds INTEGER,
  source_type TEXT NOT NULL DEFAULT 'youtube' CHECK (source_type IN ('youtube', 'uploaded_transcript', 'uploaded_media')),
  status TEXT NOT NULL DEFAULT 'pending',
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lectures_owner ON public.lectures(owner_id);
CREATE INDEX IF NOT EXISTS idx_lectures_video_id ON public.lectures(video_id);

-- 4. lecture_transcripts
CREATE TABLE IF NOT EXISTS public.lecture_transcripts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lecture_id UUID NOT NULL REFERENCES public.lectures(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('youtube_captions', 'speech_to_text', 'manual_upload')),
  language TEXT NOT NULL DEFAULT 'en',
  raw_text TEXT NOT NULL,
  segments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  visual_frames_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lecture_transcripts_lecture ON public.lecture_transcripts(lecture_id);

-- 5. lecture_analysis
CREATE TABLE IF NOT EXISTS public.lecture_analysis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lecture_id UUID NOT NULL REFERENCES public.lectures(id) ON DELETE CASCADE,
  teacher_profile_id UUID REFERENCES public.teacher_profiles(id) ON DELETE SET NULL,
  detected_subject TEXT NOT NULL DEFAULT 'General Studies',
  teaching_sequence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  structured_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  model_provider TEXT NOT NULL DEFAULT '',
  model_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lecture_analysis_lecture ON public.lecture_analysis(lecture_id);

-- 6. notes_documents
CREATE TABLE IF NOT EXISTS public.notes_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  lecture_id UUID NOT NULL REFERENCES public.lectures(id) ON DELETE CASCADE,
  lecture_analysis_id UUID REFERENCES public.lecture_analysis(id) ON DELETE SET NULL,
  teacher_profile_id UUID REFERENCES public.teacher_profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'General Studies',
  language TEXT NOT NULL DEFAULT 'Hindi',
  density TEXT NOT NULL DEFAULT 'detailed' CHECK (density IN ('concise', 'detailed', 'comprehensive')),
  handwriting_style TEXT NOT NULL DEFAULT 'clean_student' CHECK (handwriting_style IN ('clean_student', 'premium_notebook', 'exam_revision')),
  options_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  page_count INTEGER NOT NULL DEFAULT 0,
  pdf_storage_path TEXT,
  processing_summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notes_documents_owner ON public.notes_documents(owner_id);
CREATE INDEX IF NOT EXISTS idx_notes_documents_lecture ON public.notes_documents(lecture_id);

-- 7. notes_pages
CREATE TABLE IF NOT EXISTS public.notes_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.notes_documents(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL,
  section_label TEXT NOT NULL DEFAULT '',
  html_content TEXT NOT NULL,
  blocks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  image_storage_path TEXT,
  width_px INTEGER NOT NULL DEFAULT 794,
  height_px INTEGER NOT NULL DEFAULT 1123,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(document_id, page_number)
);

CREATE INDEX IF NOT EXISTS idx_notes_pages_document ON public.notes_pages(document_id);

-- 8. processing_jobs
CREATE TABLE IF NOT EXISTS public.processing_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  lecture_id UUID NOT NULL REFERENCES public.lectures(id) ON DELETE CASCADE,
  document_id UUID REFERENCES public.notes_documents(id) ON DELETE SET NULL,
  current_stage TEXT NOT NULL DEFAULT 'validating_video',
  stages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  error_code TEXT,
  error_message TEXT,
  recovery_suggestion TEXT,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  retry_count INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_processing_jobs_owner ON public.processing_jobs(owner_id);
CREATE INDEX IF NOT EXISTS idx_processing_jobs_status ON public.processing_jobs(status);

-- 9. generated_assets
CREATE TABLE IF NOT EXISTS public.generated_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  document_id UUID REFERENCES public.notes_documents(id) ON DELETE CASCADE,
  page_id UUID REFERENCES public.notes_pages(id) ON DELETE CASCADE,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('pdf', 'page_png', 'diagram_svg', 'diagram_png', 'uploaded_media', 'uploaded_transcript')),
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_generated_assets_document ON public.generated_assets(document_id);

-- 10. application_settings
CREATE TABLE IF NOT EXISTS public.application_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['users', 'teacher_profiles', 'lectures', 'lecture_analysis', 'notes_documents', 'notes_pages', 'processing_jobs', 'application_settings']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_touch_%I ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_touch_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();', tbl, tbl);
  END LOOP;
END $$;

-- Row Level Security (Ownership Checks when Supabase Auth is active)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lectures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lecture_transcripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lecture_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.processing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generated_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_settings ENABLE ROW LEVEL SECURITY;

-- Policies (Authenticated owner access; service role bypasses RLS)
CREATE POLICY "users_self" ON public.users FOR ALL USING (auth.uid() = id);
CREATE POLICY "teacher_profiles_owner" ON public.teacher_profiles FOR ALL USING (auth.uid() = owner_id OR owner_id IS NULL);
CREATE POLICY "lectures_owner" ON public.lectures FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "transcripts_owner" ON public.lecture_transcripts FOR ALL USING (
  EXISTS (SELECT 1 FROM public.lectures l WHERE l.id = lecture_id AND l.owner_id = auth.uid())
);
CREATE POLICY "analysis_owner" ON public.lecture_analysis FOR ALL USING (
  EXISTS (SELECT 1 FROM public.lectures l WHERE l.id = lecture_id AND l.owner_id = auth.uid())
);
CREATE POLICY "notes_documents_owner" ON public.notes_documents FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "notes_pages_owner" ON public.notes_pages FOR ALL USING (
  EXISTS (SELECT 1 FROM public.notes_documents d WHERE d.id = document_id AND d.owner_id = auth.uid())
);
CREATE POLICY "processing_jobs_owner" ON public.processing_jobs FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "generated_assets_owner" ON public.generated_assets FOR ALL USING (auth.uid() = owner_id);
CREATE POLICY "application_settings_owner" ON public.application_settings FOR ALL USING (auth.uid() = owner_id);

-- Initial Seed: Local workspace owner & Administrator-Configurable Teacher Profile ("Aaditya")
INSERT INTO public.users (id, email, full_name, role)
VALUES ('00000000-0000-0000-0000-000000000001', 'workspace@classtonotes.local', 'Workspace Administrator', 'admin')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.teacher_profiles (
  id, owner_id, name, subject_expertise, preferred_explanation_style,
  teaching_characteristics, preferred_notes_formatting, typical_terminology,
  profile_description, is_default
)
VALUES (
  '00000000-0000-0000-0000-000000000101',
  NULL,
  'Aaditya',
  '',
  '',
  '',
  '',
  '',
  'Default teacher profile. Configure subject expertise, explanation style, and formatting preferences in Teachers settings.',
  TRUE
)
ON CONFLICT (id) DO NOTHING;
