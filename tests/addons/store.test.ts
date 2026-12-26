import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import { freeName } from "../../src/extensions/addons/connect.ts";
import { isServerName } from "../../src/extensions/addons/manage.ts";
import { searchPackages } from "../../src/extensions/addons/store/packageSearch.ts";
import { isInstalled } from "../../src/extensions/addons/store/plugins.ts";
import { FEATURED_SERVERS } from "../../src/extensions/addons/store/catalog.ts";
import { searchRegistry, toOffers } from "../../src/extensions/addons/store/registry.ts";
import { downloadSkill, installSkill } from "../../src/extensions/addons/store/skillFiles.ts";
import { FEATURED_SKILLS, searchSkills } from "../../src/extensions/addons/store/skillSearch.ts";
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

test("each featured skill has a description", () => {
    for (const { skill } of FEATURED_SKILLS) {
        assert.ok((storeTexts().skills.descriptions as Record<string, string>)[skill], skill);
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
            server("a/asks", npm("pkg", { runtimeArguments: [{ isRequired: true }] })),
            server("a/plain", remote("http://a.test/mcp")),
            server("a/plain-part", remote("http://{tenant}.a.test/mcp")),
            server("a/header", remote("https://a.test/mcp", [{ name: "X Tenant\r\n", isRequired: true }])),
        ],
    });
    assert.deepEqual(offers, []);
    assert.deepEqual(toOffers(null), []);
});

test("what a server needs is kept, to be asked for", () => {
    const [tenant, header, args] = toOffers({
        servers: [
            server("a/part", {
                remotes: [
                    { type: "streamable-http", url: "https://{tenant}.a.test/mcp", variables: { tenant: { description: "You" } } },
                ],
            }),
            server("a/header", remote("https://a.test/mcp", [{ name: "X-Key", isSecret: true, value: "Token {key}" }])),
            server(
                "a/args",
                npm("pkg", {
                    packageArguments: [
                        { type: "named", name: "--db", isRequired: true },
                        { type: "positional", valueHint: "folder", isRequired: true },
                    ],
                }),
            ),
        ],
    });
    assert.deepEqual(tenant!.fill, [{ name: "tenant", required: true, secret: false, description: "You" }]);
    assert.deepEqual(
        [header!.access, header!.headers![0]!.template, header!.headers![0]!.secret],
        ["key", "Token {key}", true],
    );
    assert.deepEqual(args!.args!.map(({ name, flag }) => [name, flag]), [["--db", "--db"], ["folder", undefined]]);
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

const root = mkdtempSync(join(tmpdir(), "qode-store-"));
after(() => rmSync(root, { recursive: true, force: true }));

function repository(name: string, files: Record<string, string>, links: Record<string, string> = {}) {
    const folder = join(root, name);
    for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(folder, path)), { recursive: true });
        writeFileSync(join(folder, path), content);
    }
    for (const [path, target] of Object.entries(links)) {
        symlinkSync(target, join(folder, path));
    }
    const git = (...args: string[]) =>
        execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t.test", "-c", "commit.gpgsign=false", ...args], {
            cwd: folder,
            stdio: "ignore",
        });
    git("init", "-q");
    git("add", "-A");
    git("commit", "-qm", "one");
    return pathToFileURL(folder).href;
}

const manifest = (name: string) => `---\nname: ${name}\ndescription: Does ${name}.\n---\nSteps.\n`;

test("only the skill's folder is installed", async () => {
    const url = repository("repo", {
        "README.md": "not part of it",
        "skills/one/SKILL.md": manifest("one"),
        "skills/one/LICENSE.txt": "Some License\n",
        "skills/one/scripts/run.sh": "echo hi\n",
        "skills/two/SKILL.md": manifest("two"),
        "other/SKILL.md": manifest("by-header"),
    });
    const skill = await downloadSkill(url, "one", AbortSignal.timeout(60_000));
    assert.deepEqual(skill.files.map(({ path }) => path), ["SKILL.md", "LICENSE.txt", "scripts/run.sh"]);
    assert.deepEqual([skill.name, skill.description, skill.license], ["one", "Does one.", "Some License"]);
    const skills = join(root, "skills");
    const destination = installSkill(skill, skills);
    assert.deepEqual(readdirSync(skills), ["one"]);
    assert.equal(readFileSync(join(destination, "scripts/run.sh"), "utf8"), "echo hi\n");
    assert.throws(() => installSkill(skill, skills), { message: "exists" });
    skill.discard();
    assert.ok(!existsSync(skill.folder));

    const named = await downloadSkill(url, "by-header", AbortSignal.timeout(60_000));
    assert.equal(named.name, "by-header");
    named.discard();
    await assert.rejects(downloadSkill(url, "absent", AbortSignal.timeout(60_000)), { message: "notFound" });
});

test("a skill with a link inside is refused", { skip: process.platform === "win32" }, async () => {
    const url = repository("linked", { "s/SKILL.md": manifest("s") }, { "s/secret": "/etc/passwd" });
    await assert.rejects(downloadSkill(url, "s", AbortSignal.timeout(60_000)), { message: "links" });
});

test("skills.sh's results must name a repository", async () => {
    const answer = {
        skills: [
            { source: "a/b", skillId: "good", installs: 3 },
            { source: "--upload-pack=x", skillId: "bad" },
            { source: "a/b/c", skillId: "bad" },
            { source: "a/..", skillId: "bad" },
        ],
    };
    const fetcher = (async () => new Response(JSON.stringify(answer))) as typeof fetch;
    assert.deepEqual(await searchSkills("x", AbortSignal.timeout(1000), fetcher), [
        { repo: "a/b", skill: "good", installs: 3, featured: false },
    ]);
});

test("plugins are the most downloaded of npm, with names that are only names", async () => {
    const object = (name: string, monthly: number) => ({ package: { name, version: "1" }, downloads: { monthly } });
    const answer = { objects: [object("small", 1), object("@a/big", 9), object("x y", 99), object("-g", 50)] };
    const fetcher = (async () => new Response(JSON.stringify(answer))) as typeof fetch;
    const found = await searchPackages("", AbortSignal.timeout(1000), fetcher);
    assert.deepEqual(found.map(({ name }) => name), ["@a/big", "small"]);
    assert.ok(isInstalled("small", [{ source: "npm:small@1.0.0" }]));
    assert.ok(!isInstalled("small", [{ source: "npm:smaller" }]));
});

test("a server's name is not asked for: a taken one takes a number", () => {
    const servers = [{ name: "vercel", target: "https://mcp.vercel.com" }];
    assert.equal(freeName("vercel", servers, "https://mcp.vercel.com"), "vercel");
    assert.equal(freeName("vercel", servers, "https://other.test/mcp"), "vercel-2");
    assert.equal(freeName("linear", servers, "x"), "linear");
});
