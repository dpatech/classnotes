# ClassToNotes AI

**AI-Powered YouTube Lecture to Handwritten Study Notes Platform**

ClassToNotes AI attends educational lectures, understands the teacher's explanation sequence, detects the subject automatically, composes clean handwritten-style study notes in **Hindi**, **English**, or **Hinglish** (and custom languages), renders overflow-free notebook pages with **KaTeX math** and **vector SVG diagrams**, and exports searchable **A4 PDF** documents and high-resolution page PNGs.

---

## Core Architecture

- **Frontend**: Next.js 16 (App Router), TypeScript, Tailwind CSS, Lucide Icons
- **Backend & Job Pipeline**: Next.js Route Handlers + detached 10-stage background job runner (`src/lib/jobs/pipeline.ts`)
- **Database & Storage**:
  - **Supabase PostgreSQL + Supabase Storage + Supabase Auth** (`supabase/migrations/001_initial_schema.sql`) when Supabase environment variables are configured
  - **Embedded SQLite (`node:sqlite`) + Local Filesystem (`./storage`)** automatic local fallback for zero-friction local setup
- **Video & Transcript Engine** (`src/lib/video/`):
  - URL validation & video ID extraction (`youtube.com`, `youtu.be`, `shorts`, `live`, `embed`)
  - Real metadata retrieval (YouTube Data API v3 / oEmbed / public watch check)
  - Public YouTube caption extraction + honest unavailable/restricted error reporting
  - Manual transcript upload (`.txt`, `.srt`, `.vtt`) & Speech-to-Text (`OpenAI Whisper`, `Groq Whisper`, `Deepgram`)
  - Optional multimodal visual frame analysis (`Gemini Vision`, `OpenAI Vision`, `ffmpeg` frame extraction)
- **AI Lecture Understanding & Teaching Style Engine** (`src/lib/ai/`):
  - Modular LLM providers: Google Gemini, OpenAI, Anthropic Claude, or any OpenAI-compatible endpoint (`Ollama`, `OpenRouter`, `vLLM`)
  - Administrator-configurable teacher profiles (starts with **Aaditya**)
  - Preserves actual observed lecture teaching sequence & separates teacher-taught material from AI clarifications
  - Subject-aware formatting (Mathematics, Reasoning, Science, History, Geography, General Studies, and extensible)
- **Handwritten Notes & PDF Renderer** (`src/lib/notes/`):
  - Deterministic HTML/CSS + KaTeX (with inline embedded fonts) + SVG diagrams (flowcharts, timelines, concept maps, coordinate graphs)
  - Real Chromium DOM height measurement via `playwright-core` to prevent text overflow, clipped formulas, or split diagrams
  - High-resolution PNG page previews + searchable A4 multi-page PDF export with Hindi Devanagari Unicode support

---

## Environment Setup

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Configure at least one LLM provider key (e.g. `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `LLM_BASE_URL` + `LLM_API_KEY`).
   - Optional STT keys (`OPENAI_API_KEY`, `GROQ_API_KEY`, or `DEEPGRAM_API_KEY`) for uploaded audio/video transcription.
   - Optional `YOUTUBE_API_KEY` for enriched duration/metadata lookup.
   - Optional `CHROMIUM_EXECUTABLE_PATH` if Chrome/Edge is in a non-standard path.

---

## Database Setup (Supabase)

To run against Supabase PostgreSQL and Supabase Storage:

1. Create a Supabase project.
2. Run the SQL migration in `supabase/migrations/001_initial_schema.sql` using the Supabase SQL Editor or CLI:
   ```bash
   supabase db push
   ```
3. Create a private storage bucket named `classtonotes-assets` (or set `SUPABASE_STORAGE_BUCKET`).
4. Populate `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.

If Supabase variables are left blank, ClassToNotes AI automatically initializes `./data/classtonotes.db` (SQLite) and `./storage/` locally using the exact same 10-table schema.

---

## Local Run Commands

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Production Build & Tests

```bash
npm run build
npm run start
npm test
```
