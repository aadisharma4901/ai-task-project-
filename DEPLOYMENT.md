# Production Deployment Guide - AI Legal & Startup Assistant

## Overview
This is a Next.js 16 application deployed on Vercel with Clerk authentication, Supabase database, and Google Gemini AI integration.

## Environment Variables Required

### 1. Clerk Authentication (Authentication & User Management)
- `CLERK_SECRET_KEY` - Clerk secret key (server-side)
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` - Clerk publishable key (client-side)

**Where to get:** https://clerk.com dashboard → API Keys

### 2. Supabase (Database for Chats, Messages, Profiles)
- `NEXT_PUBLIC_SUPABASE_URL` - Your Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` - Supabase anonymous/public API key

**Where to get:** https://supabase.com dashboard → Project → Settings → API

### 3. Google Gemini (AI Model for Text Generation)
- `NEXT_PUBLIC_GEMINI_API_KEY` - Google AI API key

**Where to get:** https://makersuite.google.com/app/apikey or Google Cloud Console → AI Studio

### 4. Optional: PDF Storage (If hosting PDFs on CDN)
The app currently references local PDF files at:
- `/docs/lawyer/constitution.pdf`
- `/docs/lawyer/ipc.pdf`
- `/docs/lawyer/companies_act.pdf`
- `/docs/founder/gst.pdf`
- `/docs/founder/startup_guide.pdf`

If you want to host these externally, update `src/lib/pdf.ts` ROLE_PDFS URLs.

## Local Setup (.env.local)

Create a `.env.local` file in the project root:

```bash
# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_xxx
CLERK_SECRET_KEY=sk_test_xxx

# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# Google Gemini AI
NEXT_PUBLIC_GEMINI_API_KEY=AIzaSy...
```

## Database Schema (Supabase)

The application requires 3 tables in Supabase:

### 1. `profiles` table
```sql
create table profiles (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id),
  role text not null check (role in ('lawyer', 'founder')),
  experience text,
  purpose text,
  created_at timestamp with time zone default timezone('utc'::text, now())
);

create index idx_profiles_user_id on profiles (user_id);
```

### 2. `chats` table
```sql
create table chats (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id),
  title text not null default 'New Chat',
  created_at timestamp with time zone default timezone('utc'::text, now())
);

create index idx_chats_user_id on chats (user_id);
```

### 3. `messages` table
```sql
create table messages (
  id uuid primary key default uuid_generate_v4(),
  chat_id uuid not null references chats(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamp with time zone default timezone('utc'::text, now())
);

create index idx_messages_chat_id on messages (chat_id);
create index idx_messages_user_id on messages (chat_id, created_at);
```

### Enable RLS (Row Level Security)
```sql
-- Profiles
alter table profiles enable row level security;
create policy "Users can view own profile" on profiles
  for select using (auth.uid() = user_id);
create policy "Users can insert own profile" on profiles
  for insert with check (auth.uid() user_id);
create policy "Users can update own profile" on profiles
  for update using (auth.uid() = user_id);

-- Chats
alter table chats enable row level security;
create policy "Users can view own chats" on chats
  for select using (auth.uid() = user_id);
create policy "Users can insert own chats" on chats
  for insert with check (auth.uid() = user_id);

-- Messages
alter table messages enable row level security;
create policy "Users can view own chat messages" on messages
  for select using (
    chat_id in (select id from chats where user_id = auth.uid())
  );
create policy "Users can insert own messages" on messages
  for insert with check (
    chat_id in (select id from chats where user_id = auth.uid())
  );
```

## Vercel Deployment Steps

### Step 1: Push to GitHub
```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/yourusername/ai-legal-assistant.git
git push -u origin main
```

### Step 2: Import Project to Vercel

1. Go to https://vercel.com/new
2. Click "Import Git Repository"
3. Select your GitHub repository
4. Configure settings:
   - **Framework**: Next.js (auto-detected)
   - **Build Command**: `npm run build`
   - **Install Command**: `npm install`
   - **Output Directory**: (default)
   - **Root Directory**: (leave empty)

### Step 3: Add Environment Variables in Vercel

1. In Vercel project dashboard → Settings → Environment Variables
2. Add each variable:

| Variable Name | Value | Environment |
|--------------|-------|-------------|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Your Clerk key | Production, Preview, Development |
| `CLERK_SECRET_KEY` | Your Clerk secret | Production, Preview, Development |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase URL | Production, Preview, Development |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Your Supabase anon key | Production, Preview, Development |
| `NEXT_PUBLIC_GEMINI_API_KEY` | Your Gemini API key | Production, Preview, Development |

3. Click "Add" for each variable
4. Click "Deploy" to trigger a new deployment

### Step 4: Configure Clerk Allowed URLs

1. Go to Clerk Dashboard → Settings → Domains
2. Add your Vercel preview domains:
   - `https://your-project-abc123.vercel.app`
3. Set production domain:
   - `https://your-project.vercel.app`

### Step 5: Configure Supabase CORS (if needed)

1. Go to Supabase Dashboard → Auth → Settings
2. Add authorized origins:
   - `https://your-project.vercel.app`
   - `https://your-project-abc123.vercel.app`

## PDF Files Setup

### Option A: Include PDFs in Repository (Recommended for production)

