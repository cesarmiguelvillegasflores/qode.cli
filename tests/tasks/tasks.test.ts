import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { MODE_EVENT, setMode } from "../../src/shared/mode.ts";
import { PLAN_EVENT, TASKS_EVENT, TASKS_TOOL, currentIndex } from "../../src/shared/tasks.ts";
import type { Task } from "../../src/shared/tasks.ts";
import { tasks } from "../../src/extensions/tasks/index.ts";
import { apply, createTasks, restore } from "../../src/extensions/tasks/list.ts";

const result = (toolName: string, details: unknown) =>
    ({ type: "message", message: { role: "toolResult", toolName, details } }) as any;

function prepare(branch: unknown[] = [], activeOnes = ["read"]) {
    const handlers = new Map<string, Function>();
    const subscribers = new Map<string, Function>();
    const lists: Task[][] = [];
    const status = { branch, activeOnes };
    let tool: any;
    tasks({
        on: (event: string, f: Function) => handlers.set(event, f),
        registerTool: (definition: unknown) => (tool = definition),
        getActiveTools: () => status.activeOnes,
        setActiveTools: (names: string[]) => (status.activeOnes = names),
        events: {
            on: (event: string, f: Function) => subscribers.set(event, f),
            emit: (event: string, data: any) => event === TASKS_EVENT && lists.push(data.tasks),
        },
    } as unknown as ExtensionAPI);
    const ctx = { sessionManager: { getBranch: () => status.branch } };
    handlers.get("session_start")!({}, ctx);
    return {
        status,
        list: () => lists.at(-1)!,
        changeMode: () => subscribers.get(MODE_EVENT)!(),
        approve: (steps: string[]) => subscribers.get(PLAN_EVENT)!({ steps }),
        goTo: (another: unknown[]) => {
            status.branch = another;
            handlers.get("session_tree")!({}, ctx);
        },
        mark: (params: unknown) => tool.execute("1", params),
        fromDocument: (list: Task[]) => subscribers.get("qode:work-tasks")!({ tasks: list }),
        tool: () => tool,
    };
}

test("without a plan there is a tool, and on approving it its steps are the list", async () => {
    const t = prepare();
    assert.deepEqual(t.list(), []);
    assert.deepEqual(t.status.activeOnes, ["read", TASKS_TOOL]);
    t.approve(["Read", " ", "Change"]);
    assert.deepEqual(t.list().map(({ title, status }) => [title, status]), [
        ["Read", "pending"],
        ["Change", "pending"],
    ]);
    assert.deepEqual(t.status.activeOnes, ["read", TASKS_TOOL]);
    const { content, details } = await t.mark({
        updates: [
            { step: 1, status: "completed" },
            { step: 2, status: "in_progress", note: "two files" },
        ],
    });
    assert.deepEqual(details.tasks, t.list());
    assert.equal(content[0].text, "1. [completed] Read\n2. [in_progress] Change (two files)");
});

test("a step that does not exist fails without changing anything", async () => {
    const t = prepare();
    t.approve(["Read"]);
    const bad = { updates: [{ step: 1, status: "completed" }, { step: 3, status: "completed" }] };
    await assert.rejects(t.mark(bad), /no step 3/);
    assert.equal(t.list()[0]!.status, "pending");
});

test("new steps go at the end and the note is kept", () => {
    const list = apply(
        [{ title: "A", status: "in_progress", note: "n" }],
        [{ step: 1, status: "completed" }, { step: 2, status: "in_progress" }],
        ["B"],
    );
    assert.deepEqual(list, [
        { title: "A", status: "completed", note: "n" },
        { title: "B", status: "in_progress" },
    ]);
    assert.equal(currentIndex(list), 1);
    assert.equal(currentIndex(createTasks(["A"])), 0);
});

test("the list comes from the session's current branch", () => {
    const plan = result("present_plan", { approved: "auto", steps: ["A", "B"] });
    const markedOne = result(TASKS_TOOL, { tasks: [{ title: "A", status: "completed" }] });
    const t = prepare([plan, markedOne, result("read", undefined)]);
    assert.equal(t.list()[0]!.status, "completed");
    t.goTo([plan]);
    assert.deepEqual(t.list(), createTasks(["A", "B"]));
    t.goTo([]);
    assert.deepEqual(t.list(), []);
});

test("a new plan replaces the previous one and an unapproved one does not", () => {
    const plan = (steps: unknown, approved?: string) => result("present_plan", { approved, steps });
    assert.deepEqual(restore([plan(["A"], "manual"), plan(["B"], "auto")]).tasks, createTasks(["B"]));
    assert.deepEqual(restore([plan(["A"], "manual"), result("present_plan", {})]).tasks, createTasks(["A"]));
});

test("what is not understood in the session is ignored", () => {
    const oddOne = result(TASKS_TOOL, {
        tasks: [null, { title: 3, status: "pending" }, { title: "X", status: "other" }, { title: "B", status: "pending" }],
    });
    assert.deepEqual(restore([oddOne]).tasks, createTasks(["B"]));
    // From an earlier version, which did not save the steps.
    assert.deepEqual(restore([result("present_plan", { approved: "auto" })]).tasks, []);
});

test("the model writes its list without a plan and starts another with replace", async () => {
    const t = prepare();
    await t.mark({ add: ["A", "B"] });
    await t.mark({ add: ["C"] });
    assert.deepEqual(t.list(), createTasks(["A", "B", "C"]));
    await t.mark({ replace: true, add: ["D"], updates: [{ step: 1, status: "in_progress" }] });
    assert.deepEqual(t.list(), [{ title: "D", status: "in_progress" }]);
    await t.mark({ replace: true });
    assert.deepEqual(t.list(), []);
});

test("in plan mode it does not have the tool", () => {
    const t = prepare();
    setMode("plan");
    t.changeMode();
    assert.deepEqual(t.status.activeOnes, ["read"]);
    setMode("manual");
    t.changeMode();
    assert.deepEqual(t.status.activeOnes, ["read", TASKS_TOOL]);
});

test("the tasks of a document are only updated with its tool, and are recovered", async () => {
    const work = { name: "csv", tasks: [{ title: "A", status: "pending" }] };
    const t = prepare([result("qode_update_work", work)]);
    assert.deepEqual(t.list(), work.tasks);
    await assert.rejects(t.mark({ replace: true, add: ["B"] }), /qode_update_work/);
    t.fromDocument([{ title: "A", status: "completed" }]);
    await t.mark({ replace: true, add: ["B"] });
    assert.deepEqual(t.list(), [{ title: "B", status: "pending" }]);

    const message = { type: "custom_message", customType: "qode-work", details: work };
    assert.deepEqual(restore([result("update_todos", { tasks: [] }), message] as any), { tasks: work.tasks, fromDocument: true });
});
