// Cloudflare Worker: hands out table codes and runs each table in its own Durable Object.
// Deploy with server/README.md. No accounts and no personal data: a table forgets everything after 6 idle hours.
import { CODE_LETTERS, cleanCode } from '../src/online/protocol';
import { ROOM_LIFE_MS, type RoomData } from '../src/online/room';
import { Host, type Conn } from './host';

// The few Cloudflare types used here, so the project needs no extra package to check this file.
interface CfSocket extends WebSocket {
  serializeAttachment(v: unknown): void;
  deserializeAttachment(): unknown;
}
interface Ctx {
  storage: { get<T>(k: string): Promise<T | undefined>; put(k: string, v: unknown): Promise<void>; deleteAll(): Promise<void>; setAlarm(at: number): Promise<void>; deleteAlarm(): Promise<void> };
  acceptWebSocket(ws: CfSocket): void;
  getWebSockets(): CfSocket[];
  blockConcurrencyWhile(fn: () => Promise<void>): void;
}
interface Env {
  ROOMS: { idFromName(name: string): unknown; get(id: unknown): { fetch(url: string, init?: RequestInit): Promise<Response>; fetch(req: Request): Promise<Response> } };
  /** Web addresses the game is served from, separated by spaces. */
  ORIGINS: string;
}
declare const WebSocketPair: new () => { 0: CfSocket; 1: CfSocket };

const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join('');

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') ?? '';
    if (!env.ORIGINS.split(/\s+/).includes(origin)) return new Response('Not allowed from here', { status: 403 });
    const cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
    if (req.method === 'POST' && url.pathname === '/new') {
      for (let i = 0; i < 5; i++) {
        const code = newCode();
        const r = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(`https://room/claim?code=${code}`, { method: 'POST' });
        if (r.ok) return Response.json({ code }, { headers: cors });
      }
      return new Response('Busy, please try again', { status: 503, headers: cors });
    }
    const m = url.pathname.match(/^\/room\/([A-Z0-9]{5})$/);
    if (m && req.headers.get('Upgrade') === 'websocket') return env.ROOMS.get(env.ROOMS.idFromName(cleanCode(m[1]))).fetch(req);
    return new Response('Not found', { status: 404, headers: cors });
  },
};

export class RoomServer {
  private ctx: Ctx;
  private host: Host | null = null;
  private conns = new Map<CfSocket, Conn>();

  constructor(ctx: Ctx) {
    this.ctx = ctx;
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<RoomData>('room');
      if (saved) this.host = this.open(saved.code, saved);
    });
  }

  private open(code: string, saved: RoomData | null) {
    return new Host(code, saved, () => this.ctx.getWebSockets().map((ws) => this.conn(ws)));
  }

  /** The table sleeps between messages; who a socket belongs to is stored with the socket. */
  private conn(ws: CfSocket): Conn {
    let c = this.conns.get(ws);
    if (!c) {
      let token = (ws.deserializeAttachment() as string | null) ?? null;
      c = {
        get token() { return token; },
        set token(t) { token = t; ws.serializeAttachment(t); },
        send: (text) => ws.send(text),
        close: () => ws.close(1000, 'done'),
      };
      this.conns.set(ws, c);
    }
    return c;
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/claim') {
      if (this.host) return new Response('taken', { status: 409 });
      this.host = this.open(url.searchParams.get('code')!, null);
      this.host.room.data.touched = Date.now();
      await this.save();
      return new Response('ok');
    }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    if (!this.host) {
      pair[1].send(JSON.stringify({ t: 'error', text: 'There is no table with that code. Please check it.' }));
      pair[1].close(1000, 'no table');
    } else if (this.ctx.getWebSockets().length > 24) pair[1].close(1013, 'too many');
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }

  async webSocketMessage(ws: CfSocket, text: string | ArrayBuffer) {
    if (!this.host || typeof text !== 'string') return;
    this.host.message(this.conn(ws), text, Date.now());
    await this.save();
  }
  async webSocketClose(ws: CfSocket) {
    this.host?.closed(this.conn(ws), Date.now());
    this.conns.delete(ws);
    if (this.host) await this.save();
  }
  async webSocketError(ws: CfSocket) {
    await this.webSocketClose(ws);
  }

  async alarm() {
    if (!this.host) return;
    const now = Date.now();
    if (!this.ctx.getWebSockets().length && now >= this.host.room.data.touched + ROOM_LIFE_MS) {
      this.host = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    this.host.tick(now);
    await this.save();
  }

  private async save() {
    const room = this.host!.room;
    const now = Date.now();
    const idle = room.data.touched + ROOM_LIFE_MS;
    await this.ctx.storage.put('room', room.data);
    await this.ctx.storage.setAlarm(Math.max(now + 250, room.wake() ?? (idle > now ? idle : now + 3600_000)));
  }
}