1. Create directories:
```bash
mkdir -p public/docs/lawyer
mkdir -p public/docs/founder
```

2. Place PDF files:
   - `public/docs/lawyer/constitution.pdf`
   - `public/docs/lawyer/ipc.pdf`
   - `public/docs/lawyer/companies_act.pdf`
   - `public/docs/founder/gst.pdf`
   - `public/docs/founder/startup_guide.pdf`

3. The app will automatically serve them from `/docs/...` path

### Option B: Host PDFs on CDN

Update `src/lib/pdf.ts` line 7-14:
```typescript
const ROLE_PDFS: Record<Role, string[]> = {
  lawyer: [
    "https://your-cdn.com/lawyer/constitution.pdf",
    "https://your-cdn.com/lawyer/ipc.pdf",
    "https://your-cdn.com/lawyer/companies_act.pdf",
  ],
  founder: [
    "https://your-cdn.com/founder/gst.pdf",
    "https://your-cdn.com/founder/startup_guide.pdf",
  ],
};
```

## Post-Deployment Verification

### 1. Test Authentication
- Visit your deployed URL
- Click "Sign In" → Should open Clerk modal
- Sign up with email → Should redirect to onboarding
- Complete onboarding → Should redirect to chat

### 2. Test Database Connectivity
- In your Supabase dashboard, check:
  - `profiles` table has a new entry
  - `chats` table has a new entry
  - `messages` table updates when you chat

### 3. Test PDF Loading
- In the chat interface, check browser console:
  - Should see `[pdf] extracted text length` logs
  - Should see `[pdf] cached chunks` logs
- No 404 errors for PDF files

### 4. Test Chat Functionality
- Send a legal question (lawyer role)
  - Should search law-related chunks
  - Should return formatted answer with sources
- Send a business question (founder role)
  - Should search business-related chunks
  - Should return formatted answer with sources

### 5. Test Role Switching
- Create a new browser incognito session
- Sign up as founder
- Verify you get founder-specific prompts and PDF sources

## Monitoring & Maintenance

### Vercel Analytics
- Monitor deployments: https://vercel.com/dashboard
- View deployment logs for errors
- Track performance metrics

### Supabase Monitoring
- Check database size and row counts
- Monitor API request rates
- Review auth sign-in logs

### Error Tracking
The app logs to browser console:
- `[rag] queryWords` - Query tokenization
- `[rag] chunk scores` - RAG scoring debug
- `[rag] selected chunks` - Selected context
- `[pdf] extracted text length` - PDF parsing status
- `[pdf] cached chunks` - Cache status

## Troubleshooting

### Issue: Clerk redirect loop
**Solution:** Add your Vercel domain to Clerk → Settings → Domains (Allowed URLs)

### Issue: Supabase connection errors
**Solution:** 
1. Verify `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are correct
2. Check Supabase CORS settings include your Vercel domain

### Issue: PDFs not loading (404)
**Solution:**
1. Verify PDFs are in `public/docs/` directory
2. Check Vercel build includes PDF files
3. Or update URLs to absolute CDN paths

### Issue: Gemini API key not working
**Solution:**
1. Verify `NEXT_PUBLIC_GEMINI_API_KEY` is set
2. Check Google AI Studio quota (free tier available)
3. Note: Current implementation uses local summarization, not Gemini API

## Security Best Practices

1. **Never commit `.env.local`** - Already in `.gitignore`
2. **Use Supabase RLS** - Row Level Security enabled (see schema above)
3. **Rotate keys regularly** - Especially Clerk secret key and Supabase service role
4. **Monitor API usage** - Set up alerts for Gemini API and Supabase
5. **Enable 2FA** - On Clerk, Supabase, and Vercel accounts

## Scaling Considerations

### For High Traffic:
1. **PDF Caching** - Currently browser localStorage (per user)
   - Could move to Supabase storage for shared cache
2. **Database indexing** - Already indexed on `user_id` and `chat_id`
3. **Vercel Edge Functions** - Next.js automatically uses edge runtime
4. **CDN for PDFs** - Use Cloudflare or AWS CloudFront

### Database Limits:
- **Supabase Free Tier**: 500 MB storage, 2M API calls/month
- **Vercel Hobby**: 100 GB-hours serverless execution, 1 TB bandwidth/month

## Cost Estimation

| Service | Free Tier | Estimated Cost (100 users/month) |
|---------|-----------|-----------------------------------|
| Vercel | Free | $0 - $20 (Pro features) |
| Supabase | Free | $0 - $25 (if exceeding free tier) |
| Clerk | Free (up to 1k MAU) | $0 - $40 |
| Gemini API | Free tier available | $0 - $5 (if used) |
| **Total** | **$0** | **$0 - $90/month** |

## Support & Resources

- **Next.js Docs**: https://nextjs.org/docs
- **Clerk Docs**: https://clerk.com/docs
- **Supabase Docs**: https://supabase.com/docs
- **Vercel Docs**: https://vercel.com/docs
- **Google Gemini API**: https://ai.google.dev/docs

## Emergency Rollback

If deployment has issues:

```bash
# Revert to previous deployment (Vercel)
vercel rollback [deployment-url]

# Or manually revert code
git revert HEAD
git push
```

Vercel keeps all deployment history for instant rollback.

---

**Last Updated**: 2026-04-28  
**Version**: 1.0.0