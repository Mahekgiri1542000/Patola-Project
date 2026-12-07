/*
  App server: Next.js plus the live-chat WebSocket, on one port.

    npm run dev     → node server.mjs --dev
    npm start       → node server.mjs            (after npm run build)

  WebSocket endpoint: /ws/chat?ticket=<signed ticket>
    Tickets come from GET /api/chat/ticket (the visitor's own conversation)
    or GET /api/admin/chat/ticket (staff with 2FA: every conversation).

  Messages are still saved through the normal API routes, which keep the validation, rate limits,
  assistant replies and notifications. After saving, those routes publish to the bus below and this
  server pushes the event to the open sockets. The socket itself carries only "typing" signals upstream.
*/
import { createServer } from "node:http";
import { EventEmitter } from "node:events";
import { parse } from "node:url";
import { WebSocketServer } from "ws";
import { jwtVerify } from "jose";

const dev = process.argv.includes("--dev");
process.env.NODE_ENV ??= dev ? "development" : "production";
const portArg = process.argv.indexOf("-p");
const port = Number(portArg > -1 ? process.argv[portArg + 1] : process.env.PORT || 3000);
const hostname = process.env.HOSTNAME || "0.0.0.0";

// Shared with the API routes in this same process (see lib/chat-bus.ts).
const bus = (globalThis.__gpChatBus ??= new EventEmitter());
bus.setMaxListeners(0);

const { default: next } = await import("next");
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();
await app.prepare(); // also loads .env, so AUTH_SECRET is available below

const secret = process.env.AUTH_SECRET;
if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be set to 32+ characters");
const key = new TextEncoder().encode(secret);

async function readTicket(ticket) {
  if (!ticket) return null;
  try {
    const { payload } = await jwtVerify(ticket, key, { issuer: "guj-patolas", algorithms: ["HS256"] });
    if (payload.purpose !== "chat-ws") return null;
    if (payload.scope === "admin") return { scope: "admin", exp: payload.exp };
    if (payload.scope === "visitor" && typeof payload.thread === "string") return { scope: "visitor", thread: payload.thread, exp: payload.exp };
  } catch {}
  return null;
}

const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 });
/** @type {Set<import("ws").WebSocket & { who: { scope: string, thread?: string } }>} */
const clients = new Set();

const sendTo = (ws, data) => ws.readyState === 1 && ws.send(data);

// An event from the API routes: { threadId, type, ...; audience?: "admin" }
bus.on("event", (evt) => {
  const data = JSON.stringify(evt);
  for (const ws of clients) {
    if (ws.who.scope === "admin") sendTo(ws, data);
    else if (evt.audience !== "admin" && ws.who.thread === evt.threadId) sendTo(ws, data);
  }
});

wss.on("connection", (ws, who) => {
  ws.who = who;
  ws.alive = true;
  clients.add(ws);
  // The ticket is short-lived: close when it runs out, and the page reconnects with a fresh one
  // (so a signed-out admin stops receiving chats).
  const expire = setTimeout(() => ws.close(4001, "ticket expired"), Math.max(1000, who.exp * 1000 - Date.now()));
  let lastTyping = 0;

  ws.on("pong", () => (ws.alive = true));
  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (msg?.type !== "typing" || Date.now() - lastTyping < 800) return;
    lastTyping = Date.now();
    if (who.scope === "visitor") {
      bus.emit("event", { type: "typing", from: "VISITOR", threadId: who.thread, audience: "admin" });
    } else if (typeof msg.threadId === "string" && msg.threadId.length <= 40) {
      bus.emit("event", { type: "typing", from: "AGENT", threadId: msg.threadId });
    }
  });
  ws.on("close", () => {
    clearTimeout(expire);
    clients.delete(ws);
  });
  ws.send(JSON.stringify({ type: "hello" }));
});

// Drop connections that stopped answering (phone went to sleep, network changed).
setInterval(() => {
  for (const ws of clients) {
    if (!ws.alive) {
      ws.terminate();
      continue;
    }
    ws.alive = false;
    ws.ping();
  }
}, 30_000).unref();

const server = createServer((req, res) => handle(req, res, parse(req.url, true)));

const nextUpgrade = app.getUpgradeHandler?.();
server.on("upgrade", async (req, socket, head) => {
  const { pathname, query } = parse(req.url, true);
  if (pathname !== "/ws/chat") {
    // Next's own sockets (hot reload in dev).
    if (nextUpgrade) return nextUpgrade(req, socket, head);
    return socket.destroy();
  }
  const who = await readTicket(typeof query.ticket === "string" ? query.ticket : null);
  if (!who) {
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    return socket.destroy();
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, who));
});

server.listen(port, hostname, () => {
  console.log(`> Ready on http://localhost:${port} (${dev ? "dev" : "production"}, live chat on /ws/chat)`);
});
