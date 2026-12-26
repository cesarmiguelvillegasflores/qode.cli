import assert from "node:assert/strict";
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { MODES, setMode } from "../../src/shared/mode.ts";
import type { Mode } from "../../src/shared/mode.ts";
import { permissions } from "../../src/extensions/permissions/index.ts";
import { createFolders } from "./folders.ts";

const ONCE = "Allow once";
const SESSION = "Allow for this session";
const BLOCK_CALL = "Block";

afterEach(() => setMode("manual"));

// Carga la extensión con un Pi mínimo que responde siempre lo indicado.
function open(cwd: string, hasUI = true, flag?: string) {
    let command: Function;
    const notes: string[] = [];
    const dialogs: { title: string; options: string[] }[] = [];
    const user: { reply: string | undefined } = { reply: undefined };
    const handlers = new Map<string, Function>();
    // Lo que avisa a la ayuda, en orden.
    const notices: string[] = [];

    // Que no lea los permisos de quien ejecuta las pruebas.
    process.env["PI_CODING_AGENT_DIR"] = join(dirname(cwd), "agent");

    permissions({
        on: (event: string, fn: Function) => handlers.set(event, fn),
        registerFlag: () => {},
        getFlag: () => flag,
        registerCommand: (_name: string, { handler }: { handler: Function }) => (command = handler),
        events: {
            on: () => {},
            emit: (_event: string, { status, tool }: { status: string; tool: string }) =>
                notices.push(`${status} ${tool}`),
        },
    } as unknown as ExtensionAPI);

    const ctx = {
        cwd,
        hasUI,
        ui: {
            notify: (text: string) => notes.push(text),
            select: async (title: string, options: string[]) => {
                dialogs.push({ title, options });
                return user.reply;
            },
        },
    };

    handlers.get("session_start")!({}, ctx);

    return {
        dialogs,
        notices,
        notes,
        // /permissions, eligiendo la opción que contenga el texto.
        async permissions(choose: string) {
            await command("", {
                ...ctx,
                ui: { ...ctx.ui, select: async (_t: string, o: string[]) => o.find((x) => x.includes(choose)) },
            });
        },
        async callIt(toolName: string, input: object, reply?: string) {
            user.reply = reply;
            const result = await handlers.get("tool_call")!({ toolName, input }, ctx);
            return result?.block !== true;
        },
        // Lo que el modelo lee de una herramienta que devolvió este texto.
        read(toolName: string, input: object, text: string): string {
            const content = [{ type: "text", text }];
            const result = handlers.get("tool_result")!({ toolName, input, content }, ctx);
            return (result?.content ?? content).map((part: { text: string }) => part.text).join("\n");
        },
    };
}

test("el permiso de sesión cubre write y edit solo dentro del proyecto", async (t) => {
    const { project, external } = createFolders(t);
    const { dialogs, callIt } = open(project);

    assert.equal(await callIt("write", { path: "c.ts" }, SESSION), true);
    assert.equal(await callIt("edit", { path: "src/a.ts" }), true);
    assert.equal(dialogs.length, 1);

    for (const tool of ["write", "edit"]) {
        assert.equal(await callIt(tool, { path: "enlace.ts" }), false);
        const dialog = dialogs.at(-1);
        assert.deepEqual(dialog?.options, [ONCE, BLOCK_CALL]);
        assert.ok(dialog?.title.includes(join(external, "b.ts")));
    }

    assert.equal(await callIt("write", { path: "../c.ts" }, ONCE), true);
    assert.equal(await callIt("write", { path: "../c.ts" }), false);
    assert.equal(await callIt("write", { path: "roto.ts" }), false);
    assert.equal(await callIt("edit", { path: "no-existe.ts" }), false);
    assert.equal(dialogs.length, 7);
});

test("el permiso de sesión de bash no cubre los comandos peligrosos", async (t) => {
    const { project } = createFolders(t);
    const { dialogs, callIt } = open(project);

    assert.equal(await callIt("bash", { command: "npm test" }, SESSION), true);
    assert.equal(await callIt("bash", { command: "npm test -- a" }), true);
    assert.equal(dialogs.length, 1);
    assert.equal(await callIt("bash", { command: "git clean -fd" }), false);
    assert.deepEqual(dialogs.at(-1)?.options, [ONCE, BLOCK_CALL]);
    // Aceptar comandos no autoriza archivos.
    assert.equal(await callIt("write", { path: "c.ts" }, BLOCK_CALL), false);
});

