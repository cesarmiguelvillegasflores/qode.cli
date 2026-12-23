import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_IDIOMA, ponerIdioma } from "../../src/comun/idioma.ts";
import { ayuda } from "../../src/extensiones/ayuda/index.ts";
import type { Charla } from "../../src/extensiones/ayuda/charla.ts";

const CTRL_H = "\x1b[104;5u";
const CTRL_H_REPETIDA = "\x1b[104;5:2u";
const CTRL_H_ANTIGUA = "\x08";

afterEach(() => ponerIdioma("en"));

interface Comando {
    description: string;
    handler: (argumentos: string, ctx: unknown) => Promise<void>;
    getArgumentCompletions: (prefijo: string) => { value: string }[] | null;
}

function preparar({ modelo = "anthropic" as string | undefined, ocupado = false, mode = "tui" } = {}) {
    const eventos = new Map<string, Function>();
    const deQode = new Map<string, Function>();
    const comandos = new Map<string, Comando>();
    const enviados: { mensaje: { content: string; details: unknown }; opciones: unknown }[] = [];
    const avisos: string[] = [];
    let tecla: Function | undefined;
    let charla: Charla | undefined;
    let texto = "";
    const editor = { actionHandlers: new Map(), getText: () => texto, onSubmit() {} };
    const estado = { foco: editor as unknown };
    const theme = { fg: (_c: string, t: string) => t, bg: (_c: string, t: string) => t, bold: (t: string) => t };

    ayuda({
        on: (evento: string, f: Function) => eventos.set(evento, f),
        events: { on: (evento: string, f: Function) => deQode.set(evento, f) },
        registerCommand: (nombre: string, opciones: Comando) => comandos.set(nombre, opciones),
        registerMessageRenderer() {},
        sendMessage: (mensaje: never, opciones: unknown) => void enviados.push({ mensaje, opciones }),
    } as unknown as ExtensionAPI);

    const ctx = {
        mode,
        model: modelo === undefined ? undefined : { provider: modelo },
        isIdle: () => !ocupado,
        ui: {
            notify: (mensaje: string) => void avisos.push(mensaje),
            onTerminalInput: (f: Function) => (tecla = f),
            custom: (crear: Function, opciones?: { overlayOptions?: unknown }) =>
                new Promise((resolver) => {
                    let creado: Charla | undefined;
                    const terminar = (valor: unknown) => {
                        // El overlay de obtenerTui() también termina enseguida.
                        if (creado !== undefined && creado === charla) {
                            charla = undefined;
                        }
                        resolver(valor);
                    };
                    const tui = { terminal: { rows: 40 }, getFocusedComponent: () => estado.foco, requestRender() {} };
                    creado = crear(tui, theme, undefined, terminar);
                    if (opciones?.overlayOptions) {
                        charla = creado;
                    }
                }),
        },
    };
    eventos.get("session_start")?.({}, ctx);

    return {
        ctx,
        estado,
        enviados,
        avisos,
        comandos,
        deQode,
        escribir: (nuevo: string) => void (texto = nuevo),
        charla: () => charla,
        pulsar: async (datos: string) => {
            const resultado = tecla?.(datos);
            await setTimeout(0);
            return resultado;
        },
        enCharla: async (...teclas: string[]) => {
            for (const datos of teclas) {
                charla?.handleInput(datos);
            }
            await setTimeout(0);
        },
    };
}

test("ctrl+h abre la charla y elegir un tema envía la lección", async () => {
    const t = preparar();
    assert.deepEqual(await t.pulsar(CTRL_H), { consume: true });
    assert.ok(t.charla());
    // La repetición no abre otra.
    assert.deepEqual(await t.pulsar(CTRL_H_REPETIDA), { consume: true });
    await t.enCharla(..."mcp", "\r");
    assert.equal(t.charla(), undefined);
    assert.equal(t.enviados.length, 1);
    const [{ mensaje, opciones }] = t.enviados as [(typeof t.enviados)[number]];
    assert.deepEqual(mensaje.details, { tipo: "tema", texto: "What is an MCP server?" });
    assert.match(mensaje.content, /qode mcp add filesystem/);
    assert.deepEqual(opciones, { triggerTurn: true, deliverAs: "steer" });
});

test("con el agente trabajando la lección llega al terminar", async () => {
    const t = preparar({ ocupado: true });
    await t.pulsar(CTRL_H);
    await t.enCharla("\x1b[A", "\r", ..."qué es git", "\r");
    assert.deepEqual(t.enviados[0]?.opciones, { triggerTurn: true, deliverAs: "followUp" });
    assert.deepEqual(t.enviados[0]?.mensaje.details, { tipo: "pregunta", texto: "qué es git" });
});

test("el 0x08 con el editor escrito es retroceso", async () => {
    const t = preparar();
    t.escribir("hola");
    assert.equal(await t.pulsar(CTRL_H_ANTIGUA), undefined);
    assert.equal(t.charla(), undefined);
    t.escribir("");
    assert.deepEqual(await t.pulsar(CTRL_H_ANTIGUA), { consume: true });
    assert.ok(t.charla());
});

test("fuera del editor la tecla sigue su camino", async () => {
    const t = preparar();
    t.estado.foco = {};
    assert.equal(await t.pulsar(CTRL_H), undefined);
    assert.equal(await t.pulsar("\x10"), undefined);
});

test("/help con un tema lo envía, y sin modelo avisa", async () => {
    const t = preparar();
    const help = t.comandos.get("help")!;
    assert.deepEqual(help.getArgumentCompletions("s")?.map(({ value }) => value), ["sesiones", "skills"]);
    assert.equal(help.getArgumentCompletions("skills"), null);
    await help.handler(" Skills ", t.ctx);
    assert.deepEqual(t.enviados[0]?.mensaje.details, { tipo: "tema", texto: "What is a skill?" });
    await help.handler("nada", t.ctx);
    assert.match(t.avisos[0]!, /Unknown topic "nada"/);

    const sin = preparar({ modelo: "unknown" });
    await sin.comandos.get("help")!.handler("mcp", sin.ctx);
    assert.equal(sin.enviados.length, 0);
    assert.match(sin.avisos[0]!, /\/login/);
});

test("/help sin interfaz avisa y el comando cambia de idioma", async () => {
    const t = preparar({ mode: "print" });
    await t.comandos.get("help")!.handler("", t.ctx);
    assert.match(t.avisos[0]!, /interactive mode/);
    ponerIdioma("es");
    t.deQode.get(EVENTO_IDIOMA)!("es");
    assert.match(t.comandos.get("help")!.description, /null/);
    assert.match(t.comandos.get("help")!.description, /^Pedir/);
});
