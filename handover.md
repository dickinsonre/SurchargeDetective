# Surcharge Detective — Handover Document

## What Is This App?

Surcharge Detective is a web application that analyzes SWMM5 (Storm Water Management Model) `.rpt` report files. It identifies hydraulic instabilities, surcharging pipes, continuity errors, and flooding — then ranks them by severity so engineers can fix the worst problems first.

The app was built for stormwater engineers who use EPA's SWMM5 software and need a fast way to interpret large report files without reading thousands of lines of text output.

---

## Live URL

Deployed on Replit at the configured domain. Run `npm run dev` for development or `npm run build && npm start` for production.

---

## Design Aesthetic: "Neon Detective"

The visual identity is a cyberpunk/noir detective theme:

- **Background**: Deep dark purple (`hsl(260 50% 10%)`) with radial gradient glows
- **Primary color**: Hot pink (`hsl(320 100% 55%)`) — used for headers, warnings, borders
- **Secondary color**: Electric lime (`hsl(120 100% 50%)`) — used for positive indicators, secondary headings
- **Accent color**: Cyan (`hsl(180 100% 50%)`) — used for data values, interactive elements
- **Display font**: Bangers (comic book style, loaded from Google Fonts)
- **Body/mono font**: Space Mono (monospace, loaded from Google Fonts)
- **Neon effects**: `.neon-shadow` and `.neon-text` CSS utility classes add glow effects

All theme variables are defined in `client/src/index.css` using Tailwind CSS v4's `@theme inline` block.

---

## Core Features

### 1. RPT File Parser

**Location**: `client/src/components/SurchargeDetective.tsx`, `parseRPT()` function (line ~98)

The parser runs entirely client-side. It reads plain text `.rpt` files and extracts data from these sections using regex:

| Section Parsed | Data Extracted |
|---|---|
| `[OPTIONS]` | Flow units (CFS, LPS, etc.), depth units, temperature units |
| `Highest Flow Instability Indexes` | Up to 10 elements with instability index values |
| `Highest Continuity Errors` | Up to 10 nodes with mass balance error percentages |
| `Node Depth Summary` | Max Depth, Max HGL for all nodes (JUNCTION, STORAGE, OUTFALL) |
| `Link Flow Summary` | Peak Flow, Max Velocity, Max/Full Depth for CONDUIT, PUMP, WEIR, ORIFICE |

The parser cross-references instability items with node/link summaries to enrich each finding with additional hydraulic data (depth, flow, velocity, etc.).

### 2. Severity Scoring

Each parsed element gets a severity classification:

| Level | Instability Index | Max/Full Depth | Continuity Error |
|---|---|---|---|
| **Critical** | > 95 | > 1.0 | > 5% |
| **Moderate** | 50–95 | 0.8–1.0 | 2–5% |
| **Minor** | < 50 | < 0.8 | < 2% |

A numerical `severityScore` (0–10) is also assigned for sorting.

### 3. Health Score

**Formula**: `healthScore = 100 - (15 × criticalCount) - (5 × moderateCount) - min(avgIndex / 2, 30)`

- Score ≥ 70 = "Stable System" (green)
- Score 40–69 = "Moderate Stress" (yellow)
- Score < 40 = "Critical Issues" (red)

The methodology is documented in an expandable `<details>` section below the health score bar.

### 4. Mitigation Tips

Rule-based engine that provides specific engineering advice based on element type:

- **Pumps**: Add hysteresis to control rules, increase wet well volume
- **Short conduits** (< 50 ft): Flag for potential oscillation, suggest lengthening
- **Surcharging conduits** (Max/Full Depth > 1.0): Upsize pipe or add upstream storage
- **Nodes with high continuity errors**: Check invert elevations, add storage

### 5. Scanning Animation

When a file is analyzed, a 7-step scanning animation plays for exactly 3 seconds (7 steps × 430ms each):

1. Reading file header...
2. Parsing runoff continuity...
3. Parsing flow routing...
4. Analyzing surcharge events...
5. Detecting flooding...
6. Computing Instability Index...
7. Generating case file...

Results are stored in a `useRef` during animation and applied when it completes.

### 6. Demo Scenarios

Five pre-built demo scenarios with embedded `.rpt` text data:

