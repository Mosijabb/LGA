import { describe, expect, it } from "vitest";

import {
  SOURCE_PROVIDERS,
  getSourceProvider,
  kindForProvider,
} from "@/features/job-discovery/source-registry";
import { CONNECTORS, getConnector } from "@/lib/search/connectors";

describe("job source registry", () => {
  it("only marks a provider implemented when a working connector exists for it", () => {
    for (const provider of SOURCE_PROVIDERS) {
      if (provider.implemented) {
        expect(getConnector(provider.providerType)).not.toBeNull();
      }
    }
  });

  it("has a connector registered for every provider it advertises", () => {
    expect(Object.keys(CONNECTORS).sort()).toEqual(
      SOURCE_PROVIDERS.map((p) => p.providerType).sort()
    );
  });

  it("returns null for an unknown provider instead of a placeholder", () => {
    expect(getSourceProvider("indeed")).toBeNull();
    expect(getConnector("indeed")).toBeNull();
  });

  it("maps providers to the stored JobSource kind", () => {
    expect(kindForProvider("greenhouse")).toBe("GREENHOUSE");
    expect(kindForProvider("lever")).toBe("LEVER");
    expect(kindForProvider("rss")).toBe("CUSTOM");
  });

  it("requires a credential for Adzuna and not for public boards", () => {
    expect(getSourceProvider("adzuna")?.requiresCredential).toBe(true);
    expect(getSourceProvider("greenhouse")?.requiresCredential).toBe(false);
  });
});
