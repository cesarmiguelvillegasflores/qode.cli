import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { currentLanguage, setLanguage } from "../../src/shared/language.ts";
import { language } from "../../src/extensions/language/index.ts";

let agent = "";
const settings = () => join(agent, "qode.json");

beforeEach(() => {
    agent = mkdtempSync(join(tmpdir(), "qode-"));
    process.env["PI_CODING_AGENT_DIR"] = agent;
    process.env["LC_ALL"] = "en_US.UTF-8";
});
afterEach(() => {
    rmSync(agent, { recursive: true });
    setLanguage("en");
});

function open() {
    const handlers = new Map<string, Function>();
    const subscribers: Function[] = [];
    const notices: [text: string, kind: string][] = [];
    const questions: string[][] = [];
    const status = { reply: undefined as string | undefined, lists: 0 };
    let command: any;
    language({
        on: (event: string, f: Function) => handlers.set(event, f),
        events: {
            on: (_event: string, f: Function) => subscribers.push(f),
            emit: (_event: string, data: unknown) => subscribers.forEach((f) => f(data)),
        },
        registerCommand: (_name: string, options: unknown) => (command = options),
    } as unknown as ExtensionAPI);
    const ctx = {
        ui: {
            notify: (text: string, kind: string) => notices.push([text, kind]),
            addAutocompleteProvider: () => status.lists++,
            select: async (_title: string, options: string[]) => {
                questions.push(options);
                return status.reply;
            },
        },
    };
    return {
        notices,
        questions,
        status,
        description: () => command.description,
        complete: (prefix: string) => command.getArgumentCompletions(prefix),
        language: (args = "") => command.handler(args, ctx),
        sectionList: () => {
            const sections: Record<string, string> = {};
            handlers.get("before_agent_start")!({ systemPromptOptions: { sections } });
            return sections;
        },
    };
}

test("sin elegir usa el del sistema y no le dice nada al modelo", () => {
    process.env["LC_ALL"] = "es_PE.UTF-8";
    const q = open();
    assert.equal(currentLanguage(), "es");
    assert.deepEqual(q.sectionList(), {});
});

test("/language es cambia, guarda, rehace la lista y avisa al modelo", async () => {
    const q = open();
    const before = q.description();
    await q.language(" ES ");
    assert.equal(currentLanguage(), "es");
    assert.deepEqual(JSON.parse(readFileSync(settings(), "utf8")), { language: "es" });
    assert.notEqual(q.description(), before);
    assert.equal(q.status.lists, 1);
    assert.equal(q.notices[0]?.[1], "info");
    assert.match(q.sectionList()["reply_language"] ?? "", /in Spanish/);

    // Al volver a abrirlo gana lo elegido, no el sistema.
    setLanguage("en");
    assert.match(open().sectionList()["reply_language"] ?? "", /in Spanish/);
    assert.equal(currentLanguage(), "es");
});

test("sin argumento pregunta; Esc no cambia nada", async () => {
    const q = open();
    await q.language();
    assert.deepEqual(q.questions, [["English", "Español"]]);
    assert.equal(currentLanguage(), "en");
    assert.deepEqual(q.notices, []);
    q.status.reply = "Español";
    await q.language();
    assert.equal(currentLanguage(), "es");
});

test("rechaza un idioma que no hay, sin mostrar secuencias", async () => {
    const q = open();
    await q.language("fr\u001b[2K");
    assert.equal(currentLanguage(), "en");
    assert.equal(q.notices[0]?.[1], "error");
    assert.doesNotMatch(q.notices[0]?.[0] ?? "", /\u001b/);
});

test("autocompleta los idiomas", () => {
    const q = open();
    assert.deepEqual(q.complete("").map((o: any) => o.value), ["en", "es"]);
    assert.deepEqual(q.complete("e").map((o: any) => o.value), ["en", "es"]);
    assert.equal(q.complete("fr"), null);
    // Ya escrito entero, Enter debe ejecutar el comando.
    assert.equal(q.complete("es"), null);
});

test("si no puede guardar, avisa y el cambio sobrevive a /new", async () => {
    writeFileSync(settings(), "{roto");
    const q = open();
    await q.language("es");
    assert.equal(q.notices[0]?.[1], "warning");
    setLanguage("en");
    const newOne = open();
    assert.equal(currentLanguage(), "es");
    // Al poder guardar, vuelve a mandar el archivo.
    writeFileSync(settings(), "{}");
    await newOne.language("en");
    assert.deepEqual(JSON.parse(readFileSync(settings(), "utf8")), { language: "en" });
});
