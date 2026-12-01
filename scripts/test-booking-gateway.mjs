import assert from "node:assert/strict";
import { test } from "node:test";
import { bookingProxy } from "../server/salon-booking-proxy.js";

test("the booking gateway forwards both date-window and single-date availability", async (context) => {
    const key = "fictional-private-test-key";
    const calls = [];
    context.mock.method(globalThis, "fetch", async (url, options) => {
        calls.push({ url, options });
        return Response.json(url.searchParams.has("view")
            ? { dates: [{ date: "2027-02-10", available: false }, { date: "2027-02-11", available: true }] }
            : { date: "2027-02-11", slots: [{ start: "10:00", end: "10:45" }] });
    });
    const availability = bookingProxy("availability", {
        VITE_SALON_STUDIO_BOOKING: "1", SALON_STUDIO_BOOKING_URL: "https://studio.example.test", SALON_STUDIO_BOOKING_TOKEN: key,
    });
    async function lookup(query) {
        const response = {
            headers: new Headers(),
            setHeader(name, value) { this.headers.set(name, value); },
            end(payload) { this.body = JSON.parse(payload); },
        };
        await availability({ method: "GET", url: `/api/salon-booking/availability?${query}` }, response);
        assert.equal(response.statusCode, 200);
        assert.equal(response.headers.get("cache-control"), "no-store");
        return response.body;
    }

    const dates = await lookup("view=dates&serviceIds=1&technicianId=7&ignored=1");
    assert.deepEqual(dates.dates.map(({ available }) => available), [false, true]);
    const day = await lookup("date=2027-02-11&serviceIds=1");
    assert.equal(day.slots[0].start, "10:00");
    assert.deepEqual(calls.map(({ url }) => [url.pathname, [...url.searchParams]]), [
        ["/api/booking/availability", [["view", "dates"], ["serviceIds", "1"], ["technicianId", "7"]]],
        ["/api/booking/availability", [["date", "2027-02-11"], ["serviceIds", "1"]]],
    ]);
    assert.ok(calls.every(({ options }) => options.headers.Authorization === `Bearer ${key}`));
    assert.ok(!JSON.stringify({ dates, day }).includes(key));
});
