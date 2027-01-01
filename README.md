# RESUMIND AI

**Your Resume. Your Skills. Your Next Opportunity.**

[Open the career workspace](https://resumind-ai-elango.vercel.app/) · [Audit and test results](docs/verification.md)

A job description lists requirements but rarely explains how to demonstrate them. RESUMIND connects recognized requirements to lines in a resume, shows the scoring calculation, and gives candidates a place to edit, practice and track applications.

![Landing page](docs/home.jpg)

### Try it

Choose **Analyze my resume → Try example → Compare a job**. Edit the description to see live overlap, then calculate the weighted results. Expand a category to inspect the evidence. Use the builder to edit sections, reorder them and export a Word file or print to PDF.

Guests can analyze text, PDF and DOCX files. Sign in to save reports and versions, track applications, practice interview answers or chat with Gemini. The AI buttons send selected text to Google. Review all edits before applying them.

![Job comparison using a synthetic engineering resume](docs/match.jpg)

### Architecture

```mermaid
flowchart TD
  UI[Browser workspace] --> F[Flask API]
  UI --> A[Supabase Auth]
  UI --> D[PostgreSQL with RLS]
  UI --> S[Private Storage]
  F --> P[PDF and DOCX extraction]
  P --> M[Evidence and scoring]
  F --> A
  F --> Q[Postgres quota and metrics]
  F --> G[Gemini]
```

- **app.py** serves the workspace, versioned API, upload and Word export. The original /api/analyze endpoint remains for basic skills comparisons.
- **analysis_engine.py** parses labeled sections and calculates coverage. Required skills have 35 points, experience 25, education 15, projects 15 and keywords 10. Introductory mentions earn half credit. Categories without targets are excluded and weights normalized. When only preferred skills are recognized they become the comparison set. A stated years requirement accounts for half the experience component. Degree matching checks labels, without inferring equivalencies. The keyword component uses up to 80 distinct longer terms.
- **services.py** validates provider output, retries selected errors and connects to Supabase with a user token. The model never sets the score.
- **templates/** and **static/** contain the responsive client and a pinned copy of Supabase JS 2.121.0 with its license. **supabase/migrations/** contains the original schema and quota definitions.
- **tests/** contains Flask tests, a browser journey and database checks.

### Local setup

Use Python 3.12 and Node 24 for the optional browser and PostgreSQL tests.

```sh
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Visit http://127.0.0.1:5000. On Windows activate with .venv\\Scripts\\activate. Export variables listed in .env.example into the process before starting. Only the Supabase URL and publishable key are intended for browser use. Keep GEMINI_API_KEY in server secrets. GEMINI_MODEL is optional. No service role is required.

### Database and release

The Mumbai production database already has resumind_core and ai_quota. Do not replay the snapshots there. For a new isolated development database, apply 001.sql then 002.sql once. Configure the Auth site URL, allowed recovery URLs and email verification. Assign the admin role only through trusted app_metadata. Never grant it via editable profile metadata.

Deploy the repository root as Flask to the existing resumind-ai-elango project on Vercel. Preserve the production variables. Check /api/v1/health and exercise both an ordinary and admin account. This release was deployed from source files. Git auto-deployment is not assumed.

### Testing

```sh
pip install reportlab
python -m unittest discover -s tests -v
npm install --no-save @playwright/test @sparticuz/chromium @electric-sql/pglite tsx
python tests/run_browser.py
node --import tsx --test tests/db.test.ts
```

The browser runner starts Flask locally and writes synthetic screenshots to docs. Set CHROME to a local Chromium binary if needed. Run tests/isolation.sql only in an authorized Supabase SQL session. It uses synthetic identities and rolls back.

### Boundaries

The readability checklist is a heuristic, not a vendor ATS result or hiring prediction. Text-based files only, up to 4 MB and 30 PDF pages. The skill vocabulary and English heading rules can miss context, negation and nonstandard formatting. Review evidence manually. Raw files go to Flask for extraction. Cloud saving is explicit. Remove personal details before AI use. Limit AI to five calls per minute and thirty per day per user. Before broader release, add perimeter limits on guest processing, sandboxed parsing, transactional multi-table saves and repeatable hosted account tests.
