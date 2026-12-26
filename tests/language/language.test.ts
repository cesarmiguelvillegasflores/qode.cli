import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { idiomaActual, ponerIdioma } from "../../src/shared/language.ts";
import { idioma } from "../../src/extensions/language/index.ts";

let agente = "";
const ajustes = () => join(agente, "qode.json");

beforeEach(() => {
    agente = mkdtempSync(join(tmpdir(), "qode-"));
    process.env["PI_CODING_AGENT_DIR"] = agente;
    process.env["LC_ALL"] = "en_US.UTF-8";
});
afterEach(() => {
    rmSync(agente, { recursive: true });
    ponerIdioma("en");
});

function abrir() {
    const manejadores = new Map<string, Function>();
    const oyentes: Function[] = [];
    const avisos: [texto: string, tipo: string][] = [];
    const preguntas: string[][] = [];
    const estado = { respuesta: undefined as string | undefined, listas: 0 };
    let comando: any;
    idioma({
        on: (evento: string, f: Function) => manejadores.set(evento, f),
        events: {
            on: (_evento: string, f: Function) => oyentes.push(f),
            emit: (_evento: string, datos: unknown) => oyentes.forEach((f) => f(datos)),
        },
        registerCommand: (_nombre: string, opciones: unknown) => (comando = opciones),
    } as unknown as ExtensionAPI);
    const ctx = {
        ui: {
            notify: (texto: string, tipo: string) => avisos.push([texto, tipo]),
            addAutocompleteProvider: () => estado.listas++,
            select: async (_titulo: string, opciones: string[]) => {
                preguntas.push(opciones);
                return estado.respuesta;
            },
        },
    };
    return {
        avisos,
        preguntas,
        estado,
        descripcion: () => comando.description,
        completar: (prefijo: string) => comando.getArgumentCompletions(prefijo),
        language: (argumentos = "") => comando.handler(argumentos, ctx),
        secciones: () => {
            const sections: Record<string, string> = {};
            manejadores.get("before_agent_start")!({ systemPromptOptions: { sections } });
            return sections;
        },
    };
}

test("sin elegir usa el del sistema y no le dice nada al modelo", () => {
    process.env["LC_ALL"] = "es_PE.UTF-8";
    const q = abrir();
    assert.equal(idiomaActual(), "es");
    assert.deepEqual(q.secciones(), {});
});

test("/language es cambia, guarda, rehace la lista y avisa al modelo", async () => {
    const q = abrir();
    const antes = q.descripcion();
    await q.language(" ES ");
    assert.equal(idiomaActual(), "es");
    assert.deepEqual(JSON.parse(readFileSync(ajustes(), "utf8")), { language: "es" });
    assert.notEqual(q.descripcion(), antes);
    assert.equal(q.estado.listas, 1);
    assert.equal(q.avisos[0]?.[1], "info");
    assert.match(q.secciones()["reply_language"] ?? "", /in Spanish/);

    // Al volver a abrirlo gana lo elegido, no el sistema.
    ponerIdioma("en");
    assert.match(abrir().secciones()["reply_language"] ?? "", /in Spanish/);
    assert.equal(idiomaActual(), "es");
});

test("sin argumento pregunta; Esc no cambia nada", async () => {
    const q = abrir();
    await q.language();
    assert.deepEqual(q.preguntas, [["English", "Español"]]);
    assert.equal(idiomaActual(), "en");
    assert.deepEqual(q.avisos, []);
    q.estado.respuesta = "Español";
    await q.language();
    assert.equal(idiomaActual(), "es");
});

test("rechaza un idioma que no hay, sin mostrar secuencias", async () => {
    const q = abrir();
    await q.language("fr\u001b[2K");
    assert.equal(idiomaActual(), "en");
    assert.equal(q.avisos[0]?.[1], "error");
    assert.doesNotMatch(q.avisos[0]?.[0] ?? "", /\u001b/);
});

test("autocompleta los idiomas", () => {
    const q = abrir();
    assert.deepEqual(q.completar("").map((o: any) => o.value), ["en", "es"]);
    assert.deepEqual(q.completar("e").map((o: any) => o.value), ["en", "es"]);
    assert.equal(q.completar("fr"), null);
    // Ya escrito entero, Enter debe ejecutar el comando.
    assert.equal(q.completar("es"), null);
});

test("si no puede guardar, avisa y el cambio sobrevive a /new", async () => {
    writeFileSync(ajustes(), "{roto");
    const q = abrir();
    await q.language("es");
    assert.equal(q.avisos[0]?.[1], "warning");
    ponerIdioma("en");
    const nueva = abrir();
    assert.equal(idiomaActual(), "es");
    // Al poder guardar, vuelve a mandar el archivo.
    writeFileSync(ajustes(), "{}");
    await nueva.language("en");
    assert.deepEqual(JSON.parse(readFileSync(ajustes(), "utf8")), { language: "en" });
});
