import { createServer } from "node:http";
import { join } from "node:path";
import { statSync, createReadStream } from "node:fs";
import serverApp from "./dist/server/server.js";

const PORT = process.env.PORT || 3000;

// Convert Node.js IncomingMessage to Web Standard Request
function createWebRequest(req) {
  const origin = `http://${req.headers.host || "localhost"}`;
  const url = new URL(req.url, origin);

  const headers = new Headers();
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    headers.append(req.rawHeaders[i], req.rawHeaders[i + 1]);
  }

  const init = {
    method: req.method,
    headers,
  };

  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = new ReadableStream({
      start(controller) {
        req.on("data", (chunk) => controller.enqueue(chunk));
        req.on("end", () => controller.close());
        req.on("error", (err) => controller.error(err));
      },
    });
    // Required by Node.js 18+ for streams
    init.duplex = "half";
  }

  return new Request(url.href, init);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    
    // 1. Static Asset Serving (Bypass SSR for performance)
    if (url.pathname !== "/" && url.pathname.includes(".")) {
      const filePath = join(process.cwd(), "dist/client", url.pathname);
      try {
        const stat = statSync(filePath);
        if (stat.isFile()) {
          const ext = filePath.split(".").pop();
          const mimeTypes = {
            js: "application/javascript",
            css: "text/css",
            html: "text/html",
            png: "image/png",
            jpg: "image/jpeg",
            jpeg: "image/jpeg",
            svg: "image/svg+xml",
            json: "application/json",
            woff: "font/woff",
            woff2: "font/woff2",
          };
          res.writeHead(200, {
            "Content-Type": mimeTypes[ext] || "application/octet-stream",
            "Cache-Control": "public, max-age=31536000, immutable"
          });
          createReadStream(filePath).pipe(res);
          return;
        }
      } catch (e) {
        // Not a file, let it fall through to SSR
      }
    }

    // 2. Map Web Request to TanStack SSR
    const webRequest = createWebRequest(req);
    const webResponse = await serverApp.fetch(webRequest);

    // 3. Map Web Response back to Node.js ServerResponse
    res.statusCode = webResponse.status;
    res.statusMessage = webResponse.statusText;

    webResponse.headers.forEach((value, key) => {
      // Handle multiple cookies properly
      if (key === 'set-cookie') {
        const existing = res.getHeader('set-cookie');
        const combined = existing ? (Array.isArray(existing) ? existing : [existing]).concat(value) : [value];
        res.setHeader('set-cookie', combined);
      } else {
        res.setHeader(key, value);
      }
    });

    if (webResponse.body) {
      // Pipe Web ReadableStream to Node.js WritableStream
      const reader = webResponse.body.getReader();
      async function read() {
        const { done, value } = await reader.read();
        if (done) {
          res.end();
          return;
        }
        res.write(value);
        read();
      }
      read();
    } else {
      res.end();
    }
  } catch (error) {
    console.error("Render SSR Server Error:", error);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "text/plain" });
      res.end("Internal Server Error");
    }
  }
});

// Bind to exactly what Render passes in process.env.PORT
server.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 Production TanStack SSR Server running on http://0.0.0.0:${PORT}`);
});
