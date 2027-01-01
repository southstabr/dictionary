import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");
describe("Personal Dictionary storage boundary", () => {
  it("keeps dictionary content behind the local-storage port", async () => {
    const contract = await read("../../data/ports/dictionary-store.ts");
    expect(contract).toContain("'localstorage'");
    expect(contract).not.toMatch(/fetch\s*\(|DATABASE_URL|@neondatabase|postgres/i);
  });
  it("does not implement an independent identity provider", async () => {
    const sources = await Promise.all([read("../actions/register-actions.ts"),read("./runtime-contract.ts")]);
    expect(sources.join("\n")).not.toMatch(/scrypt|passwordHash|verifyPassword|DATABASE_URL|@neondatabase|postgres/i);
  });
});
