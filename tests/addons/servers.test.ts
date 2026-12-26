import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { ghLogin, ghStatus, isGitHub, parseTarget, suggestName } from "../../src/extensions/addons/connect.ts";
import { keyHeader, keyPath, removeKey, saveKey } from "../../src/extensions/addons/keys.ts";
import { addArguments, addServerValues } from "../../src/extensions/addons/manage.ts";
import { run } from "../../src/extensions/addons/run.ts";
import { isSensitive, namesSensitive } from "../../src/extensions/permissions/sensitive.ts";

const root = mkdtempSync(join(tmpdir(), "qode-servers-"));
after(() => rmSync(root, { recursive: true, force: true }));
const posix = { skip: process.platform === "win32" };

test("an address is recognized with or without https, and the rest is a command", () => {
    assert.equal(parseTarget(" https://api.githubcopilot.com/mcp/ ").url, "https://api.githubcopilot.com/mcp/");
    assert.equal(parseTarget("mcp.sentry.dev/mcp").url, "https://mcp.sentry.dev/mcp");
    assert.equal(parseTarget("npx -y server").url, undefined);
    assert.equal(parseTarget("./bin/server").url, undefined);
    assert.ok(isGitHub("https://api.githubcopilot.com/mcp/"));
    assert.ok(!isGitHub("https://api.githubcopilot.com.evil.test/"));
});

test("a name is suggested from the address or the package", () => {
    const names = {
        "https://api.githubcopilot.com/mcp/": "github",
        "https://mcp.sentry.dev/mcp": "sentry",
        "https://huggingface.co/mcp": "huggingface",
        "http://127.0.0.1:3000/mcp": "server",
        "npx -y @modelcontextprotocol/server-filesystem .": "filesystem",
        "npx -y @playwright/mcp@latest": "playwright",
        "npx -y chrome-devtools-mcp@latest": "chrome-devtools",
        "uvx mcp-server-git": "git",
        "node /tmp/mini-mcp.mjs": "mini",
    };
    for (const [target, name] of Object.entries(names)) {
        assert.equal(suggestName(target), name, target);
    }
});

test("headers go before the address, and variables and arguments with the command", () => {
    assert.deepEqual(addArguments("g", "https://a.test/mcp", false, { headers: [["Authorization", "Bearer ${T}"]] }), [
        "mcp", "add", "g", "--header", "Authorization=Bearer ${T}", "--url", "https://a.test/mcp",
    ]);
    const values = { env: [["KEY", "${KEY}"]] as [string, string][], args: ["--db", "a b; rm"] };
    assert.deepEqual(addArguments("s", "npx pkg", false, values), [
        "mcp", "add", "s", "--env", "KEY=${KEY}", "--", "npx", "pkg", "--db", "a b; rm",
    ]);
});

test("what is given later is added to the server, keeping the rest", () => {
    const file = join(root, "mcp.json");
    const before = { url: "https://a.test/mcp", headers: { authorization: "old", "X-Team": "t" } };
    writeFileSync(file, JSON.stringify({ mcpServers: { a: before, b: { command: "b" } } }));
    addServerValues(file, "a", { headers: [["Authorization", "new"]] });
    addServerValues(file, "b", { env: [["KEY", "v"]] });
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).mcpServers, {
        a: { url: "https://a.test/mcp", headers: { "X-Team": "t", Authorization: "new" } },
        b: { command: "b", env: { KEY: "v" } },
    });
    assert.throws(() => addServerValues(file, "c", {}));
});

test("a pasted key goes to a file only its user reads, which the agent cannot read freely", posix, async () => {
    const header = saveKey(root, "github", "  Bearer secret'value \n");
    const path = keyPath(root, "github");
    assert.equal(header, keyHeader(path));
    assert.equal(statSync(path).mode & 0o777, 0o600);
    // As pi does with "!": the shell prints the header's value.
    const { stdout } = await run("sh", ["-c", header.slice(1)]);
    assert.equal(stdout, "Bearer secret'value");
    assert.ok(isSensitive(path));
    assert.ok(namesSensitive(`cat ${path}`));
    assert.ok(isSensitive("/home/a/.pi/agent/mcp-auth.json"));
    removeKey(root, "github");
    assert.ok(!existsSync(path));

    assert.equal(saveKey(root, "docs", "${DOCS_TOKEN}"), "Bearer ${DOCS_TOKEN}");
    assert.ok(!existsSync(keyPath(root, "docs")));
    assert.throws(() => saveKey(root, "../x", "k"));
});

test("gh is asked for its session, and its code is read while it waits", posix, async () => {
    const gh = join(root, "gh");
    writeFileSync(
        gh,
        `#!/bin/sh
if [ "$2" = status ]; then exit 1; fi
echo "! One-time code (AB12-CD34) copied to clipboard" >&2
echo "Open this URL to continue in your web browser: https://github.com/login/device" >&2
`,
    );
    chmodSync(gh, 0o755);
    assert.equal(await ghStatus(gh), "signed-out");
    assert.equal(await ghStatus(join(root, "no-gh")), "missing");
    const seen: string[] = [];
    assert.ok(await ghLogin(AbortSignal.timeout(10_000), (code, url) => seen.push(code, url), gh));
    assert.deepEqual(seen, ["AB12-CD34", "https://github.com/login/device"]);
});

test("a program stops when the wait is cancelled", posix, async () => {
    const controller = new AbortController();
    const running = run("sleep", ["30"], { signal: controller.signal });
    setTimeout(() => controller.abort(), 100);
    assert.equal((await running).code, null);
});
