# AI Legal & Startup Assistant

A browser-based RAG (Retrieval-Augmented Generation) application for legal research and business consulting, built with Next.js 16, Clerk authentication, Supabase, and PDF.js.

## 🚀 Quick Start

### Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser.

### Environment Variables

Create `.env.local` from template:

```bash
cp .env.template .env.local
```

Edit `.env.local` with your keys (see below).

## 📋 Features

- **Dual Role Support**: Lawyer (legal/IPC/Constitution) and Founder (GST/startup/business)
- **Local RAG Pipeline**: PDF parsing, chunking, and retrieval entirely in-browser
- **User Authentication**: Clerk OAuth with persistent chat history
- **Database**: Supabase for chat/message storage
- **Smart Retrieval**: Section-aware, numeric-aware keyword scoring
- **Multi-question Support**: Handles compound questions with "and"/"also"

## 🔧 Deployment to Vercel

See [DEPLOYMENT.md](DEPLOYMENT.md) for complete step-by-step guide.

### Quick Deploy

```bash
# Set up environment variables in Vercel dashboard
# Or use the deploy script:
./deploy.sh production
```

### Required Environment Variables

| Variable | Description | Source |
|----------|-------------|--------|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk frontend key | [clerk.com](https://clerk.com/dashboard) |
| `CLERK_SECRET_KEY` | Clerk backend key | [clerk.com](https://clerk.com/dashboard) |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | [supabase.com](https://supabase.com/dashboard) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key | [supabase.com](https://supabase.com/dashboard) |
| `NEXT_PUBLIC_GEMINI_API_KEY` | Google AI API key | [makersuite.google.com](https://makersuite.google.com/app/apikey) |

## 🗄️ Database Setup

Run `supabase_schema.sql` in your Supabase SQL editor.

Tables: `profiles`, `chats`, `messages`  
RLS (Row Level Security): Enabled

## 📄 PDF Files

Place PDFs in `public/docs/`:

```
public/docs/lawyer/constitution.pdf
public/docs/lawyer/ipc.pdf
public/docs/lawyer/companies_act.pdf
public/docs/founder/gst.pdf
public/docs/founder/startup_guide.pdf
```

## 🏗️ Architecture

```
Client (Next.js/React)
  │
  ├─ Clerk OAuth (Authentication)
  ├─ Supabase (Chat/Message storage)
  ├─ PDF.js (Browser PDF parsing)
  └─ Local RAG (Keyword retrieval + extractive summarization)
```

## 🎯 How It Works

1. **User signs up** → Selects role (lawyer/founder)
2. **Profile created** → Role stored in Supabase
3. **PDFs loaded** → Parsed client-side with PDF.js, chunked, cached in localStorage
4. **Question asked** → Tokenized, scored against chunks
5. **Context retrieved** → Top 3 relevant chunks selected
6. **Answer generated** → Extractive summarization with role-specific framing
7. **Chat saved** → Stored in Supabase with persistence

## 🔍 RAG Pipeline

- **Chunking**: ~900 chars with 20% overlap
- **Scoring**: Whole-word keyword matching + numeric/section priority
- **Stop words**: Filtered (a, an, the, etc.)
- **Deduplication**: Across chunks and sentences

## 📚 Learn More

- [Next.js Documentation](https://nextjs.org/docs)
- [Clerk Documentation](https://clerk.com/docs)
- [Supabase Documentation](https://supabase.com/docs)
- [PDF.js Documentation](https://mozilla.github.io/pdf.js/)

## 🛡️ Security

- Clerk OAuth for authentication
- Supabase Row Level Security (RLS)
- Client-side only PDF parsing
- No server-side secrets in client bundle

## 📄 License

MIT
