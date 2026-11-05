import { createMiddlewareProxy } from "@/lib/core/middleware-proxy";

const proxy = createMiddlewareProxy("/api");

export {
  proxy as DELETE,
  proxy as GET,
  proxy as HEAD,
  proxy as OPTIONS,
  proxy as PATCH,
  proxy as POST,
  proxy as PUT,
};
