// Local stand-in for the Cloudflare server, for testing online play on one computer. Not for the internet.
//   npm run tables     then start the game with VITE_TABLES_URL=http://localhost:8790
import { createHash, randomInt } from 'node:crypto';
import { createServer } from 'node:http';
import type { Socket } from 'node:net';
import { CODE_LETTERS } from '../src/online/protocol';
import { Host, type Conn } from './host';

const rooms = new Map<string, { host: Host; conns: Set<Conn> }>();
const PORT = Number(process.env.PORT ?? 8790);

/** One WebSocket text frame. */
function frame(text: string, op = 1): Buffer {
  const body = Buffer.from(text);
  const n = body.length;
  const head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0x80 | op, 127, 0, 0, 0, 0]), Buffer.from(Uint32Array.of(n).buffer).reverse()]);
  return Buffer.concat([head, body]);
}

function listen(sock: Socket, onText: (t: string) => void) {
  let buf = Buffer.alloc(0);
  sock.on('data', (chunk: Buffer) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 6) return;
      let n = buf[1] & 127;
      let at = 2;
      if (n === 126) { n = buf.readUInt16BE(2); at = 4; } else if (n === 127) return void sock.destroy();
      if (buf.length < at + 4 + n) return;
      const mask = buf.subarray(at, at + 4);
      const body = Buffer.from(buf.subarray(at + 4, at + 4 + n).map((x, i) => x ^ mask[i % 4]));
      const op = buf[0] & 15;
      buf = buf.subarray(at + 4 + n);
      if (op === 8) sock.end(frame('', 8));
      else if (op === 1) onText(body.toString());
    }
  });
}

const server = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST' || req.url !== '/new') return void res.writeHead(404).end();
  const code = Array.from({ length: 5 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
  const conns = new Set<Conn>();
  rooms.set(code, { host: new Host(code, null, () => [...conns]), conns });
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ code }));
});

server.on('upgrade', (req, socket) => {
  const sock = socket as Socket;
  const accept = createHash('sha1').update(`${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const room = rooms.get(req.url?.split('/').pop() ?? '');
  if (!room) {
    sock.end(Buffer.concat([frame(JSON.stringify({ t: 'error', text: 'There is no table with that code. Please check it.' })), frame('', 8)]));
    return;
  }
  const c: Conn = { token: null, send: (t) => sock.write(frame(t)), close: () => sock.end(frame('', 8)) };
  room.conns.add(c);
  listen(sock, (t) => room.host.message(c, t, Date.now()));
  sock.on('error', () => sock.destroy());
  sock.on('close', () => {
    room.conns.delete(c);
    room.host.closed(c, Date.now());
  });
});

setInterval(() => {
  for (const { host } of rooms.values()) {
    const w = host.room.wake();
    if (w !== null && Date.now() >= w) host.tick(Date.now());
  }
}, 500);
server.listen(PORT, '127.0.0.1', () => console.log(`Tables at http://localhost:${PORT}`));
