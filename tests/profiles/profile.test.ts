import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
    PROFILE_ENTRY,
    clampLevel,
    effectiveProfile,
    findModel,
    levelsOf,
    readProfiles,
    roleOf,
    saveProfiles,
} from "../../src/shared/profiles.ts";

const file = (text: string) => {
    const path = join(mkdtempSync(join(tmpdir(), "qode-profiles-")), "qode.json");
    writeFileSync(path, text);
    return path;
};

test("the reviewers share a role and the main one is not a subagent's", () => {
    assert.deepEqual(
        ["explorer", "writer", "verifier", "review-risk", "main", "other"].map(roleOf),
        ["explorer", "writer", "verifier", "review", undefined, undefined],
    );
});

test("what is not understood in the file is left out, and the other settings stay", () => {
    const path = file(
        JSON.stringify({
            language: "es",
            profiles: { default: { writer: { model: "p/m", thinking: "huge", fallback: 3 }, explorer: 1 } },
        }),
    );
    assert.deepEqual(readProfiles(path), { default: { writer: { model: "p/m" } }, projects: {} });
    saveProfiles(path, { projects: { "/p": { main: { thinking: "low" } } } });
    assert.deepEqual(readProfiles(path), { projects: { "/p": { main: { thinking: "low" } } } });
    assert.deepEqual(readProfiles(file("not json")), { projects: {} });
});

test("the session's profile wins over the project's, and it over the default", () => {
    const saved = {
        default: { main: { model: "p/default" } },
        projects: { "/project": { main: { model: "p/project" } } },
    };
    const entry = { type: "custom", customType: PROFILE_ENTRY, data: { main: { model: "p/session" } } };
    const of = (entries: (typeof entry)[], project: string) => {
        const { source, profile } = effectiveProfile(entries, saved, project);
        return [source, profile.main?.model];
    };
    assert.deepEqual(of([entry], "/project"), ["session", "p/session"]);
    assert.deepEqual(of([], "/project"), ["project", "p/project"]);
    assert.deepEqual(of([], "/other"), ["default", "p/default"]);
    // One emptied in the session also wins: that is how it goes back to the main model.
    assert.deepEqual(of([{ ...entry, data: {} as never }], "/project"), ["session", undefined]);
    assert.equal(effectiveProfile([], { projects: {} }, "/other").source, "none");
});

test("a model is only used if it can be", () => {
    const registry = {
        find: (provider: string, id: string) => (provider === "openrouter" && id === "a/b" ? { id } : undefined),
        hasConfiguredAuth: () => true,
    } as never;
    assert.ok(findModel(registry, "openrouter/a/b"));
    assert.equal(findModel(registry, "openrouter/c"), undefined);
    assert.equal(findModel(registry, "nothing"), undefined);
});

test("a level the model does not support becomes the nearest, upwards first", () => {
    const model = { reasoning: true, thinkingLevelMap: { minimal: null, xhigh: "xhigh" } };
    assert.deepEqual(levelsOf(model), ["off", "low", "medium", "high", "xhigh"]);
    assert.equal(clampLevel(model, "minimal"), "low");
    assert.equal(clampLevel(model, "max"), "xhigh");
    assert.equal(clampLevel({ reasoning: false }, "high"), "off");
});
