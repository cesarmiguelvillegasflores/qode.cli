import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { RULE, JOBS_RULE, processes } from "../../src/extensions/processes/index.ts";
import { readProcesses } from "../../src/extensions/processes/list.ts";
import { jobEnvironment, userEnvironment, readMarker, mark } from "../../src/extensions/processes/marker.ts";
import { createLinux } from "../../src/extensions/processes/platforms/linux.ts";

const QODE = 100;
const PROJECT = "/p/web";
const OF_AGENT = ["PATH=/bin", `QODE_PROCESS=${QODE}:${PROJECT}`, "PI_SESSION_ID=a"];

interface Fake {
    parent: number;
    shellCommand?: string[];
    environment?: string[];
    start?: number;
}

// A /proc that has been on for 100 seconds.
async function createProc(t: TestContext, fakes: Record<number, Fake>) {
    const root = await mkdtemp(join(tmpdir(), "qode-proc-"));
    t.after(() => rm(root, { recursive: true }));
    await writeFile(join(root, "uptime"), "100.00 50.00\n");
    await mkdir(join(root, "sys"));
    for (const [pid, { parent, shellCommand = ["x"], environment = OF_AGENT, start = 1000 }] of Object.entries(fakes)) {
        const folder = join(root, pid);
        await mkdir(folder);
        await writeFile(join(folder, "stat"), `${pid} (a (odd) x) S ${parent} ${"0 ".repeat(17)}${start} 0 0\n`);
        await writeFile(join(folder, "cmdline"), shellCommand.map((part) => `${part}\0`).join(""));
        await writeFile(join(folder, "environ"), environment.map((variableName) => `${variableName}\0`).join(""));
    }
    return root;
}

const commands = async (root: string) => (await readProcesses(PROJECT, createLinux(root))).map(({ command }) => command);

test("shows those left without their command, oldest first", async (t) => {
    const root = await createProc(t, {
        1: { parent: 0, environment: [] },
        [QODE]: { parent: 1, environment: [] },
        // Its command has not ended.
        110: { parent: QODE, shellCommand: ["bash", "-c", "npm test"] },
        111: { parent: 110, shellCommand: ["npm test"] },
        120: { parent: 1, shellCommand: ["npm run dev"], start: 5000 },
        121: { parent: 120, shellCommand: ["sh", "-c", "vite"] },
        122: { parent: 121, shellCommand: ["/usr/bin/node", `${PROJECT}/node_modules/.bin/vite`] },
        130: { parent: 1, shellCommand: ["/usr/bin/node", `${PROJECT}/api.js`, "--port", "3000"], start: 4000 },
    });
    const list = await readProcesses(PROJECT, createLinux(root));
    assert.deepEqual(
        list.map(({ pid, command }) => [pid, command]),
        [[130, "node api.js --port 3000"], [120, "npm run dev"]],
    );
    // It started at 40 s of 100.
    assert.ok(Math.abs(Date.now() - list[0]!.from - 60_000) < 2000);
});

test("of a shell shows what it waits for, or its command if it is not a single thing", async (t) => {
    const root = await createProc(t, {
        20: { parent: 1, shellCommand: ["/bin/bash", "-c", "cd web && npm run dev > /tmp/x &"] },
        21: { parent: 20, shellCommand: ["npm run dev"] },
        30: { parent: 1, shellCommand: ["bash", "-c", "while true; do date; sleep 1; done &"], start: 2000 },
        40: { parent: 1, shellCommand: ["bash", "servir.sh"], start: 3000 },
    });
    assert.deepEqual(await commands(root), [
        "npm run dev",
        "while true; do date; sleep 1; done &",
        "bash servir.sh",
    ]);
});

test("leaves out those of another project, those pi runs on its own and those already ended", async (t) => {
    const root = await createProc(t, {
        20: { parent: 1, environment: ["QODE_PROCESS=100:/p/other", "PI_SESSION_ID=a"] },
        21: { parent: 1, environment: [`QODE_PROCESS=100:${PROJECT}`] },
        22: { parent: 1, environment: ["PI_SESSION_ID=a"] },
        23: { parent: 1, shellCommand: [] },
    });
    assert.deepEqual(await commands(root), []);
});

test("the mark comes back the same, even if the folder has odd characters", () => {
    const environment: NodeJS.ProcessEnv = {};
    const marker = { qode: 7, project: "/p/a:b=c\nd" };
    mark(environment, marker);
    const read = (another: string) => readMarker(`QODE_PROCESS=${environment["QODE_PROCESS"]}\0${another}\0`);
    assert.deepEqual(read("PI_SESSION_ID=x"), marker);
    assert.deepEqual(read("QODE_COMMAND=1"), marker);
    assert.equal(read("OTHER=1"), undefined);
});

