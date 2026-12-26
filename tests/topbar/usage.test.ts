import assert from "node:assert/strict";
import { test } from "node:test";
import {
    isFree,
    windowName,
    anthropicUsage,
    headerUsage,
    codexUsage,
    openRouterUsage,
    currentUsage,
} from "../../src/extensions/topbar/usage.ts";
import { planOf } from "../../src/extensions/topbar/plans.ts";

const NOW = Date.UTC(2026, 11, 23, 20, 0, 0);

test("Anthropic reports the 5-hour session and the week in the headers", () => {
    assert.deepEqual(
        headerUsage(
            {
                "anthropic-ratelimit-unified-5h-utilization": "0.12",
                "anthropic-ratelimit-unified-5h-reset": "1798070400",
                "anthropic-ratelimit-unified-7d-utilization": "0.3",
            },
            NOW,
        ),
        {
            windows: [
                { name: "5h", percentage: 12, resetAt: 1798070400000 },
                { name: "7d", percentage: 30, resetAt: undefined },
            ],
        },
    );
});

test("Codex reports percentages, duration and reset, regardless of case", () => {
    assert.deepEqual(
        headerUsage(
            {
                "X-Codex-Primary-Used-Percent": "42",
                "x-codex-primary-window-minutes": "300",
                "x-codex-primary-reset-after-seconds": "600",
                "x-codex-secondary-used-percent": "8",
                "x-codex-secondary-window-minutes": "10080",
            },
            NOW,
        ),
        {
            windows: [
                { name: "5h", percentage: 42, resetAt: NOW + 600_000 },
                { name: "7d", percentage: 8, resetAt: undefined },
            ],
        },
    );
});

test("without usage headers there is no datum", () => {
    assert.equal(headerUsage({ "content-type": "text/event-stream" }, NOW), undefined);
    assert.equal(headerUsage({ "x-codex-primary-used-percent": "" }, NOW), undefined);
    assert.equal(headerUsage({ "x-codex-primary-used-percent": "abc" }, NOW), undefined);
});

test("names each window by how long it lasts", () => {
    assert.deepEqual([300, 10080, 1440, 90, 45].map(windowName), ["5h", "7d", "1d", "90m", "45m"]);
});

test("Anthropic's query gives percentages and ISO dates", () => {
    assert.deepEqual(
        anthropicUsage({
            five_hour: { utilization: 37, resets_at: "2026-12-23T22:00:00Z" },
            seven_day: { utilization: 12.5, resets_at: null },
            seven_day_opus: null,
        }),
        {
            windows: [
                { name: "5h", percentage: 37, resetAt: Date.UTC(2026, 11, 23, 22) },
                { name: "7d", percentage: 12.5, resetAt: undefined },
            ],
        },
    );
    assert.equal(anthropicUsage({ error: "unauthorized" }), undefined);
});

test("Codex's query gives the main window and the weekly one", () => {
    assert.deepEqual(
        codexUsage(
            {
                rate_limit: {
                    primary_window: { used_percent: 20, limit_window_seconds: 18000, reset_after_seconds: 3600 },
                    secondary_window: { used_percent: 5, limit_window_seconds: 604800, reset_at: 1798070400 },
                },
            },
            NOW,
        ),
        {
            windows: [
                { name: "5h", percentage: 20, resetAt: NOW + 3_600_000 },
                { name: "7d", percentage: 5, resetAt: 1798070400000 },
            ],
        },
    );
    assert.equal(codexUsage({ rate_limit: null }, NOW), undefined);
});

// Real shape of OpenRouter's GET /api/v1/key, trimmed.
const settingKey = (changes: Record<string, unknown>) => ({
    data: {
        limit: null,
        limit_reset: null,
        limit_remaining: null,
        usage: 1.5,
        is_free_tier: true,
        free_model_daily_requests: { used: 5, limit: 50, remaining: 45 },
        ...changes,
    },
});
const MIDNIGHT = Date.UTC(2026, 11, 24);

test("OpenRouter uses the key's credit limit first, with its period", () => {
    assert.deepEqual(openRouterUsage(settingKey({ limit: 10, limit_remaining: 7.5 }), true, NOW), {
        windows: [{ name: undefined, percentage: 25, resetAt: undefined }],
    });
    assert.deepEqual(openRouterUsage(settingKey({ limit: 10, limit_remaining: 5, limit_reset: "daily" }), true, NOW), {
        windows: [{ name: "1d", percentage: 50, resetAt: MIDNIGHT }],
    });
});

test("without a limit and with a free model, counts the day's free requests", () => {
    assert.deepEqual(openRouterUsage(settingKey({}), true, NOW), {
        windows: [{ name: "1d", percentage: 10, resetAt: MIDNIGHT }],
    });
});

test("without a limit and with a paid model, shows what the key has spent", () => {
    assert.deepEqual(openRouterUsage(settingKey({}), false, NOW), { spent: 1.5 });
});

test("an unexpected reply gives no datum", () => {
    assert.equal(openRouterUsage(null, true, NOW), undefined);
    assert.equal(openRouterUsage({ error: "unauthorized" }, true, NOW), undefined);
    assert.equal(openRouterUsage({ data: {} }, true, NOW), undefined);
});

test("a model is free if it charges neither input nor output", () => {
    assert.equal(isFree({ cost: { input: 0, output: 0 } }), true);
    assert.equal(isFree({ cost: { input: 0, output: 1 } }), false);
});

test("a window whose reset has passed goes back to zero", () => {
    const usage = {
        windows: [
            { name: "5h", percentage: 80, resetAt: NOW - 1 },
            { name: "7d", percentage: 40, resetAt: NOW + 1 },
            { name: "usage", percentage: 10 },
        ],
    };
    assert.deepEqual(currentUsage(usage, NOW), {
        windows: [
            { name: "5h", percentage: 0, resetAt: undefined },
            { name: "7d", percentage: 40, resetAt: NOW + 1 },
            { name: "usage", percentage: 10 },
        ],
    });
    assert.deepEqual(currentUsage({ spent: 3 }, NOW), { spent: 3 });
    assert.equal(currentUsage(undefined, NOW), undefined);
});

test("the plan is the provider's, and on OpenRouter depends on whether the model is free", () => {
    const model = (provider: string, cost: number) =>
        ({ provider, cost: { input: cost, output: cost } }) as Parameters<typeof planOf>[0];
    assert.equal(planOf(model("anthropic", 0)), "anthropic");
    assert.equal(planOf(model("openrouter", 1)), "openrouter");
    assert.equal(planOf(model("openrouter", 0)), "openrouter:gratis");
});
