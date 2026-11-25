import { expect, it } from "vitest";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath, URL } from "node:url";

const runner = fileURLToPath(new URL("./live.mjs", import.meta.url));
it("skips cleanly without a key before launching any backend or provider calls", () => {
  const result = spawnSync(process.execPath, [runner], {
    encoding: "utf8",
    env: { ...process.env, GMI_CLOUD_API_KEY: "" },
  });
  expect(result.status).toBe(0);
  expect(result.stdout).toContain("SKIP live smoke: GMI_CLOUD_API_KEY is unset");
  expect(result.stdout).not.toContain("target:");
});
it("refuses a cloud deployment before building or deploying", () => {
  const result = spawnSync(process.execPath, [runner, "--preflight"], {
    encoding: "utf8",
    env: { ...process.env, CONVEX_DEPLOYMENT: "dev:unsafe-cloud" },
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain("refusing cloud/self-hosted configuration");
  expect(result.stdout).not.toContain("target:");
});
