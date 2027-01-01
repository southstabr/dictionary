import { describe, expectTypeOf, it } from "vitest";
import type { DictionaryStore } from "../../data/ports/dictionary-store";

describe("Personal Dictionary storage boundary", () => {
  it("exposes only the browser-local storage mode", () => {
    expectTypeOf<ReturnType<DictionaryStore["getStorageMode"]>>()
      .toEqualTypeOf<"localstorage">();
  });
});
