/**
 * Localhost HTTP server serving static Web UI assets and `/api/scan`.
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanDirectory } from "./scanner.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "../web");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

/**
 * Start the local HTTP server bound strictly to 127.0.0.1.
 * @param {{ rootAbs: string, initialUseIgnore?: boolean, port?: number }} opts
 */
export async function startServer(opts) {
  const { rootAbs, initialUseIgnore = true, port = 0 } = opts;
  const cache = new Map();
  const inflight = new Map();

  async function getScan(useIgnore, refresh = false) {
    if (!refresh && cache.has(useIgnore)) {
      return cache.get(useIgnore);
    }
    const key = `${useIgnore}:${refresh}`;
    if (inflight.has(key)) return inflight.get(key);

    const promise = scanDirectory(rootAbs, { useIgnore }).then((result) => {
      cache.set(useIgnore, result);
      inflight.delete(key);
      return result;
    }).catch((err) => {
      inflight.delete(key);
      throw err;
    });
    inflight.set(key, promise);
    return promise;
  }

  // Run initial scan before listening so the CLI summary and first page load are instant.
  const initialScan = await getScan(initialUseIgnore, false);

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
      const pathname = reqUrl.pathname;

      if (req.method !== "GET") {
        res.writeHead(405, { "Content-Type": "text/plain" });
        res.end("Method Not Allowed");
        return;
      }

      if (pathname === "/api/scan") {
        const ignoreParam = reqUrl.searchParams.get("ignore");
        const useIgnore = ignoreParam === null ? initialUseIgnore : ignoreParam !== "0";
        const refresh = reqUrl.searchParams.get("refresh") === "1";
        const payload = await getScan(useIgnore, refresh);
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(payload));
        return;
      }

      const relAsset = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      if (relAsset.includes("..") || relAsset.includes("\0")) {
        res.writeHead(400, { "Content-Type": "text/plain" });
        res.end("Bad Request");
        return;
      }

      const filePath = path.join(WEB_DIR, relAsset);
      if (!filePath.startsWith(WEB_DIR + path.sep)) {
        res.writeHead(403, { "Content-Type": "text/plain" });
        res.end("Forbidden");
        return;
      }

      let data;
      try {
        data = await fs.promises.readFile(filePath);
      } catch {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not Found");
        return;
      }

      const ext = path.extname(filePath);
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      res.end(data);
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: err?.message || "Internal Server Error" }));
    }
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });

  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : port;
  const url = `http://127.0.0.1:${actualPort}`;

  return { server, url, port: actualPort, initialScan };
}
