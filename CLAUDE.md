# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Health Calculator MCP Server** - A dual-protocol health metrics server that provides both MCP (Model Context Protocol) and HTTP/REST interfaces for tracking activities and meals, calculating energy efficiency metrics.

The server can run in two modes:
- **MCP Mode** (`npm run mcp`): Exposes tools for Claude Desktop integration
- **HTTP Mode** (default): Runs as REST API server on port 3000 for Raycast integration

## Architecture

### Core Logic
All business logic is implemented in "Core" functions (`*Core`) in `src/index.ts` that are shared between both protocols:
- `logActivityCore(input)` - Analyzes natural language activity input via Claude API, calculates duration/distance, stores in Supabase
- `logMealCore(calories)` - Records calorie intake to Supabase
- `calculateEfficiencyCore()` - Computes fuel efficiency (km per liter) for today with ranking system

**Key calculations:**
- Fuel efficiency = km ÷ (calories / 200) - Dead miles (-5km penalty)
- Ranking system: アスリート級 (20+), 超優秀 (15-19), 優秀 (10-14), 良好 (7-9), 普通 (5-6), 要改善 (<5)

### MCP Integration
- Uses `@modelcontextprotocol/sdk` to expose three tools to Claude Desktop
- Tools mirror the HTTP endpoints for feature parity
- Activated via `--mcp` command line flag

### HTTP API
- Built with Hono framework and `@hono/node-server`
- CORS enabled for local development
- REST endpoints:
  - `GET /` - Health check
  - `POST /api/activity` - Log activity from natural language
  - `POST /api/meal` - Log meal calories
  - `GET /api/efficiency` - Get today's efficiency metrics
  - `GET /api/today` - Get all today's activities and meals

### External Dependencies
- **Supabase** (`@supabase/supabase-js`) - Database for activities/meals tables
- **Anthropic Claude API** (`@anthropic-ai/sdk`) - Activity analysis (currently unimplemented - see known issues)
- **Hono** - HTTP framework
- **TypeScript** - Language

## Development Commands

```bash
# Install dependencies
npm install

# Development (HTTP mode with auto-reload)
npm run dev

# MCP Server mode (for Claude Desktop)
npm run mcp

# Build TypeScript to JavaScript
npm build

# Production (run compiled JavaScript)
npm start
```

## Known Issues & Incomplete Code

### Critical Implementation Gaps
1. **Missing Claude API Integration** - `claudeAnalyze()` function is called but not defined
   - Needs to parse natural language activity input (e.g., "jogged 30 minutes")
   - Should return `{ activity: string, duration: number, km: number }`
   - Uses `@anthropic-ai/sdk` for Claude API

2. **Missing Supabase Initialization** - `supabase` client is used globally but never initialized
   - Requires environment variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY`
   - Must create/initialize client with `createClient(url, key)`

3. **Missing Environment Configuration** - No `.env` file or environment setup documented
   - Needs Supabase credentials
   - Needs Anthropic API key (if using Claude API)

### Code Quality Issues
- Error handling is minimal (basic try-catch returning generic error messages)
- No input validation beyond TypeScript types
- No logging beyond console.log
- No unit tests

## Environment Setup (Required)

Before running:
1. Set up Supabase project with tables:
   - `activities` (date, activity_type, duration_minutes, km_earned, created_at)
   - `meals` (date, calories, created_at)

2. Create `.env` file (or set environment variables):
   ```
   SUPABASE_URL=your_supabase_url
   SUPABASE_ANON_KEY=your_anon_key
   ANTHROPIC_API_KEY=your_claude_api_key
   ```

3. Install dependencies: `npm install`

## Type System

- Using TypeScript 5.6.0 with strict mode (recommended)
- No tsconfig.json provided - should be created with:
  ```json
  {
    "compilerOptions": {
      "target": "ES2020",
      "module": "ES2020",
      "moduleResolution": "node",
      "strict": true,
      "esModuleInterop": true,
      "skipLibCheck": true,
      "forceConsistentCasingInFileNames": true,
      "outDir": "./dist"
    },
    "include": ["src"]
  }
  ```

## Commit Message Guidelines

- Use imperative mood: "Add feature" not "Added feature"
- Use Japanese in commit messages (project preference)
- Follow conventional commits format: `type(scope): description`
- Examples: `feat(activity): Add Claude API integration`, `fix(efficiency): Correct dead miles calculation`
