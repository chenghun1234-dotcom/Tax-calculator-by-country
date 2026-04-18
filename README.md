# Global Tax & Compliance API

A production-ready, zero-cost architecture for global tax calculation, optimized for RapidAPI monetization.

## Features
- **USA**: Zip Code based indexing for state/local sales tax.
- **South Korea**: standard 10% VAT with automated metadata.
- **Japan**: Intelligent classification of "Reduced Tax Rate" (8%) vs "Standard Rate" (10%) using **Groq/Cerebras** for ultra-low latency.
- **Automation**: GitHub Actions + **Gemini 1.5 Flash** for weekly tax law scraping and DB updates.

## Architecture
- **Backend**: Supabase Edge Functions (Deno).
- **Inference Engines**:
  - **Gemini Flash**: For background law analysis and DB updates.
  - **Groq / Cerebras**: For real-time classification in the API request path.
- **Database**: Supabase PostgreSQL.

## Deployment Instructions

### 1. Supabase Setup
1. Create a new Supabase project.
2. Run the SQL settlement script in `supabase/migrations/20260418000000_init.sql`.
3. Set the following secrets in your Supabase project:
   - `GROQ_API_KEY`: Your API key from Groq.
   - `CEREBRAS_API_KEY`: Your API key from Cerebras (Optional fallback).

### 2. GitHub Actions Setup
1. Add the following repository secrets:
   - `SUPABASE_URL`: Your project URL.
   - `SUPABASE_SERVICE_ROLE_KEY`: Your service role key.
   - `GEMINI_API_KEY`: Your Google Gemini API key.
2. The `tax_update.yml` workflow will automatically run every Sunday.

### 3. RapidAPI Integration
1. Upload `docs/openapi.json` to the RapidAPI Hub.
2. Set your Supabase Edge Function URL as the target endpoint.
3. Configure monetization plans (Pro/Enterprise).

## Performance Optimization
This API uses **Groq** for classification to ensure response times are under 300ms, making it suitable for enterprise-grade payment modules.