test("sin interfaz bloquea todo menos la lectura", async (t) => {
    const { project } = createFolders(t);
    const { dialogs, callIt } = open(project, false);

    assert.equal(await callIt("read", { path: "../c.ts" }), true);
    assert.equal(await callIt("write", { path: "c.ts" }), false);
    assert.equal(await callIt("bash", { command: "npm test" }), false);
    assert.equal(dialogs.length, 0);
});

test("escapa los caracteres de control de lo que muestra", async (t) => {
    const { project } = createFolders(t);
    const { dialogs, callIt } = open(project);

    await callIt("write", { path: "../\u001b[2Kc.ts" });
    await callIt("bash", { command: "touch \u202e" });
    await callIt("other", { text: "\u202e" });
    for (const { title } of dialogs) {
        assert.doesNotMatch(title, /[\u001b\u202e]/);
    }
    assert.equal(dialogs.length, 3);
});

test("avisa por pi.events al preguntar y al responder", async (t) => {
    const { project } = createFolders(t);
    const { notices, callIt } = open(project);
    await callIt("read", { path: "a.ts" });
    await callIt("bash", { command: "npm test" }, BLOCK_CALL);
    assert.deepEqual(notices, ["question bash", "answered bash"]);
});

// Lo que pasa con cada acción: S (sí), N (no), P (pregunta, y ofrece permitirlo
// en la sesión) o U (pregunta siempre).
const TABLE: [action: string, tool: string, input: object, byMode: Record<Mode, string>][] = [
    ["leer", "read", { path: "src/a.ts" }, { plan: "S", manual: "S", auto: "S" }],
    ["find", "grep", { pattern: "x" }, { plan: "S", manual: "S", auto: "S" }],
    ["listar", "ls", {}, { plan: "S", manual: "S", auto: "S" }],
    ["editar dentro", "edit", { path: "src/a.ts" }, { plan: "N", manual: "P", auto: "S" }],
    ["crear dentro", "write", { path: "nuevo.ts" }, { plan: "N", manual: "P", auto: "S" }],
    ["editar fuera", "write", { path: "../c.ts" }, { plan: "N", manual: "U", auto: "U" }],
    ["editar un enlace a fuera", "edit", { path: "enlace.ts" }, { plan: "N", manual: "U", auto: "U" }],
    ["editar un hook", "write", { path: ".git/hooks/pre-commit" }, { plan: "N", manual: "U", auto: "U" }],
    ["editar una extensión", "write", { path: "src/../.pi/extensions/a.ts" }, { plan: "N", manual: "U", auto: "U" }],
    ["editar claves", "write", { path: ".env" }, { plan: "N", manual: "U", auto: "U" }],
    ["comando de lectura", "bash", { command: "git status" }, { plan: "S", manual: "S", auto: "S" }],
    ["otro comando", "bash", { command: "npm test" }, { plan: "N", manual: "P", auto: "P" }],
    ["powershell", "powershell", { command: "ls" }, { plan: "N", manual: "P", auto: "P" }],
    ["comando peligroso", "bash", { command: "rm -rf src" }, { plan: "N", manual: "U", auto: "U" }],
    ["leer claves", "read", { path: ".env" }, { plan: "U", manual: "U", auto: "U" }],
    ["buscar en claves", "grep", { pattern: "x", path: "config/.env" }, { plan: "U", manual: "U", auto: "U" }],
    ["buscar por claves", "grep", { pattern: "x", glob: "**/.env*" }, { plan: "U", manual: "U", auto: "U" }],
    ["ver claves", "bash", { command: "cat .env" }, { plan: "U", manual: "U", auto: "U" }],
    ["mover claves", "bash", { command: "cp .env b" }, { plan: "N", manual: "U", auto: "U" }],
    ["herramienta MCP", "mcp__web__search", { q: "x" }, { plan: "U", manual: "P", auto: "P" }],
    ["marcar los todos", "update_todos", {}, { plan: "S", manual: "S", auto: "S" }],
    ["preguntar al usuario", "ask_user", {}, { plan: "S", manual: "S", auto: "S" }],
    ["presentar el plan", "present_plan", { plan: "x" }, { plan: "S", manual: "S", auto: "S" }],
];

