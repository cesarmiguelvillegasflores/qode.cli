import assert from "node:assert/strict";
import { test } from "node:test";
import { applyVisibility, isVisible, wantsVisible } from "../../src/extensions/browser/environment.ts";

const KEY = "PLAYWRIGHT_MCP_HEADLESS";

test("the browser is hidden unless the setting or the environment say otherwise", () => {
    const seen = (setting: unknown, env: NodeJS.ProcessEnv = {}) => {
        applyVisibility(env, setting);
        return [env[KEY], isVisible(env)];
    };
    assert.deepEqual(seen(undefined), ["true", false]);
    assert.deepEqual(seen("damaged"), ["true", false]);
    assert.deepEqual(seen(true), ["false", true]);
    assert.deepEqual(seen(false), ["true", false]);
    // Theirs is the default, and the setting wins over it.
    assert.deepEqual(seen(undefined, { [KEY]: "false" }), ["false", true]);
    assert.deepEqual(seen(undefined, { [KEY]: "0" }), ["0", true]);
    assert.deepEqual(seen(false, { [KEY]: "false" }), ["true", false]);
});

test("/qode:browser takes on and off, and without them it is the other one", () => {
    assert.equal(wantsVisible(" ON ", false), true);
    assert.equal(wantsVisible("on", true), true);
    assert.equal(wantsVisible("off", true), false);
    assert.equal(wantsVisible("", true), false);
    assert.equal(wantsVisible("", false), true);
});