| Demo ID | Name | Health Score | Key Teaching Point |
|---|---|---|---|
| `overloaded` | Overloaded Network | 25/100 | Pump cycling, wet well undersizing |
| `well-designed` | Well-Designed System | 85/100 | What a healthy model looks like |
| `outlet-restriction` | Outlet Restriction | 15/100 | Backwater from restricted outfall |
| `pump-failure` | Pump Station Issues | 0/100 | Extreme pump control cycling |
| `epa-example1` | EPA Example1.rpt | 45/100 | Classic EPA teaching model, moderate surcharging |

### 7. EPA Example1 Landing Page Case

The EPA Example1 demo is featured prominently on the landing page without requiring any clicks. It displays:

- **Worst Instability Index**: 67 (Concerning)
- **Health Score**: 45/100
- **Findings**: 3 nodes surcharging > 2 hours, 2.3% continuity error, J23 flooding 450 ft³
- **Drama Timeline**: Hour-by-hour cascade failure visualization (J11 → J16 → J23)
- **Detective's Notebook**: Root cause diagnosis (C11 undersized) with 3 suggested actions
- **Before vs After Comparison**: Run 1 (Index 67) → Run 2 (Index 22), 67% improvement
- **Buttons**: "View Full Report" (runs the demo with scanning animation) and "Try Your Own File"

### 8. Case File: Top 5 Critical

After analysis, a "Case File" panel shows the 5 worst elements sorted by severity score. Each entry shows:

- Rank number with severity-colored badge
- Element type and ID
- Instability index or continuity error value
- Up to 3 additional metrics (Max Depth, Peak Flow, Max/Full Depth)
- First mitigation tip

Includes a **CSV Export** button that downloads `critical-nodes-YYYY-MM-DD.csv` with columns: Rank, Type, ID, Subtype, Value, Severity, Score, Max_Depth, Max_Flow, Max_Full_Depth.

### 9. Risk Scorecard Download

A **Download Report** button generates a plain text `.txt` file containing:

- Overall health score and status
- System summary (node/link counts, worst element)
- Severity breakdown (critical/moderate/minor counts)
- Critical findings with mitigation tips
- Top 5 instability issues with full details
- Top 5 continuity errors
- Recommended next steps

### 10. Before/After Comparison Tool

The **Compare** tab lets users upload two `.rpt` files side-by-side:

- "Before" (original model) and "After" (improved model) upload zones
- Comparison table showing Health Score, Worst Index, Avg Index, Critical Issues
- Percentage change calculations with improvement/degradation indicators
- Green "Model Improved" or red "Model Degraded" verdict

### 11. Project Management

The **Projects** tab provides:

- Create named projects
- Save parsed reports to projects
- Local state management (projects stored in component state)
- Backend API available for persistent storage via PostgreSQL

### 12. Interactive Documentation (Docs Tab)

Comprehensive educational content covering:

- **What is SWMM5?** — Overview of EPA's hydraulic modeling software
- **Flow Instability Indexes** — What they mean, what causes them, with SVG flow chart visualization
- **How the Instability Index Works** — EPA formula breakdown with example calculation
- **Continuity Errors** — Mass balance violations explained
- **Node Depth Summary** — How to read node data
- **Link Flow Summary** — How to read link data, what Max/Full Depth > 1.0 means
- **Common Instability Causes & Fixes** — 6 detailed cause/fix pairs:
  1. Time Step Too Large
  2. Very Short Conduits
  3. Mode Switching (Free Surface ↔ Pressurized)
  4. Steep Pipe Slopes
  5. Pump/Weir Control Cycling
  6. Zero or Negative Invert Slopes
- **SWMM5 Solver Internals** — Saint-Venant equations, convergence criteria, key OPTIONS parameters
- **Source Code Documentation** — Database schema, parser logic, API routes, tech stack
- **Nano Banana Prompt** — Copyable AI prompt for analyzing SWMM5 data with Claude or other LLMs

### 13. Sassy Feedback Message

After analysis results are displayed, the app shows:

> "You probably undersized these pipes, or your timestep is too high. Fix it in the SWMM5 INP File."

### 14. Professional Footer

