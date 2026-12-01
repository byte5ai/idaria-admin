import type { NextRequest } from "next/server";

import { createMiddlewareProxy } from "@/lib/core/middleware-proxy";
import { catchNavigationFailure } from "@/lib/navigation-failure";

const relay = createMiddlewareProxy("/api");

type RouteContext = Parameters<typeof relay>[1];

async function proxy(req: NextRequest, ctx: RouteContext): Promise<Response> {
  return catchNavigationFailure(req, await relay(req, ctx));
}

export {
  proxy as DELETE,
  proxy as GET,
  proxy as HEAD,
  proxy as OPTIONS,
  proxy as PATCH,
  proxy as POST,
  proxy as PUT,
};
