import process from "node:process";
import console from "node:console";
import { spawnSync } from "node:child_process";
import { setTimeout } from "node:timers/promises";

const apiKey = process.env.GMI_CLOUD_API_KEY;
const redact = (text) =>
  apiKey ? text.replaceAll(apiKey, "[REDACTED]") : text;
function cli(args, input) {
  const result = spawnSync("bunx", ["convex", ...args], {
    encoding: "utf8",
    input,
    timeout: 120_000,
    env: { ...process.env, NO_COLOR: "1" },
  });
  if (result.error || result.status !== 0) {
    throw new Error(
      redact(result.stderr || result.error?.message || "Convex CLI failed"),
    );
  }
  return result.stdout;
}
function run(name, args = {}) {
  return JSON.parse(cli(["run", name, JSON.stringify(args)]));
}

let installedKey = false;
try {
  const ready = run("live:preflight");
  console.log("PASS local backend + component: " + JSON.stringify(ready));
  if (process.env.GMI_LIVE_PREFLIGHT === "1") {
    console.log(
      "PASS preflight: functions deployed, component query executed; no GMI API calls made.",
    );
  } else {
    if (!apiKey) throw new Error("GMI_CLOUD_API_KEY is required");
    console.log(
      "Installing temporary GMI_LIVE_API_KEY in the local backend (not a file or CLI argument).",
    );
    cli(["env", "set", "GMI_LIVE_API_KEY"], apiKey);
    installedKey = true;
    const text = run("live:text");
    console.log("PASS text: " + JSON.stringify(text));
    for (const modality of ["image", "video"]) {
      const jobId = run("live:submit", { modality });
      console.log(modality + " job: " + jobId);
      const deadline = Date.now() + 16 * 60_000;
      let previous;
      while (true) {
        const job = run("live:job", { jobId });
        if (!job) throw new Error(modality + " job disappeared");
        if (job.status !== previous) {
          console.log(modality + " status: " + job.status);
          previous = job.status;
        }
        if (job.status === "success") {
          const urls = resultUrls(job.outcome);
          if (!urls.length)
            throw new Error(modality + " succeeded without result URLs");
          console.log(
            "PASS " + modality + " result URLs: " + JSON.stringify(urls),
          );
          break;
        }
        if (job.status !== "pending")
          throw new Error(
            modality +
              " job " +
              job.status +
              ": " +
              (job.error ?? "no error details"),
          );
        if (Date.now() >= deadline)
          throw new Error(
            modality +
              " smoke polling timed out; upstream job may still be running",
          );
        await setTimeout(2000);
      }
    }
    console.log(
      "PASS live smoke: text, image and video completed through the real Convex component.",
    );
  }
} catch (error) {
  console.error(redact(error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
} finally {
  if (installedKey) {
    try {
      cli(["env", "remove", "GMI_LIVE_API_KEY"]);
      console.log("Removed temporary GMI_LIVE_API_KEY from local backend.");
    } catch {
      console.error(
        "Could not remove GMI_LIVE_API_KEY; remove it with bunx convex env remove GMI_LIVE_API_KEY.",
      );
      process.exitCode = 1;
    }
  }
}

function resultUrls(value) {
  if (typeof value === "string")
    return /^https?:\/\//.test(value) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap(resultUrls);
  if (value && typeof value === "object")
    return [...new Set(Object.values(value).flatMap(resultUrls))];
  return [];
}