test("a \"!\" command finds pi's programs, whatever PATH is called", () => {
    const de = (environment: NodeJS.ProcessEnv) => userEnvironment(environment, "/pi/bin");
    assert.deepEqual(de({ PATH: "/bin" }), { PATH: `/pi/bin${delimiter}/bin`, QODE_COMMAND: "1" });
    assert.deepEqual(de({ Path: "/pi/bin" }), { Path: "/pi/bin", QODE_COMMAND: "1" });
});

test("what a command launches counts as its own even if it does not keep the mark", async (t) => {
    const root = await createProc(t, {
        20: { parent: 1, shellCommand: ["npm run dev"] },
        21: { parent: 20, shellCommand: ["sh", "-c", "vite"], environment: [] },
        22: { parent: 21, shellCommand: ["vite"] },
    });
    assert.deepEqual(await commands(root), ["npm run dev"]);
});

test("the rule only goes to the prompt if bash is there", () => {
    const subscribers = new Map<string, Function>();
    processes({
        on: (event: string, fn: Function) => subscribers.set(event, fn),
        events: { on() {} },
        registerCommand() {},
        registerTool() {},
        registerMessageRenderer() {},
    } as unknown as ExtensionAPI);
    const rules = (selectedTools: string[]) => {
        const systemPromptOptions = { selectedTools, promptGuidelines: [] as string[] };
        subscribers.get("before_agent_start")!({ systemPromptOptions });
        return systemPromptOptions.promptGuidelines;
    };
    assert.deepEqual(rules(["read", "bash"]), [RULE]);
    assert.deepEqual(rules(["read", "bash", "bash_background"]), [JOBS_RULE]);
    assert.deepEqual(rules(["read"]), []);
});

test("bash_background's come out in the panel even if their qode still waits for them", async (t) => {
    const job = [...OF_AGENT, "QODE_JOB=3"];
    const root = await createProc(t, {
        [QODE]: { parent: 1, environment: [] },
        110: { parent: QODE, shellCommand: ["bash", "-c", "npm run dev"], environment: job },
        111: { parent: 110, shellCommand: ["npm run dev"], environment: job },
    });
    assert.deepEqual(await commands(root), ["npm run dev"]);
});

test("a job carries its number, and what another qode launches does not inherit it", () => {
    const environment = jobEnvironment({ PATH: "/bin" }, "/pi/bin", { session: "s", job: 4 });
    assert.equal(environment["PATH"], `/pi/bin${delimiter}/bin`);
    mark(environment, { qode: 7, project: "/p" });
    assert.equal(environment["QODE_JOB"], undefined);
    const readOne = readMarker("QODE_PROCESS=7:/p\0PI_SESSION_ID=s\0QODE_JOB=4\0");
    assert.deepEqual(readOne, { qode: 7, project: "/p", job: 4 });
});

// Starts the extension and returns the tools left active.
function activeOnes(hasUI: boolean, activeOnes: string[], origin = "builtin") {
    const subscribers = new Map<string, Function>();
    let stillLeft = activeOnes;
    processes({
        on: (event: string, fn: Function) => subscribers.set(event, fn),
        events: { on() {}, emit() {} },
        registerCommand() {},
        registerTool() {},
        registerMessageRenderer() {},
        getActiveTools: () => stillLeft,
        getAllTools: () => [{ name: "bash", sourceInfo: { source: origin } }],
        setActiveTools: (names: string[]) => (stillLeft = names),
    } as unknown as ExtensionAPI);
    subscribers.get("session_start")!({}, { cwd: PROJECT, hasUI, mode: "rpc", isIdle: () => true });
    subscribers.get("session_shutdown")!({ reason: "reload" });
    return stillLeft;
}

test("bash_background is only there with an interface and with pi's bash", (t) => {
    const marker = process.env["QODE_PROCESS"];
    t.after(() => {
        if (marker === undefined) delete process.env["QODE_PROCESS"];
        else process.env["QODE_PROCESS"] = marker;
    });
    const all = ["read", "bash", "bash_background"];
    assert.deepEqual(activeOnes(true, all), all);
    assert.deepEqual(activeOnes(false, all), ["read", "bash"]);
    assert.deepEqual(activeOnes(true, ["read", "bash_background"]), ["read"]);
    assert.deepEqual(activeOnes(true, all, "local"), ["read", "bash"]);
});
