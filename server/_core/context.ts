import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema.js";
import * as db from "../db.js";
import { getLocalSession } from "./localAuth.js";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;
  const session = await getLocalSession(opts.req);

  if (session) {
    try {
      user = (await db.getUserByOpenId(session.openId)) ?? null;
    } catch (error) {
      console.error(
        "[Auth] Failed to load local user:",
        error instanceof Error ? error.message : "unknown error"
      );
    }
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}
