import { spawn } from "node:child_process";
import { access, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const WRANGLER = path.join(ROOT, "node_modules", ".bin", "wrangler");

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.unref();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const collect = (chunk) => {
      output = `${output}${chunk}`.slice(-1_000_000);
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) resolve(output);
      else reject(new Error(`${command} ${args.join(" ")} exited with ${code}\n${output}`));
    });
  });
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
  const exited = new Promise((resolve) => child.once("exit", resolve));
  await Promise.race([exited, delay(5_000)]);
  if (child.exitCode === null) {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
    await Promise.race([exited, delay(2_000)]);
  }
}

/**
 * Starts an isolated local Worker with its own D1 database.
 * Requires a completed `npm run build` so the ASSETS binding has files to serve.
 */
export async function startServer() {
  await access(path.join(ROOT, "dist", "index.html")).catch(() => {
    throw new Error("dist/index.html is missing. Run `npm run build` before the API or UI tests.");
  });

  const persistTo = await mkdtemp(path.join(tmpdir(), "matinee-test-"));
  const port = await freePort();
  const inspectorPort = await freePort();

  await run(
    WRANGLER,
    [
      "d1",
      "execute",
      "matinee-db",
      "--local",
      "--file=worker/schema.sql",
      "-c",
      "worker/wrangler.jsonc",
      "--persist-to",
      persistTo,
    ],
    ROOT,
  );

  const child = spawn(
    WRANGLER,
    [
      "dev",
      "-c",
      "worker/wrangler.jsonc",
      "--ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--inspector-port",
      String(inspectorPort),
      "--persist-to",
      persistTo,
    ],
    {
      cwd: ROOT,
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  let output = "";
  const collect = (chunk) => {
    output = `${output}${chunk}`.slice(-1_000_000);
  };
  child.stdout.on("data", collect);
  child.stderr.on("data", collect);

  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 60_000;
  let ready = false;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`wrangler dev exited before becoming ready.\n${output}`);
    }
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // The socket is not up yet.
    }
    await delay(250);
  }
  if (!ready) {
    await stopChild(child);
    throw new Error(`wrangler dev did not become ready within 60s.\n${output}`);
  }

  let stopped = false;
  async function stop() {
    if (stopped) return;
    stopped = true;
    await stopChild(child);
    await rm(persistTo, { recursive: true, force: true }).catch(() => {});
  }

  return { base, stop, logs: () => output };
}
