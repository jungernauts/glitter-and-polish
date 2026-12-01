const maxBodyBytes = 8192;

function reply(res, code, json) {
    res.statusCode = code;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.end(JSON.stringify(json));
}

function serviceUrl(base, operation) {
    const url = new URL(base);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(loopback && url.protocol === "http:"))
        || url.username || url.password || url.search || url.hash) {
        throw new Error("Invalid booking API URL");
    }
    return new URL(`/api/booking/${operation}`, url);
}

function sameOrigin(req) {
    const origin = req.headers.origin;
    if (typeof origin !== "string" || (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")) return false;
    try {
        const url = new URL(origin);
        const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
        return url.host === req.headers.host && (url.protocol === "https:" || (loopback && url.protocol === "http:"));
    } catch {
        return false;
    }
}

async function readBody(req) {
    const declaredBytes = Number(req.headers["content-length"]);
    if (declaredBytes > maxBodyBytes) return null;
    if (req.body !== undefined) {
        const raw = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
        return raw && Buffer.byteLength(raw) <= maxBodyBytes ? raw : null;
    }
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
        total += chunk.length;
        if (total > maxBodyBytes) {
            req.resume();
            return null;
        }
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
}

export function bookingProxy(operation, env = process.env, getPlatformHeaders) {
    return async (req, res) => {
        const method = operation === "requests" ? "POST" : "GET";
        if (req.method !== method) {
            res.setHeader("Allow", method);
            return reply(res, 405, { error: "method_not_allowed" });
        }
        const { SALON_STUDIO_BOOKING_URL: base, SALON_STUDIO_BOOKING_TOKEN: token } = env;
        if (env.VITE_SALON_STUDIO_BOOKING !== "1" || !base || !token) {
            return reply(res, 503, { error: "booking_unavailable" });
        }
        const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
        let body;
        if (method === "POST") {
            if (!sameOrigin(req)) return reply(res, 403, { error: "origin_not_allowed" });
            if (req.headers["content-type"]?.split(";")[0] !== "application/json") {
                return reply(res, 415, { error: "unsupported_content_type" });
            }
            try {
                body = await readBody(req);
                if (body === null) return reply(res, 413, { error: "body_too_large" });
                JSON.parse(body);
            } catch {
                return reply(res, 400, { error: "invalid_request" });
            }
            headers["Content-Type"] = "application/json";
        }

        try {
            const url = serviceUrl(base, operation);
            if (operation === "availability") {
                const query = new URL(req.url, "http://localhost").searchParams;
                for (const key of ["date", "view", "serviceIds", "technicianId"]) {
                    if (query.has(key)) url.searchParams.set(key, query.get(key));
                }
            }
            if (getPlatformHeaders) Object.assign(headers, await getPlatformHeaders());
            const response = await fetch(url, {
                method, headers, body, redirect: "error", signal: AbortSignal.timeout(10_000),
            });
            if (!response.ok) {
                // Avoid sending infrastructure or database response details back to the browser.
                const status = [400, 409, 422, 429].includes(response.status) ? response.status : 503;
                const code = (await response.json().catch(() => null))?.error?.code;
                const knownCode = ["slot_unavailable", "service_unavailable", "request_id_reused"].includes(code);
                return reply(res, status, { error: knownCode ? code : "booking_request_failed" });
            }
            return reply(res, response.status, await response.json());
        } catch {
            return reply(res, 503, { error: "booking_unavailable" });
        }
    };
}
