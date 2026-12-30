import { describe, expect, it } from "vitest";
import { safeNextPath } from "./safe-next";

describe("safeNextPath", () => {
  it("accetta path interni", () => {
    expect(safeNextPath("/appointments", "/dashboard")).toBe("/appointments");
    expect(safeNextPath("/clients/abc?x=1", "/dashboard")).toBe("/clients/abc?x=1");
  });

  it("blocca destinazioni esterne o ambigue", () => {
    expect(safeNextPath("//evil.example", "/dashboard")).toBe("/dashboard");
    expect(safeNextPath("https://evil.example", "/dashboard")).toBe("/dashboard");
    expect(safeNextPath("/\\evil.example", "/dashboard")).toBe("/dashboard");
    expect(safeNextPath("dashboard", "/dashboard")).toBe("/dashboard");
    expect(safeNextPath(null, "/dashboard")).toBe("/dashboard");
    expect(safeNextPath("", "/dashboard")).toBe("/dashboard");
  });
});
