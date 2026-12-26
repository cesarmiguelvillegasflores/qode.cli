import assert from "node:assert/strict";
import { test } from "node:test";
import { isServerName } from "../../src/extensions/addons/manage.ts";
import { FEATURED_SERVERS } from "../../src/extensions/addons/store/catalog.ts";
import { searchRegistry, toOffers } from "../../src/extensions/addons/store/registry.ts";
import { storeTexts } from "../../src/extensions/addons/store/texts.ts";

const server = (name: string, more: object) => ({ server: { name, description: "d", ...more } });
const npm = (identifier: string, more: object = {}) => ({
    packages: [{ registryType: "npm", identifier, version: "1.0.0", transport: { type: "stdio" }, ...more }],
});
const remote = (url: string, headers?: object[]) => ({ remotes: [{ type: "streamable-http", url, headers }] });

test("each featured server has a name and a description", () => {
    for (const offer of FEATURED_SERVERS) {
        assert.ok(isServerName(offer.id), offer.id);
        assert.ok((storeTexts().descriptions as Record<string, string>)[offer.id], offer.id);
    }
});

test("the registry's servers become addresses or commands", () => {
    const offers = toOffers({
        servers: [
            server("io.example/weather-mcp", remote("https://a.test/mcp")),
            server("com.example/mcp", remote("https://b.test/mcp", [{ name: "Authorization", isRequired: true }])),
            server("x.y/files", npm("@x/files", { environmentVariables: [{ name: "KEY", isSecret: true, isRequired: true }] })),
            server("x.y/box", {
                packages: [
                    {
                        registryType: "oci",
                        identifier: "ghcr.io/x/box:1",
                        transport: { type: "stdio" },
                        environmentVariables: [{ name: "TOKEN" }],
                    },
                ],
            }),
        ],
    });
    assert.deepEqual(
        offers.map(({ id, access, target }) => [id, access, target]),
        [
            ["weather", "remote", "https://a.test/mcp"],
            ["example", "key", "https://b.test/mcp"],
            ["files", "local", "npx -y @x/files@1.0.0"],
            ["box", "local", "docker run -i --rm -e TOKEN ghcr.io/x/box:1"],
        ],
    );
    assert.deepEqual(offers[2]!.env, [{ name: "KEY", required: true, secret: true, description: undefined }]);
});

test("what could slip options or words into a command is left out", () => {
    const offers = toOffers({
        servers: [
            server("a/flag", npm("--call=rm")),
            server("a/words", npm("pkg; rm -rf ~")),
            server("a/version", npm("pkg", { version: "1 --x" })),
            server("a/asks", npm("pkg", { packageArguments: [{ isRequired: true }] })),
            server("a/plain", remote("http://a.test/mcp")),
            server("a/template", remote("https://{tenant}.a.test/mcp")),
            server("a/header", remote("https://a.test/mcp", [{ name: "X-Tenant", isRequired: true }])),
        ],
    });
    assert.deepEqual(offers, []);
    assert.deepEqual(toOffers(null), []);
});

test("searching asks the registry for the words", async () => {
    let asked = "";
    const fetcher = (async (url: string) => {
        asked = url;
        return new Response(JSON.stringify({ servers: [server("a/b", remote("https://a.test/mcp"))] }));
    }) as typeof fetch;
    assert.equal((await searchRegistry("my db", AbortSignal.timeout(1000), fetcher)).length, 1);
    assert.match(asked, /search=my\+db&limit=50&version=latest$/);
});
