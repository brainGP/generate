import type { Instrumentation } from "next";

/** Runs once when a server starts. Settings that would quietly break the live site are written to the logs. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { configProblems } = await import("./lib/config");
  for (const p of configProblems()) console.warn(`[config] ${p}`);
}

/**
 * Every server error, as one line of JSON in the logs (Vercel: Project, Logs). The digest is the code shown on the error
 * page, so a visitor's report can be matched to its log line. Nothing from the request body or cookies is written.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const e = err as { message?: unknown; digest?: unknown; name?: unknown; stack?: unknown };
  console.error(JSON.stringify({
    level: "error", event: "request_failed",
    digest: typeof e?.digest === "string" ? e.digest : undefined,
    name: typeof e?.name === "string" ? e.name : undefined,
    message: typeof e?.message === "string" ? e.message.slice(0, 500) : String(err).slice(0, 500),
    stack: typeof e?.stack === "string" ? e.stack.split("\n").slice(0, 6).join("\n") : undefined,
    method: request.method, path: request.path.split("?")[0],
    route: context.routePath, kind: context.routeType, render: context.renderSource,
  }));
};
