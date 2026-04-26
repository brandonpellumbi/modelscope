const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = process.cwd();
const preferredPort = Number(process.argv[2] || process.env.PORT || 4173);
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".csv": "text/csv; charset=utf-8"
};

function safePath(urlPath) {
  const clean = decodeURIComponent(urlPath.split("?")[0]);
  const resolved = path.resolve(root, clean === "/" ? "index.html" : clean.slice(1));
  return resolved.startsWith(root) ? resolved : path.join(root, "index.html");
}

function createServer() {
  return http.createServer((req, res) => {
    const filePath = safePath(req.url || "/");
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream" });
      res.end(data);
    });
  });
}

function listen(port, attemptsLeft = 20) {
  const server = createServer();
  server.on("error", (err) => {
    if (err.code === "EADDRINUSE" && attemptsLeft > 1) {
      listen(port + 1, attemptsLeft - 1);
      return;
    }
    throw err;
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`Serving ${path.basename(root)} at http://127.0.0.1:${port}`);
    console.log("Press Ctrl+C to stop.");
  });
}

listen(preferredPort);
