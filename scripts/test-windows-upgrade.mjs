import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const oldExe = path.resolve(process.argv[2]);
const setup = path.resolve(
  process.argv[3],
  readdirSync(process.argv[3]).find((name) => /^DataDesktop-Setup-.*\.exe$/.test(name))
);
const version = path.basename(setup).match(/Setup-(.*)\.exe$/)[1];
const { APPDATA, LOCALAPPDATA } = process.env;
const database = path.join(APPDATA, "DataDesktop", "DataDesktop.db");
const backups = path.join(APPDATA, "DataDesktop", "backups");
const installDir = path.join(LOCALAPPDATA, "Programs", "DataDesktop");
const newExe = path.join(installDir, "DataDesktop.exe");
const port = 9333;
const debugArguments = `--remote-debugging-port=${port} --remote-allow-origins=*`;
const debugPolicy = "HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments";

const hash = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");

async function until(label, check, timeout = 45_000) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      last = error;
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${label}`, { cause: last });
}

async function openApp(exe) {
  const child = spawn(exe, [], {
    stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: debugArguments },
  });
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  await until(`${path.basename(exe)} startup`, () => output.includes("Database cleanup completed successfully"), 20_000).catch(async (error) => {
    console.log(output);
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill();
    await exited;
    await sleep(2_000);
    throw error;
  });
  await sleep(1_000);
  const page = await until(`${path.basename(exe)} window`, async () => {
    const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    return targets.find((target) => target.type === "page" && target.url.includes("wails"));
  }).catch((error) => {
    execFileSync("powershell", ["-NoProfile", "-Command",
      "Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | Select-Object -First 1 -ExpandProperty CommandLine"], { stdio: "inherit" });
    throw error;
  });
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let nextId = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    waiting.get(message.id)?.(message);
    waiting.delete(message.id);
  };
  const run = async (expression) => {
    const id = ++nextId;
    const reply = await new Promise((resolve) => {
      waiting.set(id, resolve);
      socket.send(JSON.stringify({
        id,
        method: "Runtime.evaluate",
        params: { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true },
      }));
    });
    if (reply.error || reply.result.exceptionDetails) throw new Error(JSON.stringify(reply));
    return reply.result.result.value;
  };
  await until("app backend", () => run("return (await window.go.backend.App.GetDatasets()).length >= 30"));
  const close = async () => {
    socket.close();
    const exited = new Promise((resolve) => child.once("exit", resolve));
    execFileSync("taskkill", ["/PID", String(child.pid)]);
    await Promise.race([exited, sleep(15_000).then(() => { throw new Error("App did not close"); })]);
    await until("settings to be released", async () => {
      try {
        await fetch(`http://127.0.0.1:${port}/json`);
        return false;
      } catch {
        return true;
      }
    });
    await sleep(1_000);
  };
  return { run, close };
}

async function openOldApp(attempts = 3) {
  try {
    return await openApp(oldExe);
  } catch (error) {
    if (attempts === 1 || !error.message.endsWith("startup")) throw error;
    console.log("v0.0.29 stopped during startup, which v0.0.30 fixes. Opening it again.");
    return openOldApp(attempts - 1);
  }
}

const readEverything = `
  const app = window.go.backend.App;
  const records = {};
  for (const { id } of await app.GetDatasets()) {
    records[id] = (await app.GetRecords(id, false) ?? []).sort((a, b) => a.id.localeCompare(b.id));
  }
  return records;`;
const readSettings = `return Object.fromEntries(Object.entries(localStorage).filter(([key]) => key.startsWith("upgrade-test") || ["pin_hash", "dexaGoal"].includes(key)));`;

function install() {
  return spawnSync(setup, ["/S"], { stdio: "inherit" }).status;
}

assert.equal(process.env.GITHUB_ACTIONS, "true", "run this only on a disposable GitHub runner");
assert.equal(existsSync(database), false, "test must start without a database");
execFileSync("reg", ["add", debugPolicy, "/v", "*", "/t", "REG_SZ", "/d", debugArguments, "/f"]);

