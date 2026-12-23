import { getEnv } from "@/lib/env";

// Validates the configuration once, when the server starts. In production an invalid one stops the process.
// On Vercel there is no long-running process to stop: the message is logged and every request that needs the
// configuration fails with the same message instead.
try {
  getEnv();
} catch (e) {
  console.error(e instanceof Error ? e.message : "Invalid configuration.");
  if (process.env.NODE_ENV === "production" && process.env.VERCEL !== "1") process.exit(1);
}
