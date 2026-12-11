import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Every way into the server (a server action, a route handler) asks who is
// calling before it does anything (P1-021, first part). Read from the source
// on every test run: a new entry point without a session check fails here.
// What it does not prove: that the check is the right one for each role;
// that needs a behaviour test per entry point.

const SRC = path.resolve(__dirname, "../../src");
const SESSION_CHECK = /(requireArea|requireSession|getSession|requireUser|currentSession)\(/;
// Settings of a route file, not entry points.
const SETTINGS = ["dynamic", "runtime", "revalidate", "metadata", "maxDuration"];
// Reached without a session on purpose.
const PUBLIC: Record<string, string[]> = {
  "app/(auth)/actions.ts": ["loginAction", "logoutAction", "acceptInvitationAction", "resetPasswordAction"],
  "app/api/health/route.ts": ["GET"],
  // The quote form of the public website: limited per address, with a robot trap.
  "app/_site/actions.ts": ["sendQuoteRequestAction"],
};

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    return statSync(file).isDirectory() ? walk(file) : [file];
  });

type EntryPoint = { file: string; name: string; checked: boolean };

function entryPoints(): EntryPoint[] {
  const found: EntryPoint[] = [];
  for (const absolute of walk(SRC).filter((file) => /\.(ts|tsx)$/.test(file))) {
    const file = path.relative(SRC, absolute).split(path.sep).join("/");
    const text = readFileSync(absolute, "utf8");
    if (/^\s*"use server";/.test(text) || path.basename(absolute) === "route.ts") {
      // One part per export, up to the next export.
      for (const part of text.split(/\nexport (?:async function|const|function) /).slice(1)) {
        const name = part.split(/[\s(=:]/)[0];
        if (!SETTINGS.includes(name)) found.push({ file, name, checked: SESSION_CHECK.test(part) });
      }
    } else if (text.includes('"use server";')) {
      // An action written inside a component: the check comes right after the directive.
      text
        .split('"use server";')
        .slice(1)
        .forEach((part, index) => found.push({ file, name: `inline action ${index + 1}`, checked: SESSION_CHECK.test(part.slice(0, 300)) }));
    }
  }
  return found;
}

describe("server entry points", () => {
  const all = entryPoints();

  it("finds the entry points", () => {
    expect(all.length).toBeGreaterThan(80);
  });

  it("each one checks the session, except the public ones listed here", () => {
    const open = all.filter((entry) => !entry.checked && !(PUBLIC[entry.file] ?? []).includes(entry.name)).map((entry) => `${entry.file}: ${entry.name}`);
    expect(open).toEqual([]);
  });

  it("the public list names only entry points that exist", () => {
    const known = new Set(all.map((entry) => `${entry.file}: ${entry.name}`));
    const stale = Object.entries(PUBLIC).flatMap(([file, names]) => names.map((name) => `${file}: ${name}`).filter((key) => !known.has(key)));
    expect(stale).toEqual([]);
  });
});
