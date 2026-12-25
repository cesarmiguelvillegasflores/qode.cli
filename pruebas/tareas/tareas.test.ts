import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_MODO, ponerModo } from "../../src/comun/modo.ts";
import { EVENTO_PLAN, EVENTO_TAREAS, HERRAMIENTA_TAREAS, indiceActual } from "../../src/comun/tareas.ts";
import type { Tarea } from "../../src/comun/tareas.ts";
import { tareas } from "../../src/extensiones/tareas/index.ts";
import { aplicar, crearTareas, recuperar } from "../../src/extensiones/tareas/lista.ts";

const resultado = (toolName: string, details: unknown) =>
    ({ type: "message", message: { role: "toolResult", toolName, details } }) as any;

function preparar(rama: unknown[] = [], activas = ["read"]) {
    const manejadores = new Map<string, Function>();
    const oyentes = new Map<string, Function>();
    const listas: Tarea[][] = [];
    const estado = { rama, activas };
    let herramienta: any;
    tareas({
        on: (evento: string, f: Function) => manejadores.set(evento, f),
        registerTool: (definicion: unknown) => (herramienta = definicion),
        getActiveTools: () => estado.activas,
        setActiveTools: (nombres: string[]) => (estado.activas = nombres),
        events: {
            on: (evento: string, f: Function) => oyentes.set(evento, f),
            emit: (evento: string, datos: any) => evento === EVENTO_TAREAS && listas.push(datos.tareas),
        },
    } as unknown as ExtensionAPI);
    const ctx = { sessionManager: { getBranch: () => estado.rama } };
    manejadores.get("session_start")!({}, ctx);
    return {
        estado,
        lista: () => listas.at(-1)!,
        cambiarModo: () => oyentes.get(EVENTO_MODO)!(),
        aprobar: (pasos: string[]) => oyentes.get(EVENTO_PLAN)!({ pasos }),
        irA: (otra: unknown[]) => {
            estado.rama = otra;
            manejadores.get("session_tree")!({}, ctx);
        },
        marcar: (parametros: unknown) => herramienta.execute("1", parametros),
        herramienta: () => herramienta,
    };
}

test("sin plan hay herramienta, y al aprobarlo sus pasos son la lista", async () => {
    const t = preparar();
    assert.deepEqual(t.lista(), []);
    assert.deepEqual(t.estado.activas, ["read", HERRAMIENTA_TAREAS]);
    t.aprobar(["Leer", " ", "Cambiar"]);
    assert.deepEqual(t.lista().map(({ titulo, estado }) => [titulo, estado]), [
        ["Leer", "pending"],
        ["Cambiar", "pending"],
    ]);
    assert.deepEqual(t.estado.activas, ["read", HERRAMIENTA_TAREAS]);
    const { content, details } = await t.marcar({
        updates: [
            { step: 1, status: "completed" },
            { step: 2, status: "in_progress", note: "dos archivos" },
        ],
    });
    assert.deepEqual(details.tareas, t.lista());
    assert.equal(content[0].text, "1. [completed] Leer\n2. [in_progress] Cambiar (dos archivos)");
});

test("un paso que no existe falla sin cambiar nada", async () => {
    const t = preparar();
    t.aprobar(["Leer"]);
    const mala = { updates: [{ step: 1, status: "completed" }, { step: 3, status: "completed" }] };
    await assert.rejects(t.marcar(mala), /no step 3/);
    assert.equal(t.lista()[0]!.estado, "pending");
});

test("los pasos nuevos van al final y la nota se conserva", () => {
    const lista = aplicar(
        [{ titulo: "A", estado: "in_progress", nota: "n" }],
        [{ step: 1, status: "completed" }, { step: 2, status: "in_progress" }],
        ["B"],
    );
    assert.deepEqual(lista, [
        { titulo: "A", estado: "completed", nota: "n" },
        { titulo: "B", estado: "in_progress" },
    ]);
    assert.equal(indiceActual(lista), 1);
    assert.equal(indiceActual(crearTareas(["A"])), 0);
});

test("la lista sale de la rama actual de la sesión", () => {
    const plan = resultado("present_plan", { aprobado: "auto", pasos: ["A", "B"] });
    const marcada = resultado(HERRAMIENTA_TAREAS, { tareas: [{ titulo: "A", estado: "completed" }] });
    const t = preparar([plan, marcada, resultado("read", undefined)]);
    assert.equal(t.lista()[0]!.estado, "completed");
    t.irA([plan]);
    assert.deepEqual(t.lista(), crearTareas(["A", "B"]));
    t.irA([]);
    assert.deepEqual(t.lista(), []);
});

test("un plan nuevo sustituye al anterior y uno sin aprobar no", () => {
    const plan = (pasos: unknown, aprobado?: string) => resultado("present_plan", { aprobado, pasos });
    assert.deepEqual(recuperar([plan(["A"], "manual"), plan(["B"], "auto")]), crearTareas(["B"]));
    assert.deepEqual(recuperar([plan(["A"], "manual"), resultado("present_plan", {})]), crearTareas(["A"]));
});

test("lo que no se entiende de la sesión se ignora", () => {
    const rara = resultado(HERRAMIENTA_TAREAS, {
        tareas: [null, { titulo: 3, estado: "pending" }, { titulo: "X", estado: "otro" }, { titulo: "B", estado: "pending" }],
    });
    assert.deepEqual(recuperar([rara]), crearTareas(["B"]));
    // De una versión anterior, que no guardaba los pasos.
    assert.deepEqual(recuperar([resultado("present_plan", { aprobado: "auto" })]), []);
});

test("el modelo escribe su lista sin plan y empieza otra con replace", async () => {
    const t = preparar();
    await t.marcar({ add: ["A", "B"] });
    await t.marcar({ add: ["C"] });
    assert.deepEqual(t.lista(), crearTareas(["A", "B", "C"]));
    await t.marcar({ replace: true, add: ["D"], updates: [{ step: 1, status: "in_progress" }] });
    assert.deepEqual(t.lista(), [{ titulo: "D", estado: "in_progress" }]);
    await t.marcar({ replace: true });
    assert.deepEqual(t.lista(), []);
});

test("en el modo plan no tiene la herramienta", () => {
    const t = preparar();
    ponerModo("plan");
    t.cambiarModo();
    assert.deepEqual(t.estado.activas, ["read"]);
    ponerModo("manual");
    t.cambiarModo();
    assert.deepEqual(t.estado.activas, ["read", HERRAMIENTA_TAREAS]);
});
