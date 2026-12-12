// Preload only in the instrumented Next server or Bun unit test process.
const fs = require("node:fs");
const path = process.env.COVERAGE_HITS;
function flush() {
  if (!path || !globalThis.__coverage__) return;
  const hits = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, "utf8")) : {};
  for (const [name, file] of Object.entries(globalThis.__coverage__)) {
    hits[name] = [
      ...new Set([...(hits[name] || []), ...Object.keys(file.s).filter((k) => file.s[k])]),
    ];
  }
  fs.writeFileSync(path, JSON.stringify(hits));
}
process.on("exit", flush);
setInterval(flush, 1000).unref();
if (process.versions.bun) require("bun:test").afterAll(flush);
