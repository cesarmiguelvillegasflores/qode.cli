import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_IDIOMA, IDIOMAS, ponerIdioma } from "../../src/shared/language.ts";
import { ESTADO_MODO, HERRAMIENTA_PLAN, modoActual, ponerModo } from "../../src/shared/mode.ts";
import { EVENTO_PLAN } from "../../src/shared/tasks.ts";
import { modos } from "../../src/extensions/modes/index.ts";
import { textos } from "../../src/extensions/modes/texts.ts";

afterEach(() => {
    ponerModo("manual");
    ponerIdioma("en");
});

const SHIFT_TAB = "\x1b[Z";
const PASOS = ["Leer", "Cambiar"];

function preparar({ mode = "tui", activas = ["read", "edit"] } = {}) {
    const manejadores = new Map<string, Function>();
    const comandos = new Map<string, any>();
    const oyentes = new Map<string, Function>();
    let herramienta: any;
    let tecla: Function | undefined;
    const editor = { actionHandlers: new Map(), onSubmit() {} };
    const estado = { foco: editor as unknown, activas, respuesta: undefined as string | undefined };
    const estados = new Map<string, string>();
    const avisos: string[] = [];
    const emitidos: [string, unknown][] = [];
    const preguntas: string[][] = [];
    modos({
        on: (evento: string, f: Function) => manejadores.set(evento, f),
        registerTool: (definicion: unknown) => (herramienta = definicion),
        registerCommand: (nombre: string, opciones: unknown) => comandos.set(nombre, opciones),
        getActiveTools: () => estado.activas,
        setActiveTools: (nombres: string[]) => (estado.activas = nombres),
        events: {
            on: (evento: string, f: Function) => oyentes.set(evento, f),
            emit: (evento: string, datos: unknown) => evento === EVENTO_PLAN && emitidos.push([evento, datos]),
        },
    } as unknown as ExtensionAPI);
    const ctx = {
        mode,
        ui: {
            theme: { fg: (color: string, texto: string) => `<${color}>${texto}` },
            setStatus: (clave: string, texto: string) => estados.set(clave, texto),
            notify: (texto: string) => avisos.push(texto),
            onTerminalInput: (f: Function) => (tecla = f),
            custom: (crear: Function) =>
                void crear({ getFocusedComponent: () => estado.foco }, {}, undefined, () => {}),
            select: async (_titulo: string, opciones: string[]) => {
                preguntas.push(opciones);
                return estado.respuesta;
            },
        },
    };
    const empezar = () => manejadores.get("session_start")!({ reason: "startup" }, ctx);
    empezar();
    return {
        estado,
        avisos,
        emitidos,
        preguntas,
        comandos,
        empezar,
        cambiarIdioma: () => oyentes.get(EVENTO_IDIOMA)!(),
        indicador: () => estados.get(ESTADO_MODO),
        pulsar: (datos: string) => tecla?.(datos),
        escucha: () => tecla !== undefined,
        mode: (argumentos: string) => comandos.get("mode").handler(argumentos, ctx),
        presentar: () => herramienta.execute("1", { plan: "x", steps: PASOS }, undefined, undefined, ctx),
        herramienta: () => herramienta,
    };
}

test("shift+tab pasa por los tres modos y lo muestra debajo del chat", () => {
    const m = preparar();
    assert.match(m.indicador()!, /manual.* · shift\+tab/);
    const vistos = [1, 2, 3].map(() => {
        assert.deepEqual(m.pulsar(SHIFT_TAB), { consume: true });
        assert.ok(m.indicador()!.includes(modoActual()));
        return modoActual();
    });
    assert.deepEqual(vistos, ["auto", "plan", "manual"]);
    // Tab, shift+↑ y shift+tab al soltarla.
    for (const otra of ["\t", "\x1b[1;2A", "\x1b[9;2:3u"]) {
        assert.equal(m.pulsar(otra), undefined);
    }
    assert.equal(modoActual(), "manual");
});

