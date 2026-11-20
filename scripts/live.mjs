import process from "node:process";
import console from "node:console";
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath, URL } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const preflight = process.argv.includes("--preflight");
if (!preflight && !process.env.GMI_CLOUD_API_KEY) {
  console.log(
    "SKIP live smoke: GMI_CLOUD_API_KEY is unset. Use --preflight to verify local deployment without API calls.",
  );
  process.exit(0);
}
const localEnv = existsSync(".env.local")
  ? readFileSync(".env.local", "utf8")
  : "";
const deployment =
  process.env.CONVEX_DEPLOYMENT ??
  localEnv.match(/^CONVEX_DEPLOYMENT=["']?([^"'\s#]+)/m)?.[1];
if (
  (deployment && !deployment.startsWith("anonymous:")) ||
  [
    "CONVEX_DEPLOY_KEY",
    "CONVEX_SELF_HOSTED_URL",
    "CONVEX_SELF_HOSTED_ADMIN_KEY",
  ].some((key) => process.env[key])
) {
  throw new Error(
    "Live smoke requires an anonymous local deployment; refusing cloud/self-hosted configuration. Use a separate local checkout.",
  );
}
console.log("target: local-anonymous Convex backend (no cloud deployment)");
for (const command of [
  ["bun", "run", "build"],
  [
    "bunx",
    "convex",
    "dev",
    "--once",
    "--tail-logs",
    "disable",
    "--start",
    "bun scripts/live-exercise.mjs",
  ],
]) {
  const result = spawnSync(command[0], command.slice(1), {
    stdio: "inherit",
    env: {
      ...process.env,
      CONVEX_AGENT_MODE: "anonymous",
      GMI_LIVE_PREFLIGHT: preflight ? "1" : "0",
    },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