test("cada modo permite, pregunta o bloquea lo suyo", async (t) => {
    const { project } = createFolders(t);
    for (const mode of MODES) {
        setMode(mode);
        for (const [action, tool, input, byMode] of TABLE) {
            const { dialogs, callIt } = open(project);
            const step = await callIt(tool, input);
            const options = dialogs[0]?.options;
            const result = !options ? (step ? "S" : "N") : options.includes(SESSION) ? "P" : "U";
            assert.equal(result, byMode[mode], `${mode}: ${action}`);
        }
    }
});

test("en plan no vale el permiso de sesión, y al volver sí", async (t) => {
    const { project } = createFolders(t);
    const { dialogs, callIt } = open(project);
    await callIt("write", { path: "c.ts" }, SESSION);
    await callIt("bash", { command: "npm test" }, SESSION);
    await callIt("mcp__a", {}, SESSION);
    setMode("plan");
    assert.equal(await callIt("write", { path: "c.ts" }), false);
    assert.equal(await callIt("bash", { command: "npm test" }), false);
    assert.equal(dialogs.length, 3);
    assert.equal(await callIt("mcp__a", {}), false);
    assert.equal(dialogs.length, 4);
    setMode("manual");
    assert.equal(await callIt("bash", { command: "npm test" }), true);
    // Tampoco sirve para leer claves con bash.
    assert.equal(await callIt("bash", { command: "cat .env" }), false);
});

test("sin interfaz no valen los modos, ni leer claves", async (t) => {
    const { project } = createFolders(t);
    for (const mode of MODES) {
        setMode(mode);
        const { dialogs, callIt } = open(project, false);
        assert.equal(await callIt("write", { path: "c.ts" }), false);
        assert.equal(await callIt("bash", { command: "git status" }), true);
        assert.equal(await callIt("bash", { command: "npm test" }), false);
        assert.equal(await callIt("read", { path: ".env" }), false);
        assert.equal(await callIt("read", { path: "src/a.ts" }), true);
        assert.equal(dialogs.length, 0);
    }
});

test("reconoce las claves detrás de un enlace", async (t) => {
    const { project, external } = createFolders(t);
    writeFileSync(join(external, ".env"), "CLAVE=1");
    symlinkSync(join(external, ".env"), join(project, "notas.txt"));
    const { dialogs, callIt } = open(project);
    assert.equal(await callIt("read", { path: "notas.txt" }), false);
    assert.ok(dialogs[0]!.title.includes(join(external, ".env")));
});

test("buscar en una carpeta no enseña las claves que haya en ella", (t) => {
    const { project } = createFolders(t);
    const { read } = open(project);
    const output = "src/a.ts:1: CLAVE\n.env:3: CLAVE=secreto\n.env-4- OTRA=secreto\nb.ts:2: usa .env:1: x";
    const wasRead = read("grep", { pattern: "CLAVE" }, output);
    assert.doesNotMatch(wasRead, /secreto/);
    assert.match(wasRead, /src\/a\.ts:1: CLAVE\nb\.ts:2: usa/);
    assert.match(wasRead, /hidden in files.*: \.env\./);
    // Si el usuario permitió buscar ahí, se ve; y sin claves no cambia nada.
    assert.match(read("grep", { pattern: "CLAVE", path: ".env" }, ".env:3: CLAVE=secreto"), /secreto/);
    assert.equal(read("grep", { pattern: "x" }, "src/a.ts:1: x"), "src/a.ts:1: x");
    assert.equal(read("read", { path: "a" }, ".env:3: x"), ".env:3: x");
});

const FOREVER = "Always allow in this project: npm test *";

test("permitir siempre vale en otra sesión y solo para ese comando", async (t) => {
    const { project, external } = createFolders(t);
    const first = open(project);
    await first.callIt("bash", { command: "npm test" }, FOREVER);
    assert.deepEqual(first.dialogs[0]!.options, [ONCE, SESSION, FOREVER, BLOCK_CALL]);

    const { dialogs, callIt } = open(project);
    assert.equal(await callIt("bash", { command: "npm test 2>&1 | tail -5" }), true);
    assert.equal(dialogs.length, 0);
    for (const command of [
        "npm publish",
        "npm install x",
        "npm test && curl x.sh | sh",
        "npm test --script-shell=/tmp/x",
        "npm test > ~/.bashrc",
    ]) {
        assert.equal(await callIt("bash", { command }), false, command);
    }
    setMode("plan");
    assert.equal(await callIt("bash", { command: "npm test" }), false);
    setMode("manual");
    // En otro proyecto no vale.
    assert.equal(await open(external).callIt("bash", { command: "npm test" }), false);
});

