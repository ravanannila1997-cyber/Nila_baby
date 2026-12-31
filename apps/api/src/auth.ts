// Optional access-token gate. Active only when NILA_ACCESS_TOKEN is set.
import {subscribe} from "node:diagnostics_channel";
import {timingSafeEqual} from "node:crypto";

const open = new Set(["/health", "/v1/tools/google/oauth/callback"]);

subscribe("fastify.initialization", (message: any) => {
  message.fastify.addHook("onRequest", async (req: any, reply: any) => {
    const expected = process.env.NILA_ACCESS_TOKEN;
    if (!expected || req.method === "OPTIONS" || open.has(req.routeOptions?.url)) return;
    const a = Buffer.from(expected);
    const b = Buffer.from(String(req.headers["x-nila-access-token"] || ""));
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return reply.code(401).send({error: "Access token required."});
    }
  });
});
