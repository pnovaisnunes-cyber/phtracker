import { handle } from "../lib/app.js";

// Entrada para Vercel (ver vercel.json). Localmente use: npm start
export default function handler(req, res) {
  return handle(req, res);
}
