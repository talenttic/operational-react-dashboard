import type { AppUser } from "@shared";
import type { Request, RequestHandler, Response } from "express";

type AppRouteRegistrar = {
  get: (path: string, ...handlers: RequestHandler[]) => unknown;
};

type IdentityAuthedRequest = Request & {
  authUser?: AppUser;
};

export const registerAuthIdentityRoutes = (
  app: AppRouteRegistrar,
  deps: {
    requireAuth: RequestHandler;
    getUserRoleNames: (userId: string) => string[];
    getEffectivePermissionKeys: (user: AppUser) => string[];
  },
) => {
  app.get("/auth/permissions", deps.requireAuth, (req: IdentityAuthedRequest, res: Response) => {
    const user = req.authUser!;
    const roles = deps.getUserRoleNames(user.id);
    const permissions = deps.getEffectivePermissionKeys(user);

    res.json({ roles, permissions });
  });

  app.get("/auth/me", deps.requireAuth, (req: IdentityAuthedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });
};
