# QuestForge

Prototype RPG (monorepo style) with shared TypeScript domain logic, Express server, and React (Vite) client.

## Netlify Functions Setup
This project now includes an example Netlify Function written in TypeScript.

### Installed Dependency
```
npm install @netlify/functions
```

### Function Source
All functions live in `netlify/functions/`.
Example: `netlify/functions/hello.ts`
```ts
import { Handler } from '@netlify/functions';

const handler: Handler = async (event, context) => {
  return {
    statusCode: 200,
    body: JSON.stringify({ message: 'Hello World' }),
    headers: { 'Content-Type': 'application/json' }
  };
};

export { handler };
```
This is the template pattern you can reuse for additional functions.

### Configuration (`netlify.toml`)
Key section:
```toml
[build]
  command = "npm run build"
  publish = "dist"

[functions]
  directory = "netlify/functions"
  node_bundler = "esbuild"
```
Redirects are configured so that:
- `/api/hello` -> `/.netlify/functions/hello`
- `/api/*` -> `/.netlify/functions/:splat`

### TypeScript Inclusion
`tsconfig.json` includes the pattern: `"netlify/functions/**/*"` so editors & type checking see the functions.

### Local Development
Install the Netlify CLI (global):
```
npm install -g netlify-cli
```
Then run:
```
netlify dev
```
This spins a local environment that serves static assets and compiles functions on-demand.

### Creating More Functions
1. Create a new file: `netlify/functions/myFunction.ts`.
2. Export a `handler` matching the `Handler` signature.
3. Return `{ statusCode, body }` (string body). For JSON use `JSON.stringify` and add a `Content-Type: application/json` header.
4. Access query params via `event.queryStringParameters` and request body via `event.body` (parse as needed).

### Common Errors & Fixes
- TypeScript compile errors: Run `npm run check` to see details; adjust `tsconfig.json` or code.
- Missing types (e.g. Node globals): Ensure `"types": ["node", "vite/client"]` in `tsconfig.json` (already present).
- 404 when calling a function: Confirm filename matches the path. `hello.ts` maps to `/api/hello` (due to redirect) or default `/.netlify/functions/hello`.
- JSON parsing issues: Remember `event.body` is a string; wrap `JSON.parse(event.body || '{}')` safely.

### Deployment
Pushing to the connected Git repository triggers Netlify build:
1. Netlify runs `npm install`.
2. Executes `npm run build` (bundles client) and builds functions.
3. Deploys static assets & functions. Functions are available under `/.netlify/functions/<name>`.

### Serverless API
All API routes live in `server/routes.ts` (`registerApiRoutes`) and are mounted by both the local Express server and the Netlify Function `netlify/functions/api.ts`, so the two always expose the same endpoints. Redirects send `/api/*` to that function.

### Storage (Neon)
Player data (characters, quests, combat sessions, achievements) is stored in Neon Postgres via `server/pgStorage.ts`. Tables are created automatically on first use (`server/db.ts`). Static game content (locations, items, enemies, quests) is defined in `server/storage.ts`. If `DATABASE_URL` is not set, the server falls back to in-memory storage for local development.

### Accounts (Neon Auth)
Sign-in uses Neon's managed Better Auth (`@neon/auth`) with email and password. The game requires an account: the home page shows a create-account / sign-in form, and characters are saved to the account in Neon. The browser sends a short-lived JWT as a bearer token; `server/auth.ts` verifies it against the auth service's JWKS and only lets the owner touch their characters.

Auth is declared in `neon.ts` (`auth: true`). Production and preview origins must be trusted origins on the Neon Auth branch (`neon neon-auth domain add <origin>`).

### Roadmap for Full Migration
Currently the Express server remains separate (not deployed to Netlify). To migrate:
- Port each REST endpoint to its own function.
- Replace client fetch base paths accordingly.
- Remove Express-specific middleware.

---
For any additions, follow the established patterns in `shared/` for reusable logic.

## Environment Variables

- `DATABASE_URL` - Neon connection string (required in production)
- `VITE_NEON_AUTH_URL` - Neon Auth endpoint for the browser (defaults to this project's endpoint)
- `NEON_AUTH_JWKS_URL` - JWKS URL used by the API to verify tokens (defaults to this project's)

Copy `.env.example` to `.env.local` for local development.

## Health Checks

The API includes health check endpoints:
- `GET /api/health` - Basic health status with platform info
- `GET /api/ready` - Readiness check including the Neon connection

## Features

✅ **Neon Postgres Storage** - Persistent characters, quests and combat
✅ **Neon Auth** - Email and password accounts; characters are tied to the account
✅ **CORS Configuration** - Automatically handles Netlify URLs and deploy previews
✅ **Rate Limiting** - Serverless-friendly API protection
✅ **Error Handling** - Centralized error management with Zod validation
✅ **Testing** - Jest tests for both server and Netlify functions

## Playing

The game is a walkable top-down world. Sign in or create an account, then move with **WASD** or the **arrow keys** (on-screen arrows on touch devices). The world has four connected areas: the Village, the Training Grounds to the north, the Dark Forest to the east (level 5) and the Ancient Ruins beyond it (level 15). Enemies roam their areas and chase you when you get close; touching one starts a fight, and a combat panel appears over the map. Each shop is a plaza in front of a shop building, and standing on it opens the shop. Plazas are safe from enemies.

World layout and collision live in `shared/world.ts` (tested in `shared/__tests__`); rendering and the game loop are in `client/src/components/WalkableWorld.tsx` and `client/src/game/draw.ts`.
