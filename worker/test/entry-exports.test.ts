import { describe, expect, it } from "vitest";
import * as entry from "../src/index";

// workerd treats every named export of the entry module as an entrypoint and
// accepts only a function (a class is one) or a handler object. A plain
// string export makes `wrangler dev --local` fail to start, and neither the
// vitest pool nor `wrangler deploy --dry-run` boots the module that way, so
// this test is the guard. Objects are refused here too: an exported constant
// is never meant to be an entrypoint.
describe("entry module exports", () => {
  it("T69: exports only functions and classes by name", () => {
    const offenders = Object.entries(entry)
      .filter(([name]) => name !== "default")
      .filter(([, value]) => typeof value !== "function")
      .map(([name, value]) => `${name} (${typeof value})`);
    expect(offenders).toEqual([]);
  });

  it("T69: still exports the NonceStore class the binding names", () => {
    expect(typeof entry.NonceStore).toBe("function");
  });

  it("T69: has a default export with a fetch handler", () => {
    expect(typeof entry.default.fetch).toBe("function");
  });
});
