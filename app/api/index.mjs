// Vercel Function entry: every /api/* request is handled by the existing Express app (server.ts).
// server.bundle.mjs is produced by `npm run build` (esbuild) — it is the same code, bundled.
export { default } from '../server.bundle.mjs';
