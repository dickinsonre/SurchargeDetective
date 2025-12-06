# Surcharge Detective

## Overview

Surcharge Detective is a specialized web application for analyzing SWMM5 (Storm Water Management Model) hydraulic performance reports. The tool parses `.RPT` files to identify and diagnose surcharge conditions—scenarios where water depth exceeds conduit crown elevation, indicating potential system stress or failure points. The application provides detailed analysis including instability detection, continuity error tracking, and severity-based prioritization of findings.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework**: React with TypeScript, built using Vite as the build tool and development server.

**UI Framework**: shadcn/ui components (New York style variant) built on top of Radix UI primitives, styled with Tailwind CSS v4. The design system uses a dark theme with vibrant accent colors (hot pink primary, electric lime secondary, cyan accent) to create a distinctive "detective" aesthetic.

**State Management**: TanStack Query (React Query) for server state management with custom query client configuration. No global client state management library is used—component-level state with React hooks is sufficient for the application's needs.

**Routing**: Wouter for lightweight client-side routing. Currently implements a simple two-route structure (home page and 404).

**Form Handling**: React Hook Form with Zod resolvers for type-safe form validation, integrated with the shadcn/ui field components.

**File Upload**: react-dropzone for drag-and-drop `.RPT` file uploads.

**Animation**: Framer Motion for UI transitions and interactions.

### Backend Architecture

**Runtime**: Node.js with Express.js framework, written in TypeScript and compiled to CommonJS for production.

**API Design**: RESTful API with JSON responses. Routes are organized by resource type (projects, reports, shares).

**Build Process**: Custom build script using esbuild for server bundling and Vite for client bundling. Server dependencies are selectively bundled (via allowlist) to reduce filesystem syscalls and improve cold start performance.

**Development Mode**: Vite middleware mode integrated with Express for hot module replacement during development.

### Data Storage

**Database**: PostgreSQL via Neon serverless driver (`@neondatabase/serverless`), enabling serverless-compatible database access.

**ORM**: Drizzle ORM with schema defined in `shared/schema.ts`. Database migrations are generated in the `./migrations` directory using drizzle-kit.

**Schema Design**:
- `users`: Authentication and user identity (username/password)
- `projects`: User-owned analysis projects
- `reports`: Parsed SWMM5 reports with instability and continuity error data stored as JSONB
- `shares`: Report sharing mechanism with permission levels (view/edit)

**In-Memory Fallback**: MemStorage class provides an in-memory implementation of the storage interface for development/testing when database is not available.

### Authentication & Authorization

**Strategy**: Currently implements a basic user system with username/password storage. No active session management or authentication middleware is visible in the routes—this appears to be a planned feature based on the schema structure.

**User Identification**: Routes accept `userId` as a parameter for user-scoped operations.

### External Dependencies

**Database Provider**: Neon serverless PostgreSQL (connection via `DATABASE_URL` environment variable)

**CDN Resources**:
- Google Fonts: Bangers (display font) and Space Mono (monospace font)

**Development Tools**:
- Replit-specific plugins for development experience (cartographer, dev banner, runtime error overlay, meta images plugin)

**Key Libraries**:
- Validation: Zod with drizzle-zod for schema-to-validator generation
- UI Components: Comprehensive Radix UI primitive collection
- Styling: Tailwind CSS with custom theme configuration
- Date Handling: date-fns for date manipulation
- Icons: Lucide React icon library

### File Upload & Processing

The application accepts SWMM5 `.RPT` files through a drag-and-drop interface. Based on the TypeScript interfaces in `SurchargeDetective.tsx`, the parsing logic extracts:
- Instability items (nodes and links with severity classification)
- Continuity errors
- System vitals (node/link counts, simulation duration, health scores)

The parsed data is stored as JSONB in the `reports` table, allowing flexible querying without rigid schema constraints on the analysis results.

### Deployment Considerations

**Build Output**: 
- Client builds to `dist/public`
- Server builds to `dist/index.cjs`

**Static File Serving**: Express serves built client files from the `dist/public` directory with SPA fallback to `index.html`.

**Environment Variables**: `DATABASE_URL` required for PostgreSQL connection, `NODE_ENV` for environment detection, `REPL_ID` for Replit-specific features.

**Port Configuration**: Development client runs on port 5000, production server port is not explicitly configured (likely defaults or environment-provided).