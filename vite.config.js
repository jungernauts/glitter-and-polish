import { defineConfig, loadEnv } from "vite";
import { resolve } from "path";
import { bookingProxy } from "./server/salon-booking-proxy.js";

function localBookingProxy(env) {
    function configure(server) {
        for (const route of ["catalog", "availability", "requests"]) {
            const pathname = `/api/salon-booking/${route}`;
            const proxy = bookingProxy(route, env);
            server.middlewares.use((req, res, next) => {
                if (req.url?.split("?")[0] === pathname) return void proxy(req, res);
                next();
            });
        }
    }
    return { name: "local-booking-proxy", configureServer: configure, configurePreviewServer: configure };
}

function demoPages() {
    return {
        name: "demo-pages",
        transformIndexHtml(html) {
            return {
                html: html
                    .replace(/<form\b[^>]*\bid="contactForm"[^>]*>[\s\S]*?<\/form>/, "<p>Contact messages are disabled in this demo.</p>")
                    .replace(/(<form\b[^>]*\bid="bookingForm"[^>]*?) action="[^"]*"/, "$1"),
                tags: [
                    { tag: "meta", attrs: { name: "robots", content: "noindex, nofollow" }, injectTo: "head" },
                    { tag: "p", children: "Booking demo. Use fictional information only.", injectTo: "body-prepend" },
                ],
            };
        },
    };
}

export default defineConfig(({ mode }) => {
    const directory = process.cwd();
    const env = { ...loadEnv(mode, directory, ["VITE_SALON_STUDIO_", "SALON_STUDIO_"]), ...process.env };
    const demo = mode === "demo";
    if (demo) env.VITE_SALON_STUDIO_BOOKING = "1";
    return {
        plugins: demo ? [localBookingProxy(env), demoPages()] : [localBookingProxy(env)],
        define: demo ? { "import.meta.env.VITE_SALON_STUDIO_BOOKING": JSON.stringify("1") } : {},
        build: {
            rollupOptions: {
                input: {
                    main: resolve(directory, "index.html"),
                    about: resolve(directory, "about.html"),
                    book: resolve(directory, "book.html"),
                },
            },
        },
    };
});
