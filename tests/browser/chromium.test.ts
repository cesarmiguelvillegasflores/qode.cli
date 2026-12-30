import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { choosesBrowser, findChromium } from "../../src/extensions/browser/chromium.ts";
import { createPathSetter } from "../../src/extensions/browser/environment.ts";

const CHROME = {
    linux: "/opt/google/chrome/chrome",
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
};
const CHROMIUM = {
    linux: "/usr/bin/chromium",
    darwin: "/Applications/Chromium.app/Contents/MacOS/Chromium",
    win32: "C:\\Users\\a\\AppData\\Local\\Chromium\\Application\\chrome.exe",
};
const ENV = {
    linux: { PATH: "/usr/local/bin:/usr/bin" },
    darwin: { PATH: "/usr/bin" },
    win32: { LOCALAPPDATA: "C:\\Users\\a\\AppData\\Local", PROGRAMFILES: "C:\\Program Files" },
};

test("Chromium is only used where Chrome is not, on each system", () => {
    for (const platform of ["linux", "darwin", "win32"] as const) {
        const find = (...installed: string[]) =>
            findChromium({ platform, env: ENV[platform], home: "/home/a", isProgram: (path) => installed.includes(path) });
        assert.equal(find(CHROMIUM[platform]), CHROMIUM[platform], platform);
        assert.equal(find(CHROME[platform], CHROMIUM[platform]), undefined, platform);
        assert.equal(find(), undefined, platform);
    }
});

test("on Linux it is also found by its other name and as a snap", () => {
    for (const path of ["/usr/bin/chromium-browser", "/snap/bin/chromium"]) {
        const isProgram = (each: string) => each === path;
        assert.equal(findChromium({ platform: "linux", env: ENV.linux, home: "/home/a", isProgram }), path);
    }
});

test("a server that already says which browser to use is noticed", (t) => {
    const folder = mkdtempSync(join(tmpdir(), "qode-browser-"));
    t.after(() => rmSync(folder, { recursive: true }));
    const file = join(folder, "mcp.json");
    const chooses = (entry: unknown) => {
        writeFileSync(file, JSON.stringify({ mcpServers: { any: entry } }));
        return choosesBrowser([join(folder, "none.json"), file]);
    };
    const args = (...more: string[]) => ({ command: "npx", args: ["-y", "@playwright/mcp@latest", ...more] });

    assert.equal(chooses(args()), false);
    assert.equal(chooses(args("--headless", "--isolated")), false);
    for (const more of [["--browser", "firefox"], ["--browser=firefox"], ["--executable-path", "/x"], ["--config", "c"]]) {
        assert.equal(chooses(args(...more)), true, more.join(" "));
    }
    assert.equal(chooses({ ...args(), env: { PLAYWRIGHT_MCP_BROWSER: "firefox" } }), true);
    // Another program's --config is not about the browser.
    assert.equal(chooses({ command: "other", args: ["--config", "c"] }), false);
    assert.equal(chooses({ url: "https://example.com/mcp" }), false);
    writeFileSync(file, "not json");
    assert.equal(choosesBrowser([file]), false);
});

test("the path is set, taken back when it is no longer wanted, and never over the user's", () => {
    const KEY = "PLAYWRIGHT_MCP_EXECUTABLE_PATH";
    const env: NodeJS.ProcessEnv = {};
    const set = createPathSetter(env);
    set(() => "/usr/bin/chromium");
    assert.equal(env[KEY], "/usr/bin/chromium");
    set(() => undefined);
    assert.equal(KEY in env, false);

    for (const theirs of [{ [KEY]: "/mine" }, { PLAYWRIGHT_MCP_BROWSER: "firefox" }]) {
        const kept: NodeJS.ProcessEnv = { ...theirs };
        createPathSetter(kept)(() => "/usr/bin/chromium");
        assert.deepEqual(kept, theirs);
    }
});
