#!/bin/bash
# deploy.sh - Quick deployment script for AI Legal Assistant
# Usage: ./deploy.sh [production|preview]

set -e

ENV=${1:-preview}

echo "🚀 Deploying AI Legal & Startup Assistant to $ENV..."
echo ""

# Check if .env.local exists
if [ ! -f .env.local ]; then
    echo "⚠️  .env.local not found!"
    echo "Please copy .env.template to .env.local and fill in values:"
    echo "  cp .env.template .env.local"
    exit 1
fi

# Check for required environment variables
echo "🔍 Checking environment variables..."
required_vars=(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"
    "CLERK_SECRET_KEY"
    "NEXT_PUBLIC_SUPABASE_URL"
    "NEXT_PUBLIC_SUPABASE_ANON_KEY"
)

for var in "${required_vars[@]}"; do
    if ! grep -q "$var=" .env.local; then
        echo "❌ Missing: $var"
        exit 1
    fi
done
echo "✅ All required variables present"
echo ""

# Build the application
echo "🏗️  Building application..."
npm run build
echo "✅ Build completed"
echo ""

# Deploy to Vercel
if [ "$ENV" == "production" ]; then
    echo "🚢 Deploying to PRODUCTION..."
    vercel --prod
else
    echo "🚢 Deploying to PREVIEW..."
    vercel
fi

echo ""
echo "✅ Deployment complete!"
echo ""
echo "📋 Next steps:"
echo "   1. Configure Clerk allowed URLs (if first deploy)"
echo "   2. Set up Supabase database schema"
echo "   3. Upload PDF files to public/docs/"
echo "   4. Test authentication and chat functionality"
