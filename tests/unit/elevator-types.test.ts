import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ELEVATOR_TYPES } from "@/domain/elevator-types";
import { DICTIONARIES } from "@/i18n/dictionaries";

// The list of elevator types lives in three places: the code, the database
// check, the dictionaries. They must name the same kinds.
describe("elevator types", () => {
  it("the latest database check accepts exactly the types of the code", () => {
    const dir = path.resolve(__dirname, "../../prisma/migrations");
    const sql = readdirSync(dir)
      .sort()
      .map((name) => path.join(dir, name, "migration.sql"))
      .map((file) => {
        try {
          return readFileSync(file, "utf8");
        } catch {
          return "";
        }
      })
      .filter((text) => text.includes("elevators_type_known"))
      .at(-1);
    expect(sql).toBeDefined();
    const listed = [...sql!.slice(sql!.indexOf("IN (")).matchAll(/'([a-z_]+)'/g)].map((match) => match[1]);
    expect(listed.sort()).toEqual([...ELEVATOR_TYPES].sort());
  });

  it("every type has words in English and French", () => {
    for (const type of ELEVATOR_TYPES) {
      const key = `elevType.${type}` as keyof (typeof DICTIONARIES)["en"];
      expect(DICTIONARIES.en[key], type).toBeTruthy();
      expect(DICTIONARIES.fr[key], type).toBeTruthy();
    }
  });
});
