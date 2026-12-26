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
        tool: () => tool,
    };
}

test("sin plan hay herramienta, y al aprobarlo sus pasos son la lista", async () => {
    const t = prepare();
    assert.deepEqual(t.list(), []);
    assert.deepEqual(t.status.activeOnes, ["read", TASKS_TOOL]);
    t.approve(["Leer", " ", "Cambiar"]);
    assert.deepEqual(t.list().map(({ title, status }) => [title, status]), [
        ["Leer", "pending"],
        ["Cambiar", "pending"],
    ]);
    assert.deepEqual(t.status.activeOnes, ["read", TASKS_TOOL]);
    const { content, details } = await t.mark({
        updates: [
            { step: 1, status: "completed" },
            { step: 2, status: "in_progress", note: "dos archivos" },
        ],
    });
    assert.deepEqual(details.tasks, t.list());
    assert.equal(content[0].text, "1. [completed] Leer\n2. [in_progress] Cambiar (dos archivos)");
});

test("un paso que no existe falla sin cambiar nada", async () => {
    const t = prepare();
    t.approve(["Leer"]);
    const bad = { updates: [{ step: 1, status: "completed" }, { step: 3, status: "completed" }] };
    await assert.rejects(t.mark(bad), /no step 3/);
    assert.equal(t.list()[0]!.status, "pending");
});

test("los pasos nuevos van al final y la nota se conserva", () => {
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

test("la lista sale de la rama actual de la sesión", () => {
    const plan = result("present_plan", { approved: "auto", steps: ["A", "B"] });
    const markedOne = result(TASKS_TOOL, { tasks: [{ title: "A", status: "completed" }] });
    const t = prepare([plan, markedOne, result("read", undefined)]);
    assert.equal(t.list()[0]!.status, "completed");
    t.goTo([plan]);
    assert.deepEqual(t.list(), createTasks(["A", "B"]));
    t.goTo([]);
    assert.deepEqual(t.list(), []);
});

test("un plan nuevo sustituye al anterior y uno sin aprobar no", () => {
    const plan = (steps: unknown, approved?: string) => result("present_plan", { approved, steps });
    assert.deepEqual(restore([plan(["A"], "manual"), plan(["B"], "auto")]), createTasks(["B"]));
    assert.deepEqual(restore([plan(["A"], "manual"), result("present_plan", {})]), createTasks(["A"]));
});

test("lo que no se entiende de la sesión se ignora", () => {
    const oddOne = result(TASKS_TOOL, {
        tasks: [null, { title: 3, status: "pending" }, { title: "X", status: "otro" }, { title: "B", status: "pending" }],
    });
    assert.deepEqual(restore([oddOne]), createTasks(["B"]));
    // De una versión anterior, que no guardaba los pasos.
    assert.deepEqual(restore([result("present_plan", { approved: "auto" })]), []);
});

test("el modelo escribe su lista sin plan y empieza otra con replace", async () => {
    const t = prepare();
    await t.mark({ add: ["A", "B"] });
    await t.mark({ add: ["C"] });
    assert.deepEqual(t.list(), createTasks(["A", "B", "C"]));
    await t.mark({ replace: true, add: ["D"], updates: [{ step: 1, status: "in_progress" }] });
    assert.deepEqual(t.list(), [{ title: "D", status: "in_progress" }]);
    await t.mark({ replace: true });
    assert.deepEqual(t.list(), []);
});

test("en el modo plan no tiene la herramienta", () => {
    const t = prepare();
    setMode("plan");
    t.changeMode();
    assert.deepEqual(t.status.activeOnes, ["read"]);
    setMode("manual");
    t.changeMode();
    assert.deepEqual(t.status.activeOnes, ["read", TASKS_TOOL]);
});
