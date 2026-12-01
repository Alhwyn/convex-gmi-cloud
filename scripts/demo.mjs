import process from "node:process";
import console from "node:console";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath, URL } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const mode = process.argv[2] ?? "chat";
if (!["chat", "image", "video"].includes(mode))
  throw new Error("Usage: bun scripts/demo.mjs [chat|image|video]");
const key = process.env.GMI_CLOUD_API_KEY;
if (!key?.trim())
  throw new Error("Set GMI_CLOUD_API_KEY in the root .env first");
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
  ].some((name) => process.env[name])
)
  throw new Error("This demo requires an anonymous local Convex deployment");

if (!process.argv.includes("--exercise")) {
  for (const [command, ...args] of [
    ["bun", "run", "build"],
    [
      "bunx",
      "convex",
      "dev",
      "--once",
      "--tail-logs",
      "disable",
      "--start",
      "bun scripts/demo.mjs " + mode + " --exercise",
    ],
  ]) {
    const result = spawnSync(command, args, {
      stdio: "inherit",
      env: { ...process.env, CONVEX_AGENT_MODE: "anonymous" },
    });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
  process.exit(0);
}

const redact = (value) => String(value).replaceAll(key, "[REDACTED]");
function cli(args, input) {
  const result = spawnSync("bunx", ["convex", ...args], {
    encoding: "utf8",
    input,
    timeout: 120_000,
    env: { ...process.env, NO_COLOR: "1" },
  });
  if (result.error || result.status !== 0)
    throw new Error(
      redact(result.stderr || result.error?.message || "Convex CLI failed"),
    );
  return result.stdout;
}
function run(name, args = {}, component) {
  return JSON.parse(
    cli([
      "run",
      ...(component ? ["--component", component] : []),
      name,
      JSON.stringify(args),
    ]),
  );
}

let installedKey = false;
try {
  console.log("GMI Cloud for Convex — " + mode + " demo (uses API credits)");
  const ready = run("live:preflight");
  if (ready.component !== "gmiCloud") throw new Error("Component is not ready");
  cli(["env", "set", "GMI_LIVE_API_KEY"], key);
  installedKey = true;
  if (mode === "chat") {
    const response = run("live:text");
    console.log("Model: " + response.model);
    console.log("Reply: " + response.content);
    const usage = run(
      "lib:usage",
      { userId: "live-smoke", limit: 1 },
      "gmiCloud",
    );
    console.log("Usage: " + JSON.stringify(usage[0] ?? null, null, 2));
  } else {
    const jobId = run("live:submit", { modality: mode });
    console.log("Job: " + jobId);
    const deadline = Date.now() + 16 * 60_000;
    let previous;
    while (true) {
      const job = run("live:job", { jobId });
      if (!job) throw new Error("Job disappeared");
      if (job.status !== previous) {
        console.log("Status: " + job.status);
        previous = job.status;
      }
      if (job.status === "success") {
        console.log("Result: " + JSON.stringify(job.outcome, null, 2));
        break;
      }
      if (job.status !== "pending")
        throw new Error(
          "Job " + job.status + ": " + (job.error ?? "No result"),
        );
      if (Date.now() >= deadline)
        throw new Error("Demo timed out; the upstream request may still run");
      await setTimeout(5000);
    }
  }
} catch (error) {
  console.error(redact(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  if (installedKey) {
    try {
      cli(["env", "remove", "GMI_LIVE_API_KEY"]);
      console.log("Removed temporary backend credential.");
    } catch {
      console.error(
        "Remove the temporary key with: bunx convex env remove GMI_LIVE_API_KEY",
      );
      process.exitCode = 1;
    }
  }
}
