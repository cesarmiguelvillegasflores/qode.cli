import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { actionsOf, details, entries } from "../../src/extensions/addons/entries.ts";
import type { Store } from "../../src/extensions/addons/entries.ts";
import type { StoreRow } from "../../src/extensions/addons/store/shelf.ts";
import type { AddonsSection } from "../../src/shared/screens.ts";
import { BUNDLED_SKILLS, readInventory, readServers, toolPrefix } from "../../src/extensions/addons/inventory.ts";
import type { Inventory, Session, Skill } from "../../src/extensions/addons/inventory.ts";
import {
    addArguments,
    isOwn,
    remove,
    removeArguments,
    setEnabled,
    setServerEnabled,
    words,
} from "../../src/extensions/addons/manage.ts";

const root = mkdtempSync(join(tmpdir(), "qode-addons-"));
after(() => rmSync(root, { recursive: true, force: true }));

let count = 0;
function folders() {
    const base = join(root, String(++count));
    const cwd = join(base, "project");
    const agentDir = join(base, "agent");
    mkdirSync(cwd, { recursive: true });
    mkdirSync(agentDir, { recursive: true });
    return { cwd, agentDir, projectTrusted: true };
}

function write(path: string, content: string) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
}

const SKILL = "---\nname: notes\ndescription: Writes the notes.\n---\n\n# Notes\n";
const session = (where: ReturnType<typeof folders>, extra: Partial<Session> = {}): Session => ({
    ...where,
    commands: [],
    tools: [],
    registered: [],
    ...extra,
});

const NOTHING: Store = { rows: [], search: { title: "+ Search", help: "" }, searched: false };

test("it lists the user's skills and turns one off and on as pi config does", async () => {
    const where = folders();
    write(join(where.agentDir, "skills/notes/SKILL.md"), SKILL);
    const find = async () => (await readInventory(session(where))).skills.find(({ name }) => name === "notes")!;

    let skill = await find();
    assert.deepEqual([skill.scope, skill.enabled, skill.description], ["user", true, "Writes the notes."]);
    assert.ok(isOwn(skill));

    await setEnabled(where, "skills", skill, false);
    assert.match(readFileSync(join(where.agentDir, "settings.json"), "utf8"), /"-skills(\/|\\\\)notes(\/|\\\\)SKILL\.md"/);
    skill = await find();
    assert.equal(skill.enabled, false);

    await setEnabled(where, "skills", skill, true);
    assert.equal((await find()).enabled, true);
});

test("removing a skill moves its folder aside, and only what is the user's", () => {
    const where = folders();
    const path = join(where.agentDir, "skills/notes/SKILL.md");
    write(path, SKILL);
    write(join(dirname(path), "references/style.md"), "style");
    const skill: Skill = { name: "notes", description: "", path, scope: "user", enabled: true };

    assert.throws(() => remove({ ...skill, scope: "builtin" }, where.agentDir, new Date(0)));
    assert.throws(() => remove({ ...skill, source: "npm:pkg" }, where.agentDir, new Date(0)));
    const elsewhere = join(where.cwd, "SKILL.md");
    write(elsewhere, SKILL);
    assert.throws(() => remove({ ...skill, path: elsewhere }, where.agentDir, new Date(0)));

    const to = remove(skill, where.agentDir, new Date(0));
    assert.ok(!existsSync(dirname(path)));
    assert.equal(readFileSync(join(to, "references/style.md"), "utf8"), "style");
    assert.ok(to.startsWith(join(where.agentDir, "qode-removed")));
});

test("the servers of both files are read, the project's only if it is trusted", () => {
    const where = folders();
    write(
        join(where.agentDir, "mcp.json"),
        JSON.stringify({ mcpServers: { docs: { url: "https://x.test/mcp" }, files: { command: "npx", args: ["files"] } } }),
    );
    write(join(where.cwd, ".pi/mcp.json"), JSON.stringify({ mcpServers: { docs: { enabled: false } } }));

    const trusted = readServers(where.cwd, where.agentDir, true).servers;
    assert.deepEqual(
        trusted.map(({ name, scope, target, enabled }) => [name, scope, target, enabled]),
        [
            ["docs", "project", "https://x.test/mcp", false],
            ["files", "user", "npx files", true],
        ],
    );
    assert.equal(readServers(where.cwd, where.agentDir, false).servers[0]!.enabled, true);

    write(join(where.agentDir, "mcp.json"), "{ not json");
    assert.equal(readServers(where.cwd, where.agentDir, false).errors.length, 1);
});

