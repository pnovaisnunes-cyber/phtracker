import { createServer } from "node:http";
import { handle } from "./lib/app.js";

const port = Number(process.env.PORT) || 3000;
createServer((req, res) => {
  handle(req, res).catch((e) => {
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: String(e.message || e) }));
  });
}).listen(port, () => console.log(`Painel em http://localhost:${port}`));
