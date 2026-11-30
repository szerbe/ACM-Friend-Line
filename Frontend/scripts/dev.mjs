import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const frontend = fileURLToPath(new URL("../", import.meta.url));
const backend = fileURLToPath(new URL("../../Backend/", import.meta.url));
const children = new Set();
let stopping = false;
let backendMonitor;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  clearInterval(backendMonitor);
  for (const child of children) child.kill("SIGTERM");
  process.exitCode = code;
}

process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());

function launch(command, args, options) {
  const child = spawn(command, args, { stdio: "inherit", ...options });
  children.add(child);
  child.on("error", (error) => {
    console.error(`Could not start ${command}: ${error.message}`);
    stop(1);
  });
  child.on("exit", (code) => {
    children.delete(child);
    if (!stopping) stop(code ?? 1);
  });
  return child;
}

async function backendReady() {
  try {
    const response = await fetch("http://127.0.0.1:5051/api/health", {
      signal: AbortSignal.timeout(1000),
    });
    return response.ok && (await response.json()).status === "ok";
  } catch {
    return false;
  }
}

function startBackend() {
  const pythonCandidates = process.platform === "win32"
    ? [join(backend, "venv", "Scripts", "python.exe"), join(backend, ".venv", "Scripts", "python.exe")]
    : [join(backend, "venv", "bin", "python"), join(backend, ".venv", "bin", "python")];
  const python = pythonCandidates.find(existsSync) ?? (process.platform === "win32" ? "python" : "python3");
  console.log("Starting Flask on http://127.0.0.1:5051");
  return launch(python, ["flaskapi.py"], { cwd: backend, env: { ...process.env, PORT: "5051", PYTHONUNBUFFERED: "1" } });
}

if (!(await backendReady())) {
  startBackend();
  let ready = false;
  for (let attempt = 0; attempt < 40 && !stopping; attempt++) {
    if (await backendReady()) { ready = true; break; }
    await delay(250);
  }
  if (!ready && !stopping) {
    console.error("Flask did not start. Install Backend/requirements.txt in the backend virtual environment.");
    stop(1);
  }
} else {
  console.log("Using existing Flask on port 5051; watching for it to stop.");
  let checking = false;
  backendMonitor = setInterval(async () => {
    if (checking || stopping) return;
    checking = true;
    try {
      if (!(await backendReady()) && !stopping) {
        clearInterval(backendMonitor);
        console.log("The existing Flask server stopped. Starting a replacement.");
        startBackend();
      }
    } finally {
      checking = false;
    }
  }, 1000);
}

if (!stopping) {
  launch(process.execPath, [join(frontend, "node_modules", "vite", "bin", "vite.js"), ...process.argv.slice(2)], { cwd: frontend });
}