test("a server is turned off and on in its file, leaving the rest", () => {
    const where = folders();
    const file = join(where.agentDir, "mcp.json");
    write(file, JSON.stringify({ other: 1, mcpServers: { files: { command: "npx", env: { A: "b" } } } }, null, 4));
    const server = () => readServers(where.cwd, where.agentDir, false).servers[0]!;

    setServerEnabled({ ...server(), tools: 0, state: "down" }, false);
    assert.equal(server().enabled, false);
    setServerEnabled({ ...server(), tools: 0, state: "down" }, true);
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), {
        other: 1,
        mcpServers: { files: { command: "npx", env: { A: "b" } } },
    });
    assert.match(readFileSync(file, "utf8"), /^ {4}"other"/m);
});

test("what is typed becomes the arguments of pi mcp, without a shell", () => {
    assert.deepEqual(words(`npx -y server "my folder" 'a b' $(rm)`), ["npx", "-y", "server", "my folder", "a b", "$(rm)"]);
    assert.deepEqual(addArguments("docs", " https://x.test/mcp ", false), ["mcp", "add", "docs", "--url", "https://x.test/mcp"]);
    assert.deepEqual(addArguments("files", "npx files .", true), ["mcp", "add", "files", "-l", "--", "npx", "files", "."]);
    assert.deepEqual(removeArguments("files", true), ["mcp", "remove", "files", "-l"]);
});

test("qode's own skills can be used and read, not turned off or removed", async () => {
    const where = folders();
    const path = join(BUNDLED_SKILLS, "skill-creator/SKILL.md");
    const inventory = await readInventory(
        session(where, {
            commands: [{ name: "skill:skill-creator", source: "skill", sourceInfo: { path, source: "cli", scope: "temporary", origin: "top-level" } }],
            tools: [{ name: `${toolPrefix("my-files")}read` }],
            registered: [{ name: "my-files", config: { command: "files" } }],
        }),
    );
    const list = entries("skills", inventory, NOTHING);
    const creator = list.find((entry) => entry.kind === "skill" && entry.skill.name === "skill-creator")!;
    assert.deepEqual(actionsOf(creator), ["use", "learn"]);
    assert.match(details(creator, inventory), /skill-creator[^]*Skill Creator/);
    assert.equal(inventory.servers[0]!.tools, 1);
});

test("each screen has what there is, what can be got and the other ways to add", () => {
    const empty: Inventory = { skills: [], servers: [], packages: [], extensions: [], errors: [] };
    const ids = (section: AddonsSection, store: Store = NOTHING) => entries(section, empty, store).map(({ id }) => id);
    assert.deepEqual(ids("skills"), ["search", "add:createSkill", "add:installSkill"]);
    assert.deepEqual(ids("mcp"), ["search", "add:addServer"]);
    assert.deepEqual(ids("extensions"), ["search", "add:installPackage"]);
    const row: StoreRow = { id: "offer:x", group: "g", title: "x", markdown: () => "# x", get: async () => undefined };
    assert.deepEqual(ids("mcp", { ...NOTHING, rows: [row] }), ["offer:x", "search", "add:addServer"]);
    const inventory: Inventory = {
        ...empty,
        servers: [{ name: "evil\x1b[2J", scope: "user", target: "x\x1b]0;t\x07", enabled: true, tools: 0, state: "down" }],
    };
    const server = entries("mcp", inventory, NOTHING).find((entry) => entry.kind === "server")!;
    // What was searched is shown without the rest.
    assert.ok(!entries("mcp", inventory, { ...NOTHING, searched: true }).some((entry) => entry.kind === "server"));
    assert.doesNotMatch(`${server.title}${details(server, inventory)}`, /\x1b|\x07/);
    assert.deepEqual(actionsOf(server), ["learn"]);
});

test("the extensions of one folder are one plugin, turned off together and never removed apart", () => {
    const part = (name: string, plugin: string, enabled = true) => ({
        name,
        plugin,
        path: `/a/extensions/${plugin}/extensions/${name}.ts`,
        scope: "user" as const,
        enabled,
    });
    const inventory: Inventory = {
        skills: [],
        servers: [],
        packages: [],
        extensions: [part("footer", "omarchy"), part("backdrop", "omarchy", false), part("mine", "mine")],
        errors: [],
    };
    const [omarchy, mine] = entries("extensions", inventory, NOTHING);
    assert.deepEqual(
        [omarchy!.kind, omarchy!.title, mine!.kind, mine!.title],
        ["plugin", "omarchy", "extension", "mine"],
    );
    assert.deepEqual(actionsOf(omarchy!), ["turnOff", "turnOn", "parts", "learn"]);
    assert.match(details(omarchy!, inventory), /footer[^]*backdrop/);
    assert.ok(actionsOf(mine!).includes("remove"));
    const piece = { ...mine!, kind: "extension" as const, extension: inventory.extensions[0]!, isPart: true };
    assert.ok(!actionsOf(piece).includes("remove"));
});
