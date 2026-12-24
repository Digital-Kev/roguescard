# Online tables

One table = one Durable Object. The server runs the real game (`src/online/room.ts`) and sends each player only what that player may see (`src/online/view.ts`). Nothing personal is stored except the nickname typed at the table, and a table is forgotten after 6 idle hours.

## Try it on one computer
1. `npm run tables`
2. In a second window, start the game with `VITE_TABLES_URL=http://localhost:8790`.

## Put it on Cloudflare (once there is an account)
1. `npx wrangler login` (you sign in yourself, in the browser)
2. `npx wrangler deploy --config server/wrangler.toml`
3. Build the game with `VITE_TABLES_URL` set to the address wrangler prints. Without it, the online button stays hidden.

`ORIGINS` in `wrangler.toml` lists the web addresses that may use the server.
