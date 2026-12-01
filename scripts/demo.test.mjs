import { expect, it } from "vitest";
import process from "node:process";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { URL } from "node:url";

it.each([
  {
    name: "missing key",
    mode: "chat",
    key: "",
    deployment: "",
    message: "Set GMI_CLOUD_API_KEY",
  },
  {
    name: "invalid mode",
    mode: "unknown",
    key: "dummy",
    deployment: "",
    message: "Usage:",
  },
  {
    name: "cloud environment",
    mode: "chat",
    key: "dummy",
    deployment: "dev:cloud",
    message: "anonymous local",
  },
  {
    name: "cloud dotenv",
    mode: "chat",
    key: "dummy",
    deployment: "",
    localEnv: 'CONVEX_DEPLOYMENT="dev:cloud"\n',
    message: "anonymous local",
  },
])(
  "rejects $name before starting a backend",
  ({ mode, key, deployment, localEnv, message }) => {
    const root = mkdtempSync(join(tmpdir(), "gmi-demo-"));
    try {
      mkdirSync(join(root, "scripts"));
      const runner = join(root, "scripts", "demo.mjs");
      copyFileSync(new URL("./demo.mjs", import.meta.url), runner);
      if (localEnv) writeFileSync(join(root, ".env.local"), localEnv);
      const result = spawnSync(process.execPath, [runner, mode], {
        encoding: "utf8",
        env: {
          PATH: "",
          GMI_CLOUD_API_KEY: key,
          CONVEX_DEPLOYMENT: deployment || undefined,
        },
      });
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(message);
      expect(result.stdout).toBe("");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
