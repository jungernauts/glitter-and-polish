import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { bookingProxy } from "./salon-booking-proxy.js";

const root = fileURLToPath(new URL("../dist", import.meta.url));
const typeByExtension = new Map([
    [".html", "text/html; charset=utf-8"],
    [".css", "text/css; charset=utf-8"],
    [".js", "text/javascript; charset=utf-8"],
    [".jpeg", "image/jpeg"],
    [".jpg", "image/jpeg"],
    [".png", "image/png"],
    [".svg", "image/svg+xml"],
]);

const env = { ...process.env, VITE_SALON_STUDIO_BOOKING: "1" };
const audience = env.SALON_STUDIO_GOOGLE_AUDIENCE;

if (!env.SALON_STUDIO_BOOKING_URL || !env.SALON_STUDIO_BOOKING_TOKEN) {
    throw new Error("The demo requires its own booking URL and token.");
}
if (env.K_SERVICE && !audience) {
    throw new Error("The Cloud Run demo requires its booking service audience.");
}

async function getPlatformHeaders() {
    if (!audience) return {};
    const identity = new URL("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity");
    identity.searchParams.set("audience", audience);
    const response = await fetch(identity, {
        headers: { "Metadata-Flavor": "Google" }, redirect: "error", signal: AbortSignal.timeout(2_000),
    });
    if (!response.ok) throw new Error("Could not authenticate the demo to Google Cloud.");
    return { "X-Serverless-Authorization": `Bearer ${await response.text()}` };
}

const routes = new Map(["catalog", "availability", "requests"].map((operation) => [
    `/api/salon-booking/${operation}`, bookingProxy(operation, env, getPlatformHeaders),
]));

createServer(async (req, res) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "connect-src 'self'; form-action 'none'");

    let pathname;
    try {
        pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch {
        return res.writeHead(400).end();
    }

    const handler = routes.get(pathname);
    if (handler) return handler(req, res);
    if (req.method !== "GET" && req.method !== "HEAD") {
        return res.writeHead(405, { Allow: "GET, HEAD" }).end();
    }

    const file = resolve(root, pathname === "/" ? "index.html" : `.${pathname}`);
    const contentType = typeByExtension.get(extname(file).toLowerCase());
    if (!file.startsWith(`${root}${sep}`) || !contentType) return res.writeHead(404).end();

    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return res.writeHead(404).end();

    res.writeHead(200, { "Content-Type": contentType, "Content-Length": info.size, "Cache-Control": "no-store" });
    if (req.method === "HEAD") return res.end();
    await pipeline(createReadStream(file), res).catch(() => res.destroy());
}).listen(Number(env.PORT ?? 8080), env.HOST ?? "127.0.0.1");
