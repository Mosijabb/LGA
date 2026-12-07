import { describe, expect, it } from "vitest";

import { initialsFor } from "@/components/layout/viewer";

describe("initialsFor", () => {
  it("uses the first and last name", () => {
    expect(initialsFor({ name: "Alex Morgan", email: "a@example.com" })).toBe("AM");
    expect(initialsFor({ name: "Anna Maria de la Cruz", email: "a@example.com" })).toBe("AC");
    expect(initialsFor({ name: "Åsa Öberg", email: "a@example.com" })).toBe("ÅÖ");
  });

  it("falls back to the email's local part", () => {
    expect(initialsFor({ name: null, email: "alex.morgan@example.com" })).toBe("AM");
    expect(initialsFor({ name: "  ", email: "alex@example.com" })).toBe("A");
  });

  it("returns an empty string without a viewer", () => {
    expect(initialsFor(null)).toBe("");
  });
});
