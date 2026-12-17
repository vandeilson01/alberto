import { afterEach, describe, expect, it, vi } from "vitest";
import { COOKIE_NAME } from "../../shared/const.js";
import {
  createLocalSessionToken,
  getLocalSession,
  hashLocalPassword,
  isLocalAuthConfigured,
  verifyLocalCredentials,
  verifyStoredLocalPassword,
} from "./localAuth.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("local Alberto authentication", () => {
  it("accepts only the configured username and password", () => {
    vi.stubEnv("ALBERTO_ADMIN_USERNAME", "alberto");
    vi.stubEnv("ALBERTO_ADMIN_PASSWORD", "a-strong-example-password");
    vi.stubEnv("ALBERTO_SESSION_SECRET", "a".repeat(64));

    expect(isLocalAuthConfigured()).toBe(true);
    expect(verifyLocalCredentials("alberto", "a-strong-example-password")).toBe(true);
    expect(verifyLocalCredentials("other", "a-strong-example-password")).toBe(false);
    expect(verifyLocalCredentials("alberto", "wrong-password")).toBe(false);
  });

  it("rejects authentication configuration without a signing secret", () => {
    vi.stubEnv("ALBERTO_ADMIN_PASSWORD", "some-password");
    vi.stubEnv("ALBERTO_SESSION_SECRET", "too-short");
    expect(isLocalAuthConfigured()).toBe(false);
  });

  it("stores a password as a salted scrypt hash and verifies only that password", () => {
    const stored = hashLocalPassword("a-new-strong-password");
    expect(stored).not.toContain("a-new-strong-password");
    expect(verifyStoredLocalPassword("a-new-strong-password", stored)).toBe(true);
    expect(verifyStoredLocalPassword("a-different-password", stored)).toBe(false);
    expect(verifyLocalCredentials("alberto", "a-new-strong-password", stored)).toBe(true);
  });

  it("validates the signed local session cookie", async () => {
    vi.stubEnv("ALBERTO_ADMIN_USERNAME", "alberto");
    vi.stubEnv("ALBERTO_ADMIN_PASSWORD", "a-strong-example-password");
    vi.stubEnv("ALBERTO_SESSION_SECRET", "b".repeat(64));
    const token = await createLocalSessionToken();
    const req = { headers: { cookie: `${COOKIE_NAME}=${token}` } } as any;

    await expect(getLocalSession(req)).resolves.toEqual({
      openId: "alberto-local-admin",
      username: "alberto",
    });
    await expect(
      getLocalSession({ headers: { cookie: `${COOKIE_NAME}=invalid` } } as any)
    ).resolves.toBeNull();
  });
});