Links to the Robert Dickinson Newsletter at [swmm5.substack.com](https://swmm5.substack.com) with references to Newsletter Editions #12 (C Code Node Hydraulics) and #13 (C Code Link Hydraulics).

---

## File Structure

```
├── client/
│   ├── index.html                    # HTML entry point, Google Fonts, meta tags
│   ├── src/
│   │   ├── App.tsx                   # Router setup (home + 404)
│   │   ├── index.css                 # Tailwind v4 theme, neon utilities, global styles
│   │   ├── main.tsx                  # React entry point
│   │   ├── components/
│   │   │   ├── SurchargeDetective.tsx  # Main component (~2400 lines): parser, UI, demos
│   │   │   └── ui/                   # shadcn/ui components (button, card, tabs, etc.)
│   │   ├── hooks/
│   │   │   └── use-toast.ts          # Toast notification hook
│   │   ├── lib/
│   │   │   ├── queryClient.ts        # TanStack Query configuration
│   │   │   └── utils.ts              # Utility functions (cn for classnames)
│   │   └── pages/
│   │       ├── home.tsx              # Home page (renders SurchargeDetective)
│   │       └── not-found.tsx         # 404 page
├── server/
│   ├── index.ts                      # Express server entry point
│   ├── routes.ts                     # API route definitions
│   ├── storage.ts                    # IStorage interface + MemStorage implementation
│   └── vite.ts                       # Vite dev middleware integration
├── shared/
│   └── schema.ts                     # Drizzle ORM schema + Zod validators
├── migrations/                       # Drizzle database migrations
├── script/
│   └── build.ts                      # Production build script (esbuild + Vite)
├── package.json                      # Dependencies and scripts
├── tsconfig.json                     # TypeScript configuration
├── drizzle.config.ts                 # Drizzle Kit configuration
├── components.json                   # shadcn/ui configuration
├── replit.md                         # Replit project documentation
└── handover.md                       # This file
```

---

## Database Schema

Defined in `shared/schema.ts` using Drizzle ORM:

### users
| Column | Type | Notes |
|---|---|---|
| id | varchar (UUID) | Primary key |
| username | text | Unique, not null |
| password | text | Not null |

### projects
| Column | Type | Notes |
|---|---|---|
| id | varchar (UUID) | Primary key |
| name | text | Not null |
| userId | varchar | FK → users.id |
| createdAt | timestamp | Default: now() |

### reports
| Column | Type | Notes |
|---|---|---|
| id | varchar (UUID) | Primary key |
| projectId | varchar | FK → projects.id |
| fileName | text | Not null |
| instabilityItems | jsonb | Parsed instability data |
| continuityErrors | jsonb | Parsed continuity data |
| createdAt | timestamp | Default: now() |

### shares
| Column | Type | Notes |
|---|---|---|
| id | varchar (UUID) | Primary key |
| reportId | varchar | FK → reports.id |
| sharedWithUsername | text | Not null |
| permission | text | Default: "view" |
| createdAt | timestamp | Default: now() |

---

## API Routes

All routes defined in `server/routes.ts`:

| Method | Path | Description |
|---|---|---|
| POST | `/api/projects` | Create a new project |
| GET | `/api/projects/:userId` | List projects for a user |
| GET | `/api/projects/:projectId/details` | Get project details |
| DELETE | `/api/projects/:projectId` | Delete project and its reports |
| POST | `/api/reports` | Save a parsed report |
| GET | `/api/reports/:projectId` | List reports in a project |
| GET | `/api/reports/:reportId/details` | Get report details |
| DELETE | `/api/reports/:reportId` | Delete a report |
| POST | `/api/shares` | Share a report with a user |
| GET | `/api/shares/:reportId` | List shares for a report |
| GET | `/api/shared/:username` | List reports shared with a user |
| DELETE | `/api/shares/:shareId` | Remove a share |

---

## Tech Stack

### Frontend
| Technology | Purpose |
|---|---|
| React 18 | UI framework |
| TypeScript | Type safety |
| Vite | Build tool and dev server |
| Tailwind CSS v4 | Utility-first styling |
| shadcn/ui (New York variant) | Component library (Radix UI primitives) |
| Framer Motion | Animations and transitions |
| TanStack Query | Server state management |
| Wouter | Client-side routing |
| React Hook Form + Zod | Form handling and validation |
| react-dropzone | Drag-and-drop file upload |
| Lucide React | Icon library |
| date-fns | Date formatting |

### Backend
| Technology | Purpose |
|---|---|
| Node.js + Express | HTTP server |
| TypeScript (tsx) | Runtime TypeScript execution |
| Drizzle ORM | Database queries and schema |
| drizzle-zod | Schema-to-validator generation |
| Neon Serverless Driver | PostgreSQL connection |
| esbuild | Production server bundling |

### Database
| Technology | Purpose |
|---|---|
| PostgreSQL (Neon) | Primary data store |
| Drizzle Kit | Migration generation |

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `PGHOST` | Auto | Database host |
| `PGPORT` | Auto | Database port |
| `PGUSER` | Auto | Database user |
| `PGPASSWORD` | Auto | Database password |
| `PGDATABASE` | Auto | Database name |
| `NODE_ENV` | No | `development` or `production` |

---

## NPM Scripts

| Script | Command | Description |
|---|---|---|
| `dev` | `NODE_ENV=development tsx server/index.ts` | Start dev server with Vite HMR |
| `build` | `tsx script/build.ts` | Build client (Vite) and server (esbuild) |
| `start` | `NODE_ENV=production node dist/index.cjs` | Run production build |
| `check` | `tsc` | TypeScript type checking |
| `db:push` | `drizzle-kit push` | Push schema to database |

---

## Build Output

- Client → `dist/public/` (static files served by Express)
- Server → `dist/index.cjs` (bundled CommonJS module)
- Express serves client files with SPA fallback to `index.html`

---

## Key Design Decisions

1. **Client-side parsing**: The `.rpt` parser runs entirely in the browser. No file data is sent to the server unless the user explicitly saves a report. This keeps the tool fast and private.

2. **Deterministic animation**: The scanning animation is exactly 3 seconds (7 × 430ms) — no randomness. This makes the experience predictable and testable.

3. **Pre-computed demo on landing**: The EPA Example1 case shows full results (index 67, timeline, notebook, comparison) immediately on page load without requiring any clicks. This lets new users see what the tool does instantly.

4. **Severity-first ranking**: All results are sorted by severity score, not alphabetically or by element ID. Critical items always appear first.

5. **In-memory storage fallback**: The `MemStorage` class in `server/storage.ts` provides a working storage interface without a database connection, useful for development and testing.

6. **Monolithic component**: `SurchargeDetective.tsx` (~2400 lines) contains the parser, all UI, demos, and state. This was a deliberate choice for rapid prototyping — the component could be split into smaller files in a future refactor.

---

## Data Flow

```
User drops .rpt file
  → FileReader reads as text
    → parseRPT() extracts instability indexes, continuity errors, node/link data
      → Severity scoring applied to each item
        → Health score calculated from severity distribution
          → Mitigation tips generated based on element type
            → Scanning animation plays (3 seconds)
              → Results displayed: Vitals → Case File → Top Trouble Spots → Sassy feedback
```

---

## Testing Attributes

All interactive and meaningful display elements have `data-testid` attributes following the pattern:

- **Interactive**: `button-submit`, `input-email`, `dropzone-upload`
- **Display**: `text-health-score`, `section-drama-timeline`, `text-improvement-result`
- **Dynamic**: `card-item-${id}`, `row-element-${index}`

---

## Known Limitations

1. **No authentication**: The user system (users table) exists in the schema but no login/session management is implemented. Routes accept `userId` as a parameter.

2. **Projects stored in component state**: The Projects tab creates projects in React state, not persisted to the database by default (though the API exists).

3. **Single-page component**: The main component is large (~2400 lines). For a production app, consider splitting the parser, demo data, and UI sections into separate files.

4. **Demo data is hardcoded**: The 5 demo scenarios have their `.rpt` text embedded directly in the component. Changing demos requires code changes.

5. **No real file upload to server**: Files are parsed client-side only. The "Save Report" feature sends parsed JSON to the API, not the original `.rpt` file.

---

## Future Enhancement Ideas

- User authentication with sessions
- Upload and store original `.rpt` files server-side
- Batch analysis of multiple `.rpt` files
- Historical trend charts across model runs
- PDF report generation
- Real-time collaboration on shared reports
- Integration with SWMM5 `.inp` file editing
- Automated re-run suggestions based on detected issues

---

## Credits

- **SWMM5**: EPA's Storm Water Management Model — [epa.gov/water-research/storm-water-management-model-swmm](https://www.epa.gov/water-research/storm-water-management-model-swmm)
- **Robert Dickinson Newsletter**: [swmm5.substack.com](https://swmm5.substack.com) — 30+ years of SWMM expertise
- **EPA Example1.inp**: Classic teaching model from the SWMM5 User Manual

---

*Surcharge Detective v1.0 — Built for engineers who read .rpt files*
