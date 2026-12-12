// Instrument only the throwaway browser build used by web-coverage.mjs.
// A row repeated for many SKUs has one event site per action, not one per SKU.
import ts from "typescript";

// Include component callbacks as well as native DOM handlers. Turnstile
// readiness and token delivery are third-party events, not user controls.
function isInteraction(tag, name) {
  if (tag === "ActionForm" && name === "action") return true;
  return /^on[A-Z]/.test(name) && name !== "onReady" && name !== "onToken";
}

// Keep function identity stable across renders. The proxy preserves arguments,
// this, return values and errors. It records the ID only, never form contents.
function cwObserve(id, fn) {
  if (typeof window === "undefined" || typeof fn !== "function") return fn;
  window.__cwHandlers ??= new WeakMap();
  const cache = window.__cwHandlers;
  if (!cache.has(fn)) cache.set(fn, new Map());
  const bySite = cache.get(fn);
  if (!bySite.has(id)) {
    bySite.set(
      id,
      new Proxy(fn, {
        apply(target, receiver, args) {
          window.__cwHit?.(id);
          return Reflect.apply(target, receiver, args);
        },
      }),
    );
  }
  return bySite.get(id);
}

function observeNativeControls() {
  if (typeof window === "undefined" || window.__cwHit) return;
  let pending = false;
  window.__cwHit = (id) => {
    const [file, key] = id.split("|");
    window.__coverage__ ??= {};
    window.__coverage__[file] ??= { s: {} };
    if (window.__coverage__[file].s[key]) return;
    window.__coverage__[file].s[key] = 1;
    if (!pending) {
      pending = true;
      queueMicrotask(() => {
        pending = false;
        window.__cwFlush?.();
      });
    }
  };
  for (const type of ["click", "change", "input"]) {
    document.addEventListener(
      type,
      (event) => {
        if (!(event.target instanceof Element)) return;
        const key = type === "click" ? "data-cw-activate" : "data-cw-input";
        const id = event.target.closest(`[${key}]`)?.getAttribute(key);
        if (id) window.__cwHit(id);
      },
      true,
    );
  }
}

export function instrumentControls(file, source, files) {
  if (!file.endsWith(".tsx") || file.startsWith("packages/liquid-glass/")) return source;
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const edits = [];
  const counters = {};
  const mark = (node, action) => {
    const point = ast.getLineAndCharacterOfPosition(node.getStart(ast));
    const key = `${point.line + 1}:${point.character + 1}:${action}`;
    counters[key] = 0;
    return `${file}|${key}`;
  };
  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(ast);
      const attrs = new Map();
      for (const attr of node.attributes.properties) {
        if (!ts.isJsxAttribute(attr)) continue;
        const name = attr.name.getText(ast);
        const value = attr.initializer;
        attrs.set(name, value?.getText(ast));
        if (!isInteraction(tag, name)) continue;
        if (!value || !ts.isJsxExpression(value) || !value.expression) continue;
        const id = mark(attr, `${tag}.${name}`);
        edits.push(
          [value.expression.getStart(ast), `cwObserve("${id}", (`],
          [value.expression.end, "))"],
        );
      }
      const click =
        ["Link", "a", "button", "Button", "summary"].includes(tag) &&
        !attrs.has("onClick") &&
        !attrs.has("onClickCapture");
      const input =
        ["input", "textarea", "Input", "select"].includes(tag) &&
        !attrs.has("onChange") &&
        !attrs.has("onValueChange") &&
        !attrs.has("onInput") &&
        !attrs.has("readOnly") &&
        !['"hidden"', '"submit"'].includes(attrs.get("type"));
      if (click || input) {
        const event = click ? "activate" : "input";
        edits.push([node.tagName.end, ` data-cw-${event}="${mark(node, `${tag}.${event}`)}"`]);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  if (!edits.length) return source;
  files[file] = { s: counters };
  for (const [position, value] of edits.sort(([a], [b]) => b - a)) {
    source = source.slice(0, position) + value + source.slice(position);
  }
  return `${source}\n${cwObserve.toString()}\n;(${observeNativeControls.toString()})();\n`;
}

export function controlReport(files) {
  const results = [];
  for (const [file, { s }] of Object.entries(files)) {
    for (const [key, hits] of Object.entries(s)) {
      const [line, column, action] = key.split(":");
      results.push({ file, line: Number(line), column: Number(column), action, hit: hits > 0 });
    }
  }
  console.log("UI event sites", results.filter((row) => row.hit).length, "/", results.length);
  return results;
}
