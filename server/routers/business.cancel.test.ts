import { describe, expect, it } from "vitest";
import { appRouter } from "../routers.js";

const contextFor = (role: "user" | "admin") => ({
  req: {} as any,
  res: {} as any,
  user: {
    id: 9,
    openId: "test-user",
    name: "Teste",
    email: null,
    loginMethod: "test",
    role,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  },
});

describe("sale cancellation access", () => {
  it("rejects cancellation from a non-admin before touching the database", async () => {
    const caller = appRouter.createCaller(contextFor("user") as any);
    await expect(
      caller.business.sales.cancel({ saleId: 1, reason: "Venda duplicada" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects deletion of cancelled sales from a non-admin before touching the database", async () => {
    const caller = appRouter.createCaller(contextFor("user") as any);
    await expect(caller.business.sales.deleteCancelled({ saleId: 1 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});