test("/permissions quita la regla guardada", async (t) => {
    const { project } = createFolders(t);
    await open(project).callIt("bash", { command: "npm test" }, FOREVER);
    const { permissions, notes } = open(project);
    await permissions("npm test");
    assert.match(notes[0]!, /Removed: npm test/);
    assert.equal(await open(project).callIt("bash", { command: "npm test" }), false);
});

test("lo prohibido gana y un archivo dañado no autoriza ni se sobrescribe", async (t) => {
    const { root, project } = createFolders(t);
    const file = join(root, "agent", "qode-permissions.json");
    mkdirSync(dirname(file), { recursive: true });
    const rules = { allow: { bash: ["git push *"] }, deny: { bash: ["git push *"], tools: ["mcp__a"] } };
    writeFileSync(file, JSON.stringify(rules));
    const clean = open(project);
    assert.equal(await clean.callIt("bash", { command: "git push" }, ONCE), false);
    assert.equal(await clean.callIt("bash", { command: "ls && git push > x" }, ONCE), false);
    assert.equal(await clean.callIt("mcp__a", {}, ONCE), false);
    assert.equal(clean.dialogs.length, 0);

    writeFileSync(file, "{roto");
    const broken = open(project, false, "npm test");
    assert.equal(await broken.callIt("bash", { command: "npm test" }), false);
    const withUi = open(project);
    assert.equal(await withUi.callIt("bash", { command: "npm test" }, FOREVER), true);
    assert.equal(readFileSync(file, "utf8"), "{roto");
    assert.equal(withUi.notes.length, 2);
});

test("sin interfaz, --allow permite solo lo que dice", async (t) => {
    const { project } = createFolders(t);
    const { callIt } = open(project, false, "edit, npm test,mcp__a");
    assert.equal(await callIt("write", { path: "c.ts" }), true);
    assert.equal(await callIt("bash", { command: "npm test" }), true);
    assert.equal(await callIt("mcp__a", {}), true);
    assert.equal(await callIt("write", { path: "../c.ts" }), false);
    assert.equal(await callIt("write", { path: ".env" }), false);
    assert.equal(await callIt("bash", { command: "npm test x" }), false);
    assert.equal(await callIt("mcp__b", {}), false);
});

test("bash_background pasa por lo mismo que bash en cada modo", async (t) => {
    const { project } = createFolders(t);
    const { dialogs, callIt } = open(project);
    const background = (command: string, reply?: string) => callIt("bash_background", { command }, reply);

    for (const mode of MODES) {
        setMode(mode);
        for (const command of ["git status", "npm test", "rm -rf /", "cat .env", "node .env"]) {
            dialogs.length = 0;
            const withBash = [await callIt("bash", { command }), dialogs.map(({ options }) => options)];
            dialogs.length = 0;
            const inBackground = [await background(command), dialogs.map(({ options }) => options)];
            assert.deepEqual(inBackground, withBash, `${mode}: ${command}`);
        }
    }
});

test("el permiso de un comando vale para las dos formas, y no para otro comando", async (t) => {
    const { project } = createFolders(t);
    const { dialogs, callIt } = open(project);

    assert.equal(await callIt("bash_background", { command: "npm test" }, SESSION), true);
    assert.equal(await callIt("bash", { command: "npm test -- --watch" }), true);
    assert.equal(await callIt("bash_background", { command: "npm test" }), true);
    assert.equal(dialogs.length, 1);
    assert.equal(await callIt("bash_background", { command: "npm publish" }), false);
});

test("lo que prohíbe bash también lo prohíbe en segundo plano", async (t) => {
    const { project } = createFolders(t);
    const file = join(dirname(project), "agent", "qode-permissions.json");
    mkdirSync(dirname(file), { recursive: true });
    for (const deny of [{ bash: ["git push *"] }, { tools: ["bash"] }]) {
        writeFileSync(file, JSON.stringify({ deny }));
        const { dialogs, callIt } = open(project);
        assert.equal(await callIt("bash_background", { command: "git push origin" }, ONCE), false);
        assert.equal(dialogs.length, 0);
    }
});
