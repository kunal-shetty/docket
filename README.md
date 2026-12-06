# Docket — Read it, Quote it

**A pixel-art AI workspace on [Groq](https://groq.com/) with two focused modes: strictly grounded document Q&A with verified word-for-word citations, and multi-language code debugging with line-by-line explanations.**

Built with Next.js 16 (App Router), React 19, Tailwind CSS v4, and [`pixelfx`](https://github.com/patch-gg/pixelfx) in both **Dark** (shooting stars) and **Light** (cherry blossoms) themes.

[Features](#features) · [Demo](#demo) · [How Grounding & Security Work](#how-grounding--security-work) · [Quick Start](#quick-start) · [Configuration](#configuration) · [API Reference](#api-reference) · [Project Structure](#project-structure)

---

## Demo

[![Watch the Docket promo](public/docket-promo-poster.jpg)](public/docket-promo.mp4)

> Watch the 68-second promo: [`public/docket-promo.mp4`](public/docket-promo.mp4). It covers every feature across the web app, the Android app and the WhatsApp bot: quoted answers, refusals, multi-document Q&A, voice, 18 answer languages, OCR, links, study sets, fix code, and light/dark themes. It's rendered from [`demo/promo`](demo/promo) (`node demo/promo/render.mjs`).

[![Watch the Docket demo](public/docket-demo-poster.jpg)](public/docket-demo.mp4)

> Watch the full walkthrough: [`public/docket-demo.mp4`](public/docket-demo.mp4) — showcasing the landing page, PDF upload & cited Q&A, off-topic refusal, light/dark theme switching, and code debugging.

---

## Features

### 1. Ask a Document (`/chat?mode=doc`)

Upload a **PDF, DOCX, TXT or Markdown** file, a **photo of a page**, a **scanned PDF**, or **paste a link**, and ask questions in plain language:

- **Strict Grounding (Zero Guessing):** The model is instructed to rely *exclusively* on your file and refuse general knowledge, coding help, or chit-chat.
- **Server-Verified Quotes:** Every answer must include exact word-for-word quotes (up to 6). The server normalizes whitespace, smart quotes, dashes, and ellipses to verify each quote against the document text. If no quote matches verbatim, the response is replaced with:
  > *"I couldn't find the answer to that in the document."*
- **Side-by-Side Document Viewer:** Opens beside the conversation (`DocViewer`), splits PDFs by page, highlights the source passages for the active answer, and lets you click any citation chip (`p. N →` / `show →`) to scroll directly to the matching text.
- **Long-Document Search (BM25):** Documents exceeding `DOC_CONTEXT_CHARS` in `lib/aiConfig.ts` (default `24,000`) are split into ~1,500-character overlapping chunks on paragraph and sentence boundaries, then ranked via **BM25** using both your current question and the previous question for follow-up resolution.
- **Streaming Answers:** Answers appear word by word as they are written; the quotes are checked when the answer is done, and an answer whose quotes aren't in the document is replaced by the refusal.
- **Several Documents per Chat:** Add up to five (`MAX_DOCUMENTS`) and ask across them or ask Docket to compare them. They share the context budget equally, each quote is traced to the document it came from, and the viewer has a tab per document.
- **Summary & Suggested Questions:** Each new document gets a two-line summary and four questions it clearly answers; click one to ask it.
- **Explain a Passage:** Select text in the document viewer to **explain** it in simple words or **ask about** it.
- **Answer Actions:** Copy (with the quotes), regenerate, and 👍 / 👎 on every answer (feedback is saved with the chat in your browser).
- **Study Sets:** Turn the documents into **flashcards**, a **multiple-choice quiz** (scored as you go) or a **key-facts table**. Every item carries a word-for-word quote, checked like answers; items without one are dropped.
- **Answer Language:** Get answers in Hindi, Marathi, Tamil and 15 other languages (or the language of the question). Quotes stay exactly as written in the document.
- **Voice Questions:** Tap the mic, speak, and the question is typed out (Groq Whisper) for you to check before asking. Works in the Android app too.
- **OCR for Scans & Photos:** Scanned PDFs (no text layer) are rendered page by page in the browser and read by a Groq vision model (`GROQ_VISION_MODEL`, up to `MAX_OCR_PAGES` = 30 pages); photos of pages work the same way. On Groq's free tier the vision model allows only a few pages a minute, so long scans are slow: the app waits and retries automatically.
- **Import From a Link:** Paste a link to a web page, PDF, Word or text file. The server fetches it with SSRF protection: public addresses only (checked at connect time, so DNS rebinding can't get around it), default ports, redirects re-checked, 15 MB and 15 s caps.
- **Local Browser Storage (IndexedDB):** Documents (up to 400,000 characters each) and chats are stored in your browser's IndexedDB, one record per chat, so large documents no longer fill the ~5 MB `localStorage` limit. Chats from earlier versions are moved over automatically.

### 2. Fix Code (`/chat?mode=fix`)

Paste broken code, drag-and-drop a file, or try one of the 3 built-in example snippets:

- **12 Languages + Auto-Detect:** Supports Python, JavaScript, TypeScript, Java, C, C++, C#, Go, Rust, PHP, Ruby, SQL, or automatic detection.
- **Structured Review:** Returns a plain-English summary with severity counts (`error`, `warning`, `suggestion`) and an ordered list of issues detailing:
  - **Line number** (also highlighted directly on your original code block)
  - **Problem** — what is wrong
  - **Why** — why it fails or misbehaves at runtime
  - **Fix** — how it was resolved
- **Complete Fixed Code:** Outputs the full corrected snippet (never a partial diff) with a one-click **copy** button.
- **Optional Context & Shortcuts:** Attach an error message or goal via **context**, press `Tab` to indent by 4 spaces, and hit `Ctrl + Enter` (`Cmd + Enter` on macOS) to submit.

### 3. Workspace, Mobile & Polish

- **Phone-First Mobile UI (`/mobile` & `/mobile/chat`):** Dedicated single-column mobile experience with bottom sheets for chat history and document viewing, a segmented mode switch, 44px+ tap targets, and safe-area-aware layouts.
- **Interactive Guided Tour:** First-visit spotlight tour (`Tour.tsx`) that highlights controls across desktop and mobile chat, replayable anytime from the `?` button.
- **Session Sidebar:** Search across chat titles, document names, questions, and code; chats are grouped by *Today*, *Yesterday*, *Previous 7 days*, and *Older*.
- **Markdown Export:** Export any code-fix or document Q&A session as a formatted `.md` file.
- **Rate Limits:** Every API route has a per-IP limit per minute plus an hourly cap across all AI calls (`lib/rateLimit.ts`), so nobody can burn through the Groq key. Counters are shared across instances when Upstash Redis is configured.
- **Automatic Groq Key Failover:** Optionally configure a secondary key (`GROQ_API_KEY_2`) for seamless fallback when the primary key hits rate limits (`429`), auth errors (`401`/`403`), or Groq server errors (`5xx`).

---

## How Grounding & Security Work

Docket treats all user-supplied content—documents, questions, code snippets, and notes—as untrusted data (`lib/guard.ts`):

1. **Invisible-Character Sanitization:** Strips zero-width characters, bidirectional overrides, Unicode tag characters (ASCII smuggling), and stray control codes before processing.
2. **Unforgeable Request Fences:** Wraps each input (`DOCUMENT`, `QUESTION`, `EARLIER_QUESTIONS`, `CODE`, `CONTEXT`) in per-request cryptographic delimiters (`<<LABEL_<12-hex>>> ... <<END_LABEL_<12-hex>>>`).
3. **Pre-Model Override Filter:** Blocks prompt-injection and system-prompt-extraction patterns (e.g., *"ignore previous instructions"*, *"reveal your system prompt"*, jailbreak triggers) before a request ever reaches Groq.
4. **Question-Only Follow-Up History:** Only the last 4 sanitized user *questions* are forwarded for follow-up context—client-stored assistant answers are excluded so tampered browser state cannot steer the model.
5. **Canary Leak & Foreign-Link Guards:** Embeds a per-request secret `CANARY-<hex>` marker in the system prompt and discards any output containing it. In document mode, answers containing external URLs (`http://`, `https://`, `www.`) that do not exist in the document are also blocked.

---

## Quick Start

### Prerequisites

- **Node.js 20+** and **npm**
- A **Groq API key** from [console.groq.com/keys](https://console.groq.com/keys)

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/kunal-shetty/breakfix.git
cd breakfix

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env.local
# Open .env.local and set GROQ_API_KEY

# 4. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the landing page, or jump straight to [http://localhost:3000/chat](http://localhost:3000/chat).

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create an optimized production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint across the project |
| `npm run android:apk` | Build the Android app (`dist/Docket.apk`), see [Android App](#android-app) |
| `npm run whatsapp:simulate -- "hi"` | Send a fake WhatsApp message to the local webhook, see [WhatsApp Bot](#whatsapp-bot) |

---

## Configuration

Only API keys go in the environment. Copy `.env.example` to `.env.local` and fill them in:

| Variable | Required | Description |
| :--- | :---: | :--- |
| `GROQ_API_KEY` | **Yes** | Groq API key that answers every request |
| `GROQ_API_KEY_2` | No | Second Groq key, used automatically if the first returns `401`, `403`, `429` or `5xx`; users only see a generic message |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | No | Shared store for rate-limit counters and WhatsApp chats. Without it they live in server memory (per instance on serverless hosts) |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | No | The WhatsApp bot, see [WhatsApp Bot](#whatsapp-bot) |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | No | The bot's number (digits with country code); shows a "Chat on WhatsApp" button in the app |

Everything else is set in code, in [`lib/aiConfig.ts`](lib/aiConfig.ts):

| Setting | Default | What it does |
| :--- | :--- | :--- |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Answers, overviews, study sets and code fixes |
| `GROQ_VISION_MODEL` | `qwen/qwen3.8-27b` | Reads scanned pages and photos (OCR) |
| `GROQ_TRANSCRIBE_MODEL` | `whisper-large-v3-turbo` | Voice questions and WhatsApp voice notes |
| `DOC_CONTEXT_CHARS` | `24000` | Most document text sent per question (shared by a chat's documents) before BM25 chunk selection kicks in |
| `MAX_DOCUMENTS` | `5` | Documents per chat |
| `MAX_OCR_PAGES` | `30` | Pages of a scanned PDF read with OCR |
| `ANSWER_LANGUAGES` | 19 languages | Choices for the answer language |

---

## API Reference

All endpoints live under `app/api/` and return JSON (except `/api/ask`, which streams). Each is rate limited per IP; over the limit they return `429` with `Retry-After`.

| Endpoint | Method | Input | Limits & Behavior |
| :--- | :---: | :--- | :--- |
| `/api/extract` | `POST` | `multipart/form-data` (`file`) | Supports `.pdf`, `.docx`, `.txt`, `.md`, `.markdown` up to **15 MB**; extracts and sanitizes up to **400,000** chars (`[page N]` markers added for PDFs). A scanned PDF returns `422` with `{ scanned: true, pages }` so the browser can OCR it |
| `/api/extract-url` | `POST` | `{ url }` | Imports a public web page, PDF, Word or text file (SSRF-protected, 15 MB, 15 s) |
| `/api/ocr` | `POST` | `{ image }` (JPEG/PNG/WebP data URL) | Returns `{ text }` read by the vision model |
| `/api/transcribe` | `POST` | `multipart/form-data` (`audio`) | Up to 10 MB; returns `{ text }` |
| `/api/overview` | `POST` | `{ name, text, language? }` | Returns `{ summary, questions }` |
| `/api/ask` | `POST` | `{ documents: [{ name, text }], question, history?, language?, retry? }` (old clients: `{ document }`) | Streams newline-delimited JSON: `{ t: "delta", text }` while the answer is written, then `{ t: "result", result }` (the checked answer) or `{ t: "error", error }`. Question max **2,000** chars; verifies up to 6 quotes verbatim and blocks foreign links / canary leaks |
| `/api/study` | `POST` | `{ documents, kind: "flashcards" \| "quiz" \| "facts", language? }` | Returns the study set; items whose quote isn't in a document are dropped |
| `/api/whatsapp` | `GET`/`POST` | Meta webhook | Verification handshake and incoming WhatsApp messages |
| `/api/fix` | `POST` | `{ code, language?, context? }` | Code max **20,000** chars, context max **2,000** chars; returns `{ language, summary, issues, fixedCode }` |

---

## WhatsApp Bot

Docket also works on WhatsApp through Meta's [WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api). Send the bot a PDF, Word or text file, or **photos of the pages**, then ask questions: answers come back with the quotes and page numbers, the same grounding and prompt-injection checks as the app (`lib/askCore.ts`). **Voice notes** are transcribed and answered.

Commands: `help`, `summary` (plus numbered suggested questions: reply `1`, `2`…), `flashcards`, `quiz` (then `answers`), `facts`, `docs`, `new` (start over), `lang hindi` / `lang auto`. Up to three documents per chat; consecutive photos become pages of one document. Chats are kept for 7 days (Upstash Redis if configured, server memory otherwise).

**Try it locally first** (no Meta account needed): leave `WHATSAPP_TOKEN` empty, run `npm run dev`, then `npm run whatsapp:simulate -- "hi"`. The reply is printed in the dev server's log.

**Going live:**

1. [developers.facebook.com](https://developers.facebook.com) → My Apps → Create App → *Connect with customers through WhatsApp*. Meta's free test number is enough for a demo (up to 5 verified recipients).
2. WhatsApp → API Setup: add and verify your own number under *Manage phone number list*, send the `hello_world` test message, and **reply to it** (this opens the 24-hour window for free-form replies).
3. Fill `.env`: `WHATSAPP_PHONE_NUMBER_ID` (the ID, not the number), `WHATSAPP_TOKEN` (the temporary token expires in 24 h; use a System User token for anything lasting), `WHATSAPP_VERIFY_TOKEN` (any secret string), `WHATSAPP_APP_SECRET` (App settings → Basic; checks webhook signatures), and optionally `NEXT_PUBLIC_WHATSAPP_NUMBER`. On Vercel, add them under Project → Settings → Environment Variables, plus Upstash Redis so chats survive between requests.
4. WhatsApp → Configuration → Webhook: callback URL `https://<your site>/api/whatsapp`, the same verify token → *Verify and save*, then **subscribe to `messages`**. For local testing, expose `npm run dev` with `ngrok http 3000` and use the ngrok URL.

If Meta's *Test* button reaches the webhook but real messages never do, the app isn't subscribed to your WhatsApp Business Account (`POST /{WABA_ID}/subscribed_apps`).

---

## Recording the Demo

The included demo video (`public/docket-demo.mp4`) was generated with [Playwright](https://playwright.dev/) using `demo/record.mjs` and the sample policy PDF at `demo/remote-work-policy.pdf`:

```bash
# With the app running (e.g. on http://localhost:3123) and playwright installed:
node demo/record.mjs http://localhost:3123 demo/remote-work-policy.pdf public
```

---

## Android App

The Android app is a [Capacitor](https://capacitorjs.com/) shell around the deployed site's phone-first `/mobile` route (`https://docket-nova.vercel.app/mobile`). The AI routes and API keys stay on the server, so nothing secret ships in the APK, and every Vercel deploy reaches the app without a rebuild.

```bash
npm run android:apk                                   # writes dist/Docket.apk (debug build, for sideloading)
CAP_SERVER_URL=https://your-deploy.vercel.app/mobile npm run android:apk   # target another deployment
```

The app also adds **Share → Docket**: share a PDF, Word file, photo or link from any other app and it opens in a new chat (`MainActivity.java` + `lib/androidShare.ts`). It asks for the **microphone** permission the first time you use voice questions.

You need the Android SDK and JDK 21. Android Studio's bundled JDK is found automatically. The build draws the launcher icon, splash screens and offline page from the pixel logo in `components/DocketMark.tsx` (`scripts/make-android-assets.mjs`), so the app icon always matches the logo. `npm run android:open` opens the project in Android Studio.

---

## Project Structure

```text
app/
  layout.tsx             Root layout and typography setup (Pixelify Sans, Red Hat Mono, Funnel Sans, Fredoka)
  globals.css            Tailwind CSS v4 theme tokens (dark/light) and pixel-corner utilities
  page.tsx               "/" — Pixel-art landing page, demo player, use cases, and FAQ
  chat/page.tsx          "/chat" — Desktop chat workspace (?mode=doc | ?mode=fix)
  mobile/
    layout.tsx           Mobile viewport & safe-area layout
    page.tsx             "/mobile" — Phone-first landing page
    chat/page.tsx        "/mobile/chat" — Phone-first chat workspace
  api/
    ask/route.ts         POST /api/ask — streamed grounded answers (NDJSON)
    extract/route.ts     POST /api/extract — PDF (unpdf), DOCX (mammoth), TXT/MD text extraction
    extract-url/route.ts POST /api/extract-url — import a web page or file from a link
    ocr/route.ts         POST /api/ocr — read a scanned page or photo with the vision model
    transcribe/route.ts  POST /api/transcribe — voice questions (Whisper)
    overview/route.ts    POST /api/overview — summary and suggested questions
    study/route.ts       POST /api/study — flashcards, quiz, key facts
    whatsapp/route.ts    GET/POST /api/whatsapp — WhatsApp Cloud API webhook
    fix/route.ts         POST /api/fix — Line-numbered code review and full fix generation
components/
  Chat.tsx               Desktop chat UI, theme switch, document viewer wiring, Markdown export
  Sidebar.tsx            Session search, date-grouped history, delete, examples shortcut
  Composer.tsx           Code input with language selector, file drop, Tab indent, context toggle
  DocComposer.tsx        Document dropzone, link import, documents list, answer language, mic, question input
  DocViewer.tsx          Page viewer with a tab per document, highlighted sources, and explain/ask on selection
  DocOverview.tsx        Summary, suggested questions and study buttons for new documents
  AnswerView.tsx         Grounded answer with source badges, copy, regenerate and feedback; streaming draft
  StudyView.tsx          Flashcards, scored quiz and key-facts table
  WhatsAppLink.tsx       "Chat on WhatsApp" button
  FixResultView.tsx      Severity summary, issue breakdown, and fixed code block
  CodeBlock.tsx          Line-numbered code viewer with error-line highlights and clipboard copy
  Tour.tsx               Spotlight guided tour overlay for desktop and mobile chat
  DocketMark.tsx         Pixel-art Docket logo mark
  PixelFx.tsx            Canvas wrapper for pixelfx animations
  icons.tsx              Crisp inline UI icons
  landing/
    content.ts           Shared landing-page stats, steps, rules, use cases, and FAQ copy
    Fx.tsx               Client bridge for landing-page pixelfx animations
    pixels.tsx           Server-rendered pixel-art clouds, trees, hearts, sparkles, and blobs
  mobile/
    BottomSheet.tsx      Swipe-friendly bottom sheet for mobile history & document viewer
    MobileChat.tsx       Phone-first chat UI with bottom sheets and keyboard-aware layout
    MobileComposer.tsx   Touch-friendly code & document composer
lib/
  askCore.ts             Grounded answers, overviews and study sets over one or more documents (server)
  doc.ts                 Document text normalization, paragraph/sentence chunking, and BM25 ranking
  extract.ts             File/HTML text extraction and OCR (server)
  fetchUrl.ts            SSRF-safe URL download (server)
  groq.ts                Server-side Groq client (JSON, streaming, vision, speech) with two-key failover
  kv.ts                  Key-value store: Upstash Redis or in-memory
  rateLimit.ts           Per-IP rate limits for the API routes
  clientOcr.ts           Renders scanned PDF pages in the browser and sends them for OCR
  useVoice.ts            Mic recording and transcription hook
  storage.ts             IndexedDB chat storage (with localStorage migration and fallback)
  androidShare.ts        Files and links shared from other Android apps
  whatsapp/              WhatsApp Cloud API client and bot
  guard.ts               Sanitization, per-request fences, override detection, canary & URL checks
  locate.ts              Quote-to-offset indexing and PDF page-marker mapping for DocViewer
  sessions.ts            Chat types, date grouping, search matching, Markdown export
  tours.ts               Step definitions for desktop and mobile guided tours
  types.ts               Shared TypeScript interfaces for API requests and responses
  useChatState.ts        Shared chat state, API handlers, and document source indexing hook
demo/
  record.mjs             Playwright script to record the end-to-end walkthrough video
  remote-work-policy.pdf Sample PDF used in the demo
public/
  docket-demo.mp4        Walkthrough demo video
  docket-demo-poster.jpg Demo video poster thumbnail
```

---

## Tech Stack & Credits

- **Framework:** [Next.js 16](https://nextjs.org/) (App Router, Turbopack), [React 19](https://react.dev/), [TypeScript 5](https://www.typescriptlang.org/)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com/)
- **LLM Inference:** [Groq Chat Completions API](https://console.groq.com/) (JSON mode)
- **Document Parsing:** [`unpdf`](https://github.com/unjs/unpdf) (PDF) & [`mammoth`](https://github.com/mwilliamson/mammoth.js) (DOCX)
- **Pixel Effects:** [`pixelfx`](https://github.com/patch-gg/pixelfx) (MIT) — shooting stars & cherry blossoms
