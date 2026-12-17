import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { COOKIE_NAME } from "../shared/const.js";
import { users } from "../drizzle/schema.js";
import * as db from "./db.js";
import { getDb } from "./db.js";
import { getSessionCookieOptions } from "./_core/cookies.js";
import {
  createLocalSessionToken,
  getLocalAdminUsername,
  hashLocalPassword,
  isLocalAuthConfigured,
  LOCAL_ADMIN_OPEN_ID,
  LOCAL_SESSION_TTL_SECONDS,
  verifyLocalCredentials,
} from "./_core/localAuth.js";
import { systemRouter } from "./_core/systemRouter.js";
import { adminProcedure, publicProcedure, router } from "./_core/trpc.js";
import { businessRouter } from "./routers/business.js";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(({ ctx }) => ctx.user ? ({ id: ctx.user.id, name: ctx.user.name, email: ctx.user.email, role: ctx.user.role }) : null),
    login: publicProcedure
      .input(
        z.object({
          username: z.string().min(1).max(100),
          password: z.string().min(1).max(200),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const existingUser = await db.getUserByOpenId(LOCAL_ADMIN_OPEN_ID);
        if (!isLocalAuthConfigured(Boolean(existingUser?.passwordHash))) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message:
              "Configure ALBERTO_ADMIN_PASSWORD e ALBERTO_SESSION_SECRET nas variáveis de ambiente do Vercel.",
          });
        }
        if (!verifyLocalCredentials(input.username, input.password, existingUser?.passwordHash)) {
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "Usuário ou senha inválidos.",
          });
        }

        const username = getLocalAdminUsername();
        try {
          await db.upsertUser({
            openId: LOCAL_ADMIN_OPEN_ID,
            name: username,
            email: null,
            loginMethod: "local",
            role: "admin",
            lastSignedIn: new Date(),
          });
          const token = await createLocalSessionToken();
          ctx.res.cookie(COOKIE_NAME, token, {
            ...getSessionCookieOptions(ctx.req),
            maxAge: LOCAL_SESSION_TTL_SECONDS * 1000,
          });
          return { success: true } as const;
        } catch (error) {
          console.error(
            "[Auth] Local login failed:",
            error instanceof Error ? error.message : "unknown error"
          );
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message:
              "Não foi possível iniciar a sessão. Verifique a conexão e o schema do Supabase.",
          });
        }
      }),
    changePassword: adminProcedure
      .input(z.object({
        currentPassword: z.string().min(1).max(200),
        newPassword: z.string().min(10).max(200),
      }))
      .mutation(async ({ ctx, input }) => {
        const username = getLocalAdminUsername();
        const currentUser = await db.getUserByOpenId(LOCAL_ADMIN_OPEN_ID);
        if (!currentUser || currentUser.id !== ctx.user.id || !verifyLocalCredentials(username, input.currentPassword, currentUser.passwordHash)) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "A senha atual está incorreta." });
        }
        const database = await getDb();
        if (!database) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco de dados indisponível." });
        await database.update(users)
          .set({ passwordHash: hashLocalPassword(input.newPassword) })
          .where(eq(users.id, ctx.user.id));
        return { success: true } as const;
      }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  business: businessRouter,
});

export type AppRouter = typeof appRouter;
