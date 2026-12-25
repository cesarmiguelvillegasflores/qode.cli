import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { IDIOMAS, ponerIdioma } from "../../src/comun/idioma.ts";
import { dibujarLinea } from "../../src/extensiones/barra/linea.ts";
import { textos as textosBarra } from "../../src/extensiones/barra/textos.ts";
import { dibujarGlobo } from "../../src/comun/null/globo.ts";
import { PASOS } from "../../src/extensiones/bienvenida/pasos.ts";
import { textos as textosBienvenida } from "../../src/extensiones/bienvenida/textos.ts";
import { inicio } from "../../src/extensiones/inicio/index.ts";
import { permisos } from "../../src/extensiones/permisos/index.ts";
import { textos as textosPermisos } from "../../src/extensiones/permisos/textos.ts";

// Lo que podría romperse en las demás extensiones al salir del inglés.
beforeEach(() => ponerIdioma("es"));
afterEach(() => ponerIdioma("en"));

const plano = (_color: unknown, texto: string) => texto;

test("los permisos en español: una vez, sesión, bloquear y Esc", async () => {
    const { unaVez, sesion, bloquear, siempreAqui } = textosPermisos();
    let manejador: Function = () => {};
    let respuesta: string | undefined;
    let preguntas = 0;
    // Que no lea los permisos de quien ejecuta las pruebas.
    process.env["PI_CODING_AGENT_DIR"] = join(tmpdir(), "qode-sin-permisos");
    permisos({
        on: (e: string, f: Function) => e === "tool_call" && (manejador = f),
        registerFlag() {},
        registerCommand() {},
        events: { emit() {}, on() {} },
    } as unknown as ExtensionAPI);
    const llamar = async (dada: string | undefined) => {
        respuesta = dada;
        const r = await manejador({ toolName: "bash", input: { command: "npm test > x" } }, {
            cwd: process.cwd(),
            hasUI: true,
            ui: {
                select: async (_titulo: string, opciones: string[]) => {
                    preguntas++;
                    assert.deepEqual(opciones, [unaVez, sesion, siempreAqui("npm test > x"), bloquear]);
                    return respuesta;
                },
            },
        });
        return r?.block !== true;
    };
    assert.equal(await llamar(undefined), false);
    assert.equal(await llamar(bloquear), false);
    assert.equal(await llamar(unaVez), true);
    assert.equal(await llamar(undefined), false);
    assert.equal(await llamar(sesion), true);
    // Con permiso de sesión ya no pregunta.
    assert.equal(await llamar(undefined), true);
    assert.equal(preguntas, 5);
});

test("las opciones de un permiso son distintas entre sí en cada idioma", () => {
    for (const idioma of IDIOMAS) {
        ponerIdioma(idioma);
        const { unaVez, sesion, bloquear } = textosPermisos();
        assert.equal(new Set([unaVez, sesion, bloquear]).size, 3, idioma);
    }
});

test("la bienvenida encuentra los atajos del inicio aunque cambie su texto", () => {
    const avisos: any[] = [];
    let cabecera: any;
    inicio("1.0.0")({
        on: (_e: string, f: Function) =>
            f({}, {
                mode: "tui",
                cwd: "/proyecto",
                ui: {
                    setHeader: (crear: Function) =>
                        (cabecera = crear({ terminal: { rows: 50 }, children: [], requestRender() {} }, { fg: plano })),
                },
            }),
        exec: async () => ({ code: 1, stdout: "" }),
        getActiveTools: () => [],
        events: { on() {}, emit: (_e: string, datos: unknown) => avisos.push(datos) },
    } as unknown as ExtensionAPI);
    cabecera.render(120);
    const zonas = new Set(PASOS.map(({ zona }) => zona));
    const atajos = avisos[0].zonas.filter((z: any) => z.id.startsWith("atajo:"));
    assert.ok(atajos.length > 0);
    for (const { id } of atajos) {
        assert.ok(zonas.has(id), id);
    }
});

test("el globo muestra las teclas en cada idioma y nunca se sale", () => {
    for (const idioma of IDIOMAS) {
        ponerIdioma(idioma);
        const { pasos, ayuda, ayudaFinal } = textosBienvenida();
        PASOS.forEach(({ texto }, i) => {
            const pie = { ayuda: i + 1 === PASOS.length ? ayudaFinal : ayuda, cuenta: `${i + 1}/${PASOS.length}` };
            const globo = dibujarGlobo(pasos[texto], pie, 90, plano).join("\n");
            assert.ok(globo.includes(i + 1 === PASOS.length ? ayudaFinal : ayuda), idioma);
            for (let columnas = 1; columnas <= 90; columnas++) {
                for (const linea of dibujarGlobo(pasos[texto], pie, columnas, plano)) {
                    assert.ok(visibleWidth(linea) <= columnas, `${idioma} ${columnas}`);
                }
            }
        });
    }
});

test("la barra dice en español que no hay modelo", () => {
    assert.ok(dibujarLinea({ carpeta: "~" }, 80, plano).includes(textosBarra().sinModelo));
});
