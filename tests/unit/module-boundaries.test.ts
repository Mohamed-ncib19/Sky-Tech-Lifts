import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { KERNEL_TABLES, MODULES, type ModuleName } from "@/modules/registry";

// The rules that keep each module independent, checked on every test run:
//  1. a module is used only through its public entry points;
//  2. a module depends only on the modules it declares, and never in a circle;
//  3. a module touches only its own database tables;
//  4. the shared kernel knows no module, and screens never query the database.
// A module that respects them can be changed, or moved to its own service,
// without reading the rest of the code.

const SRC = path.resolve(__dirname, "../../src");
const names = Object.keys(MODULES) as ModuleName[];

function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return entry === "generated" ? [] : filesUnder(full);
    return /\.(ts|tsx)$/.test(entry) ? [full] : [];
  });
}

const rel = (file: string) => path.relative(SRC, file).replaceAll("\\", "/");
const importsOf = (file: string) =>
  [...readFileSync(file, "utf8").matchAll(/(?:from|import)\s+"([^"]+)"/g)].map((match) => match[1]);
const moduleOf = (file: string): ModuleName | null => {
  const match = rel(file).match(/^modules\/([^/]+)\//);
  return match ? (match[1] as ModuleName) : null;
};
// "@/modules/projects" → ["projects", undefined]; "@/modules/identity/session" → ["identity", "session"].
const target = (specifier: string) => {
  const match = specifier.match(/^@\/modules\/([^/]+)(?:\/(.+))?$/);
  return match && match[1] !== "registry" ? { name: match[1] as ModuleName, entry: match[2] } : null;
};

const all = filesUnder(SRC);

describe("module boundaries", () => {
  it("every declared module exists with a public index, and every folder is declared", () => {
    for (const name of names) expect(existsSync(path.join(SRC, "modules", name, "index.ts")), name).toBe(true);
    const folders = readdirSync(path.join(SRC, "modules")).filter((entry) =>
      statSync(path.join(SRC, "modules", entry)).isDirectory(),
    );
    expect(folders.sort()).toEqual([...names].sort());
  });

  it("a module is imported only through its public entry points", () => {
    const offences: string[] = [];
    for (const file of all) {
      for (const specifier of importsOf(file)) {
        const to = target(specifier);
        if (!to || moduleOf(file) === to.name) continue;
        const allowed = to.entry === undefined || (MODULES[to.name].entries as readonly string[]).includes(to.entry);
        if (!allowed) offences.push(`${rel(file)} imports ${specifier}`);
      }
    }
    expect(offences).toEqual([]);
  });

  it("files inside a module reach their own module by relative path, not through the index", () => {
    const offences: string[] = [];
    for (const file of all) {
      const own = moduleOf(file);
      if (!own) continue;
      for (const specifier of importsOf(file)) {
        if (target(specifier)?.name === own) offences.push(`${rel(file)} imports ${specifier}`);
        if (specifier.startsWith("..") && !path.resolve(path.dirname(file), specifier).startsWith(path.join(SRC, "modules", own))) {
          offences.push(`${rel(file)} leaves its module with ${specifier}`);
        }
      }
    }
    expect(offences).toEqual([]);
  });

  it("a module depends only on the modules it declares", () => {
    const offences: string[] = [];
    for (const file of all) {
      const own = moduleOf(file);
      if (!own) continue;
      for (const specifier of importsOf(file)) {
        const to = target(specifier);
        if (to && to.name !== own && !(MODULES[own].dependsOn as readonly string[]).includes(to.name)) {
          offences.push(`${rel(file)} imports ${specifier}, which "${own}" does not declare`);
        }
      }
    }
    expect(offences).toEqual([]);
  });

  it("declared dependencies never form a circle", () => {
    const reaches = (from: ModuleName, to: ModuleName, seen = new Set<string>()): boolean =>
      (MODULES[from].dependsOn as readonly ModuleName[]).some(
        (next) => next === to || (!seen.has(next) && reaches(next, to, seen.add(next))),
      );
    expect(names.filter((name) => reaches(name, name))).toEqual([]);
  });

  it("each database table has exactly one owner", () => {
    const schema = readFileSync(path.resolve(SRC, "../prisma/schema.prisma"), "utf8");
    const models = [...schema.matchAll(/^model (\w+) \{/gm)].map((m) => m[1][0].toLowerCase() + m[1].slice(1));
    const owned = [...KERNEL_TABLES, ...names.flatMap((name) => MODULES[name].tables)];
    expect([...owned].sort()).toEqual([...models].sort());
  });

  it("a module queries only its own tables", () => {
    const offences: string[] = [];
    const every = new Set<string>([...KERNEL_TABLES, ...names.flatMap((name) => MODULES[name].tables)]);
    for (const file of all) {
      const own = moduleOf(file);
      const allowed: readonly string[] | null = own
        ? MODULES[own].tables
        : rel(file).startsWith("server/")
          ? KERNEL_TABLES
          : null;
      if (!allowed) continue;
      for (const match of readFileSync(file, "utf8").matchAll(/\b(?:prisma|tx|db)\s*\.\s*(\w+)\b/g)) {
        if (every.has(match[1]) && !allowed.includes(match[1])) offences.push(`${rel(file)} queries ${match[1]}`);
      }
    }
    expect(offences).toEqual([]);
  });

  it("the shared kernel imports no module", () => {
    const offences = all
      .filter((file) => /^(server|domain)\//.test(rel(file)))
      .flatMap((file) => importsOf(file).filter((s) => s.startsWith("@/modules")).map((s) => `${rel(file)} imports ${s}`));
    expect(offences).toEqual([]);
  });

  it("screens and interface code never query the database themselves", () => {
    const offences = all
      .filter((file) => /^(app|ui)\//.test(rel(file)))
      .filter((file) => importsOf(file).some((s) => s === "@/server/db" || s.startsWith("@/generated/prisma")))
      .map(rel);
    expect(offences).toEqual([]);
  });
});
