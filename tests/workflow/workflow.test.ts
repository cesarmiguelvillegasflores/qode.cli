import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { workflow } from "../../src/extensions/workflow/index.ts";
import { SKILLS_FOLDER, readRules } from "../../src/extensions/workflow/methodology.ts";

// Carga la extensión con un Pi mínimo y los ajustes en una carpeta aparte.
function open(t: TestContext) {
    const folder = mkdtempSync(join(tmpdir(), "qode-flujo-"));
    const previous = process.env["PI_CODING_AGENT_DIR"];
    process.env["PI_CODING_AGENT_DIR"] = folder;
    t.after(() => {
        if (previous === undefined) delete process.env["PI_CODING_AGENT_DIR"];
        else process.env["PI_CODING_AGENT_DIR"] = previous;
        rmSync(folder, { recursive: true, force: true });
    });

    const handlers = new Map<string, Function>();
    let command!: Function;
    const notes: string[] = [];
    workflow({
        on: (event: string, fn: Function) => handlers.set(event, fn),
        registerCommand: (_name: string, { handler }: { handler: Function }) => (command = handler),
        events: { on: () => {} },
    } as unknown as ExtensionAPI);

    const execute = (args: string, reply?: (options: string[]) => string | undefined) =>
        command(args, {
            ui: {
                notify: (text: string) => notes.push(text),
                select: async (_title: string, options: string[]) => reply?.(options),
            },
        });
    const rules = () => {
        const sections: Record<string, string> = {};
        handlers.get("before_agent_start")!({ systemPromptOptions: { sections } });
        return sections["workflow"];
    };
    const skills = () => handlers.get("resources_discover")!({}) as { skillPaths: string[] } | undefined;
    return { folder, execute, rules, skills, notes };
}

test("las reglas van en el prompt y las skills se ofrecen, salvo que se apague", async (t) => {
    const { folder, execute, rules, skills } = open(t);

    assert.equal(rules(), readRules());
    assert.deepEqual(skills(), { skillPaths: [SKILLS_FOLDER] });

    await execute("off");
    assert.equal(rules(), undefined);
    assert.equal(skills(), undefined);
    assert.equal(JSON.parse(readFileSync(join(folder, "qode.json"), "utf8")).workflow, false);

    await execute("", (options) => options[0]);
    assert.equal(rules(), readRules());
});

test("cerrar el menú o escribir otra cosa no cambia nada", async (t) => {
    const { execute, rules, notes } = open(t);
    await execute("", () => undefined);
    await execute("quizá");
    assert.equal(rules(), readRules());
    assert.equal(notes.length, 1);
});

test("un ajuste dañado no se sobrescribe", async (t) => {
    const { folder, execute, notes } = open(t);
    writeFileSync(join(folder, "qode.json"), "{roto");
    await execute("off");
    assert.equal(readFileSync(join(folder, "qode.json"), "utf8"), "{roto");
    assert.match(notes[0]!, /could not be saved/);
});

test("las reglas son cortas: van en cada petición", () => {
    assert.ok(readRules().split(/\s+/).length <= 600);
});

test("cada skill tiene el nombre de su carpeta y una descripción", () => {
    const folders = readdirSync(SKILLS_FOLDER);
    assert.ok(folders.length > 0);
    for (const folder of folders) {
        const [, header = ""] = readFileSync(join(SKILLS_FOLDER, folder, "SKILL.md"), "utf8").split("---\n");
        assert.match(header, new RegExp(`^name: ${folder}$`, "m"));
        assert.match(header, /^description: \S/m);
    }
});

test("las reglas nombran las skills que existen", () => {
    const skills = readdirSync(SKILLS_FOLDER);
    for (const [, name] of readRules().matchAll(/\b(qode-[a-z-]+) skill/g)) {
        assert.ok(skills.includes(name!), name);
    }
});
