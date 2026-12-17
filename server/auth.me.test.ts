import { describe, expect, it } from "vitest";
import { appRouter } from "./routers.js";

describe("auth.me", () => {
  it("returns only public user fields and never exposes the stored password hash", async () => {
    const caller = appRouter.createCaller({
      req: {} as any,
      res: {} as any,
      user: {
        id: 9,
        openId: "alberto-local-admin",
        name: "Alberto",
        email: null,
        loginMethod: "local",
        role: "admin",
        passwordHash: "scrypt$private-salt$private-hash",
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignedIn: new Date(),
      },
    } as any);

    await expect(caller.auth.me()).resolves.toEqual({
      id: 9,
      name: "Alberto",
      email: null,
      role: "admin",
    });
  });
});