console.log("1. Create data with v0.0.29");
let app = await openOldApp();
await app.run(`
  const app = window.go.backend.App;
  const add = (dataset, value) => app.AddRecord(dataset, JSON.stringify(value), false);
  const category = await add("time_categories", { name: "Writing 日本語", color: "#123456", private: true });
  for (let index = 0; index < 250; index++) {
    const start = Date.UTC(2025, 0, 1) + index * 3_600_000;
    await add("time_entries", {
      description: "Entry " + index + "\\nsecond line",
      start_time: new Date(start).toISOString(),
      end_time: new Date(start + 1_800_000).toISOString(),
      duration_minutes: 30,
      category_id: category.id,
      tags: "focus, deep",
      private: index % 2 === 0,
    });
  }
  await add("todos", { title: "Keep me", status: "in_progress", priority: "high" });
  await add("metrics", { name: "Water", type: "number", active: true });
  await add("people", { name: "Synthetic Person" });
  await add("financial_logs", { date: "2025-01-01", amount: 12.5, description: "Synthetic", category: "Test" });
  localStorage.setItem("pin_hash", "synthetic-pin-hash");
  localStorage.setItem("dexaGoal", '{"synthetic":true}');
  localStorage.setItem("upgrade-test", "日本語");`);
const originalRecords = await app.run(readEverything);
const originalSettings = await app.run(readSettings);
assert.equal(originalRecords.time_entries.length, 250);
assert.equal(Object.keys(originalSettings).length, 3);

console.log("2. Refuse to install while the app is open");
assert.equal(install(), 3);
assert.equal(existsSync(newExe), false);
await app.close();

console.log("3. Install over existing data");
const originalHash = hash(database);
assert.equal(install(), 0);
assert.equal(existsSync(newExe), true);
assert.equal(hash(database), originalHash, "installer must not touch the database");
const saved = readdirSync(backups);
assert.equal(saved.length, 1);
assert.match(saved[0], new RegExp(`^DataDesktop-before-${version.replaceAll(".", "\\.")}-\\d{8}-\\d{5,6}\\.db$`));
assert.equal(hash(path.join(backups, saved[0])), originalHash, "backup must match the database");

console.log("4. Open the new version and compare everything");
app = await openApp(newExe);
assert.deepEqual(await app.run(readEverything), originalRecords);
assert.deepEqual(await app.run(readSettings), originalSettings);
await until("new version label", () => app.run(`return document.body.innerText.includes("v${version}")`));

console.log("5. Export time tracker data from the upgraded app");
await app.run(`
  window.exported = null;
  window.go.backend.App.SaveExportFile = async (contents, name) => { window.exported = { contents, name }; return "test"; };
  history.pushState({}, "", "/time-tracker");
  window.dispatchEvent(new PopStateEvent("popstate"));`);
await until("export button", () => app.run(`
  const button = [...document.querySelectorAll("button")].find((item) => item.textContent.includes("Export for Productivity"));
  button?.click();
  return Boolean(button);`));
const exported = await until("export file", () => app.run("return window.exported"));
const archive = JSON.parse(Buffer.from(exported.contents.split(",")[1], "base64").toString("utf8"));
assert.equal(archive.format, "data-desktop-time-tracker");
assert.deepEqual(archive.entries.sort((a, b) => a.id.localeCompare(b.id)), originalRecords.time_entries);
assert.deepEqual(archive.categories, originalRecords.time_categories);
await app.close();

console.log("6. Update again, then uninstall, without losing data");
assert.equal(install(), 0);
assert.equal(readdirSync(backups).length, 2);
const finalHash = hash(database);
execFileSync(path.join(installDir, "uninstall.exe"), ["/S"]);
await until("uninstall", () => !existsSync(newExe) && !existsSync(installDir));
assert.equal(hash(database), finalHash);

console.log("7. Reinstall and check once more");
assert.equal(install(), 0);
app = await openApp(newExe);
assert.deepEqual(await app.run(readEverything), originalRecords);
assert.deepEqual(await app.run(readSettings), originalSettings);
await app.close();
console.log("Upgrade kept every record and setting.");