test("con un menú delante la tecla es suya, y fuera de la interfaz no la lee", () => {
    const m = preparar();
    m.estado.foco = { render: () => [] };
    assert.equal(m.pulsar(SHIFT_TAB), undefined);
    assert.equal(modoActual(), "manual");
    const sin = preparar({ mode: "print" });
    assert.equal(sin.escucha(), false);
    assert.equal(sin.indicador(), undefined);
});

test("cada sesión empieza en manual y sin la herramienta del plan", () => {
    const m = preparar({ activas: ["read", HERRAMIENTA_PLAN] });
    assert.deepEqual(m.estado.activas, ["read"]);
    ponerModo("auto");
    m.empezar();
    assert.equal(modoActual(), "manual");
});

test("la herramienta del plan solo está activa en plan", async () => {
    const m = preparar();
    await m.mode("plan");
    assert.deepEqual(m.estado.activas, ["read", "edit", HERRAMIENTA_PLAN]);
    await m.mode("plan");
    assert.deepEqual(m.estado.activas, ["read", "edit", HERRAMIENTA_PLAN]);
    await m.mode("AUTO ");
    assert.deepEqual(m.estado.activas, ["read", "edit"]);
    assert.equal(modoActual(), "auto");
    assert.equal(m.herramienta().defaultActive, false);
});

test("/mode sin nombre pregunta, y con uno desconocido avisa", async () => {
    const m = preparar();
    await m.mode("");
    assert.equal(modoActual(), "manual");
    m.estado.respuesta = textos().modos.plan;
    await m.mode("");
    assert.equal(modoActual(), "plan");
    assert.equal(m.preguntas[0]!.length, 3);
    await m.mode("otro");
    assert.equal(modoActual(), "plan");
    assert.match(m.avisos[0]!, /otro/);
    const completar = m.comandos.get("mode").getArgumentCompletions;
    assert.deepEqual(completar("a").map((o: any) => o.value), ["auto"]);
    assert.equal(completar("auto"), null);
});

test("al aprobar un plan cambia de modo y el agente sigue", async () => {
    for (const modo of ["manual", "auto"] as const) {
        const m = preparar();
        await m.mode("plan");
        m.estado.respuesta = textos().plan[modo];
        const { content, details, terminate } = await m.presentar();
        assert.equal(modoActual(), modo);
        assert.deepEqual(m.estado.activas, ["read", "edit"]);
        assert.deepEqual(details, { aprobado: modo, pasos: PASOS });
        assert.deepEqual(m.emitidos, [[EVENTO_PLAN, { pasos: PASOS }]]);
        assert.equal(terminate, undefined);
        assert.match(content[0].text, new RegExp(`approved.*${modo} mode is on`));
    }
});

test("sin aprobarlo sigue en plan y el agente se detiene", async () => {
    for (const respuesta of [undefined, textos().plan.seguir]) {
        const m = preparar();
        await m.mode("plan");
        m.estado.respuesta = respuesta;
        const { terminate, content } = await m.presentar();
        assert.equal(terminate, true);
        assert.match(content[0].text, /did not approve/);
        assert.deepEqual(m.emitidos, []);
        assert.equal(modoActual(), "plan");
    }
});

test("fuera del modo plan no pregunta por el plan", async () => {
    const m = preparar();
    const { terminate } = await m.presentar();
    assert.equal(terminate, undefined);
    assert.equal(m.preguntas.length, 0);
});

test("las opciones se distinguen en cada idioma y el comando se traduce", () => {
    const m = preparar();
    const descripciones = IDIOMAS.map((idioma) => {
        ponerIdioma(idioma);
        const { modos: nombres, plan } = textos();
        assert.equal(new Set(Object.values(nombres)).size, 3);
        assert.equal(new Set([plan.manual, plan.auto, plan.seguir]).size, 3);
        m.cambiarIdioma();
        return m.comandos.get("mode").description;
    });
    assert.equal(new Set(descripciones).size, IDIOMAS.length);
});
