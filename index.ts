import express from "express";
import path from "node:path";
import { registerApiRoutes } from "./server/_core/app.js";

const app = registerApiRoutes(express());

// Serve the Vite output from inside the function as well as via Vercel's CDN.
// This keeps hashed JS/CSS assets available when a request reaches the function.
app.use(express.static(path.resolve(process.cwd(), "public"), { index: false }));

// Return the built HTML shell only for extensionless client-side SPA routes.
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/") || path.extname(req.path)) return next();
  if (!req.accepts("html")) return next();

  res.sendFile(path.resolve(process.cwd(), "public", "index.html"), error => {
    if (error) next(error);
  });
});

app.use((_req, res) => res.status(404).json({ error: "Not found" }));

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[Vercel] Request failed", error instanceof Error ? error.message : "unknown error");
  if (!res.headersSent) res.status(500).json({ error: "Internal server error" });
});

export default app;
