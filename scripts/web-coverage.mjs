// Instrument an isolated copy. The normal Next and Vite builds never load coverage code.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import istanbul from "istanbul-lib-coverage";
import instrument from "istanbul-lib-instrument";
import { controlReport, instrumentControls } from "./ui-controls.mjs";

const controls = process.env.CW_CONTROLS === "1";
const traffic = Boolean(process.env.E2E_DAILY_USERS);
const root = resolve(
  "test-results",
  traffic ? "daily-traffic" : controls ? "ui-controls" : "web-coverage",
);
const app = resolve(root, "workspace");
const manifest = resolve(root, "manifest.json");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const save = (path, data) => writeFileSync(path, JSON.stringify(data));
const workspaces = [
  "apps/admin",
  "apps/storefront",
  "packages/ui",
  "packages/api-client",
  "packages/liquid-glass",
];
const port = controls ? 18460 : 18459;

// Only collect statement hits. Never transmit application data, URLs or form values.
function observe(endpoint) {
  if (typeof window === "undefined" || window.__observing) return;
  window.__observing = true;
  const seen = new Set();
  function flush() {
    const hits = {};
    for (const [name, file] of Object.entries(window.__coverage__ || {})) {
      for (const key of Object.keys(file.s)) {
        if (!file.s[key] || seen.has(`${name}:${key}`)) continue;
        seen.add(`${name}:${key}`);
        hits[name] ??= [];
        hits[name].push(key);
      }
    }
    if (Object.keys(hits).length) navigator.sendBeacon(endpoint, JSON.stringify(hits));
  }
  window.addEventListener("pagehide", flush);
  window.__cwFlush = flush;
  window.setInterval(flush, 250);
}

function prepare() {
  rmSync(app, { recursive: true, force: true });
  mkdirSync(app, { recursive: true });
  const files = execFileSync(
    "git",
    [
      "ls-files",
      "-co",
      "--exclude-standard",
      "-z",
      "--",
      "apps",
      "packages",
      "patches",
      "package.json",
      "bun.lock",
      "tsconfig.base.json",
    ],
    { encoding: "utf8" },
  ).split("\0");
  const map = {};
  for (const name of files) {
    if (!name || !existsSync(name)) continue;
    const dst = resolve(app, name);
    mkdirSync(dirname(dst), { recursive: true });
    if (
      traffic ||
      !workspaces.some((ws) => name.startsWith(`${ws}/src/`)) ||
      !/\.tsx?$/.test(name) ||
      /\.(test|spec|d)\.tsx?$/.test(name)
    ) {
      copyFileSync(name, dst);
      continue;
    }
    if (controls) {
      const code = instrumentControls(name, readFileSync(name, "utf8"), map);
      writeFileSync(dst, `${code}\n;(${observe.toString()})('http://127.0.0.1:${port}');\n`);
      continue;
    }
    const compiler = instrument.createInstrumenter({
      esModules: true,
      compact: false,
      autoWrap: false,
      parserPlugins: ["typescript", ...(name.endsWith(".tsx") ? ["jsx"] : [])],
    });
    // Next statically parses font calls and route exports, so keep their counters
    // immediately before the declarations instead of inside the initializer.
    const code = compiler
      .instrumentSync(readFileSync(name, "utf8"), name)
      .replace(
        /^((?:export )?const \w+ = )\((cov_\w+\(\).s\[\d+\]\+\+), ("force-dynamic"|\{\s*matcher:\s*\[[^\]]*\]\s*\}|(?:EB_Garamond|Lato|Noto_Serif_SC|Noto_Sans_SC)\(\{[^}]*\}\))\);/gm,
        "$2;\n$1$3;",
      );
    map[name] = compiler.lastFileCoverage();
    writeFileSync(dst, `${code}\n;(${observe.toString()})('http://127.0.0.1:${port}');\n`);
  }
  execFileSync("bun", ["install", "--frozen-lockfile"], { cwd: app, stdio: "inherit" });
  if (traffic) return;
  save(manifest, map);
  for (const name of ["browser", "server", "unit"])
    rmSync(resolve(root, `${name}.json`), { force: true });
  // Istanbul counters are JavaScript added after the source type check.
  const config = resolve(app, "apps/storefront/next.config.ts");
  writeFileSync(
    config,
    readFileSync(config, "utf8").replace(
      "const nextConfig: NextConfig = {",
      "$& typescript: {ignoreBuildErrors: true},",
    ),
  );
}

function collect() {
  const files = read(manifest);
  const path = resolve(root, "browser.json");
  const sets = existsSync(path) ? read(path) : {};
  const origins = new Set(["http://localhost:13002", "http://localhost:15175"]);
  const outagePort = process.env.E2E_OUTAGE_PORT;
  if (outagePort) origins.add(`http://127.0.0.1:${outagePort}`);
  createServer((req, res) => {
    if (req.method !== "POST" || !origins.has(req.headers.origin)) return res.writeHead(403).end();
    let text = "";
    req.on("data", (buf) => {
      if (text.length < 65536) text += buf;
    });
    req.on("end", () => {
      try {
        for (const [name, ids] of Object.entries(JSON.parse(text))) {
          if (!Object.hasOwn(files, name) || !Array.isArray(ids)) continue;
          const valid = ids.filter(
            (id) => typeof id === "string" && Object.hasOwn(files[name].s, id),
          );
          sets[name] = [...new Set([...(sets[name] ?? []), ...valid])];
        }
        save(path, sets);
        res.writeHead(204).end();
      } catch {
        res.writeHead(400).end();
      }
    });
  }).listen(port, "127.0.0.1");
}

function report() {
  const files = read(manifest);
  for (const kind of ["server", "unit", "browser"]) {
    const path = resolve(root, `${kind}.json`);
    if (!existsSync(path)) continue;
    for (const [name, ids] of Object.entries(read(path))) {
      if (files[name]) for (const id of ids) files[name].s[id] = 1;
    }
  }
  if (controls) {
    const rows = controlReport(files);
    save(resolve(root, "controls.json"), rows);
    const gaps = rows.filter((row) => !row.hit);
    for (const { file, line, column, action } of gaps) {
      console.error(`Unexercised control: ${file}:${line}:${column} ${action}`);
    }
    if (!rows.length || gaps.length) process.exitCode = 1;
    return;
  }
  const details = {};
  const summary = {};
  let passed = true;
  for (const ws of workspaces) {
    const total = istanbul.createCoverageSummary();
    for (const [name, file] of Object.entries(files)) {
      if (!name.startsWith(`${ws}/`)) continue;
      const cov = istanbul.createFileCoverage(file);
      const { lines, statements } = cov.toSummary();
      total.merge(cov.toSummary());
      details[name] = { lines, statements, missing: cov.getUncoveredLines() };
    }
    const { lines, statements } = total;
    summary[ws] = { lines, statements };
    console.log(
      ws,
      "lines",
      `${lines.covered}/${lines.total}`,
      `${lines.pct}%`,
      "statements",
      `${statements.covered}/${statements.total}`,
      `${statements.pct}%`,
    );
    if (lines.pct <= 80 || statements.pct <= 80) passed = false;
  }
  save(resolve(root, "summary.json"), summary);
  save(resolve(root, "details.json"), details);
  if (!passed) process.exitCode = 1;
}

switch (process.argv[2]) {
  case "prepare":
    prepare();
    break;
  case "collect":
    collect();
    break;
  case "report":
    report();
    break;
  default:
    throw new Error("Expected prepare, collect or report");
}
