import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import type { Archivo } from "../../src/comun/cambios.ts";
import { ponerIdioma } from "../../src/comun/idioma.ts";
import { DURACION_APARICION } from "../../src/comun/null/aparicion.ts";
import type { Pedido } from "../../src/extensiones/cambios/consulta.ts";
import { Guia } from "../../src/extensiones/cambios/guia.ts";
import { Recuerdo } from "../../src/extensiones/cambios/recuerdo.ts";
import { Vista } from "../../src/extensiones/cambios/vista.ts";

afterEach(() => ponerIdioma("en"));

const ENTER = "\r";
const ESC = "\x1b";
const CTRL_N = "\x0e";
const IZQUIERDA = "\x1b[D";
const theme = {
    fg: (_c: string, texto: string) => texto,
    bg: (_c: string, texto: string) => texto,
    bold: (texto: string) => texto,
} as unknown as Theme;
const A: Archivo = { ruta: "a.ts", tipo: "modificado", mas: 1, menos: 1 };
const DIFF = ["@@ -1,3 +1,3 @@", " uno", "-dos", "+DOS", " tres"];

const tictac = () => new Promise((seguir) => setImmediate(seguir));

// Un modelo que responde lo que se le va dando.
function modelo() {
    const pedidos: (Pedido & { signal: AbortSignal })[] = [];
    let cola: (string | Error | undefined)[] = [];
    let avisar = () => {};
    return {
        pedidos,
        decir: async (...trozos: (string | Error | undefined)[]) => {
            cola.push(...trozos);
            avisar();
            await tictac();
            await tictac();
        },
        consultar(pedido: Pedido, signal: AbortSignal) {
            pedidos.push({ ...pedido, signal });
            cola = [];
            return (async function* () {
                for (;;) {
                    while (cola.length === 0) {
                        await new Promise<void>((seguir) => (avisar = seguir));
                    }
                    const trozo = cola.shift();
                    if (trozo === undefined) return;
                    if (trozo instanceof Error) throw trozo;
                    yield trozo;
                }
            })();
        },
    };
}

async function preparar({ saludar = false, sinModelo = false, filas = 30, columnas = 100, archivo = A, diff = DIFF, recuerdo = new Recuerdo() } = {}) {
    const overlays: any[] = [];
    const tui = {
        terminal: { rows: filas, columns: columnas },
        children: [],
        requestRender() {},
        showOverlay(componente: any, opciones: any) {
            const overlay = { componente, opciones, abierto: true, oculto: false };
            overlays.push(overlay);
            return { hide: () => (overlay.abierto = false), setHidden: (v: boolean) => (overlay.oculto = v) };
        },
    } as unknown as TUI;
    const ia = modelo();
    const estado = { saludos: 0, cerrada: false };
    let guia!: Guia;
    const vista = new Vista({
        arboles: [{ nombre: "r", rama: "main", cambios: { raiz: "/r", base: "x", archivos: [archivo] } }],
        abrirEditor: async () => "no",
        releer: async () => undefined,
        leerDiff: async () => (archivo.opaco ? undefined : diff),
        colorear: () => [],
        copiar: () => {},
        crearGuia: (anfitrion) =>
            (guia = new Guia(
                {
                    tui,
                    tema: () => theme,
                    saludar,
                    alSaludar: () => void estado.saludos++,
                    consultar: (pedido, signal) => (sinModelo ? undefined : ia.consultar(pedido, signal)),
                    peticionesDe: () => [],
                    recuerdo,
                },
                anfitrion,
            )),
        theme,
        filasTerminal: () => filas,
        borde: (texto) => texto,
        redibujar: () => {},
        abrirLazygit: () => {},
        abrirEnElSuyo: () => {},
        siempreEnElSuyo: () => false,
        cerrar: () => (estado.cerrada = true),
    });
    const ver = () => vista.render(columnas).map(stripTerminalSequences).join("\n");
    ver();
    guia.aparecer();
    // El reloj de la escena, sin esperar de verdad.
    let ahora = Date.now();
    const pasar = async (ms: number) => {
        ahora += ms;
        (guia as any).escena?.actualizar(ahora);
        await tictac();
        (guia as any).escena?.actualizar(ahora);
    };
    await pasar(0);
    const abiertos = () => overlays.filter((o) => o.abierto);
    const globo = async () => {
        ver();
        await pasar(3000);
        await pasar(3000);
        return abiertos()
            .filter((o) => !o.oculto)
            .flatMap((o) => o.componente.render(o.opciones.width) as string[])
            .map(stripTerminalSequences)
            .join("\n");
    };
    return {
        ...ia, vista, guia: () => guia, estado, ver, pasar, abiertos, globo,
        pulsar: async (...teclas: string[]) => {
            for (const tecla of teclas) {
                vista.handleInput(tecla);
                await tictac();
            }
        },
        cerrar: () => vista.dispose(),
    };
}

test("aparece en espiral, saluda una vez y vuelve a su sitio con cualquier tecla, que también vale", async () => {
    const v = await preparar({ saludar: true });
    assert.equal((v.guia() as any).escena.apareciendo, true);
    assert.equal(v.estado.saludos, 0);
    await v.pasar(DURACION_APARICION + 100);
    assert.match(await v.globo(), /Boo!/);
    (v.guia() as any).estado.desde -= 5000;
    await v.pulsar(ENTER);
    assert.equal(v.estado.saludos, 1);
    // Enter ya pasó al archivo.
    assert.match(v.ver(), /e edit/);
    await v.pasar(5000);
    await v.pasar(5000);
    assert.equal(v.abiertos().length, 0);
    assert.match(v.ver(), /Ask null[^]*ctrl\+n/);
    v.cerrar();
});

test("explica en nubes que van llegando, resalta sus filas y avanza a tu ritmo", async () => {
    const v = await preparar();
    await v.pulsar(CTRL_N);
    assert.match(await v.globo(), /Let me take a look/);
    assert.match(v.pedidos[0]!.mensaje, /2 - dos\n3 \+ DOS/);
    await v.decir("[-] Resumen.\n");
    assert.match(await v.globo(), /Resumen\.[^]*thinking[^]*1\/…/);
    // Aún no hay más.
    await v.pulsar(ENTER);
    await v.decir("[2-3] Pasa a mayúsculas.", undefined);
    assert.match(await v.globo(), /Resumen\.[^]*enter next[^]*1\/2/);
    await v.pulsar(ENTER);
    assert.match(await v.globo(), /Pasa a mayúsculas\.[^]*p ask me[^]*2\/2/);
    assert.match(v.ver(), /2▌- dos[^]*2▌\+ DOS/);
    assert.doesNotMatch(v.ver(), /▌ {2}uno/);
    await v.pulsar(IZQUIERDA);
    assert.match(await v.globo(), /Resumen/);
    await v.pulsar(ESC);
    assert.doesNotMatch(v.ver(), /2▌/);
    assert.equal(v.estado.cerrada, false);
    // Otra vez, sin volver a pedirlo.
    await v.pulsar(CTRL_N);
    assert.match(await v.globo(), /Resumen/);
    assert.equal(v.pedidos.length, 1);
    v.cerrar();
    assert.equal(v.abiertos().length, 0);
});

test("explica lo señalado", async () => {
    const v = await preparar();
    await v.pulsar(ENTER, "\x1b[1;2B");
    assert.match(v.ver(), /ctrl\+n explain selection/);
    await v.pulsar(CTRL_N);
    assert.match(v.pedidos[0]!.mensaje, /rows 2-2\./);
    v.cerrar();
});

test("al final se le pregunta, y la respuesta llega igual", async () => {
    const v = await preparar();
    await v.pulsar(CTRL_N);
    await v.decir("[2] Cambia.", undefined);
    await v.pulsar("p");
    const globo = v.abiertos().at(-1)!;
    for (const tecla of ["w", "h", "y", ENTER]) {
        globo.componente.handleInput(tecla);
    }
    await tictac();
    assert.equal(globo.abierto, false);
    assert.match(v.pedidos[1]!.mensaje, /Cambia\.[^]*question about it: why$/);
    await v.decir("[-] Porque sí.", undefined);
    assert.match(await v.globo(), /Porque sí\./);
    v.cerrar();
});

test("Esc cancela lo que estaba pidiendo, y cerrar la vista también", async () => {
    const v = await preparar();
    await v.pulsar(CTRL_N, ESC);
    assert.equal(v.pedidos[0]!.signal.aborted, true);
    await v.decir("[-] Tarde.", undefined);
    assert.equal(v.guia().hablando, false);
    await v.pulsar(CTRL_N);
    v.cerrar();
    assert.equal(v.pedidos[1]!.signal.aborted, true);
    assert.equal(v.abiertos().length, 0);
});

test("si falla lo dice y se reintenta; sin modelo dice cómo ponerlo", async () => {
    const v = await preparar();
    await v.pulsar(CTRL_N);
    await v.decir(new Error("sin red"));
    assert.match(await v.globo(), /sin red/);
    await v.pulsar(ENTER);
    assert.equal(v.pedidos.length, 2);
    await v.decir(undefined);
    assert.match(await v.globo(), /the model didn't/);
    v.cerrar();
    const sin = await preparar({ sinModelo: true });
    await sin.pulsar(CTRL_N);
    assert.match(await sin.globo(), /\/login/);
    await sin.pulsar(ENTER);
    assert.equal(sin.guia().hablando, false);
    sin.cerrar();
});

test("un clic en la vista termina la explicación, y lo que no se ve no se explica", async () => {
    const v = await preparar();
    await v.pulsar(CTRL_N);
    v.vista.handleMouse({ type: "press", button: "left", x: 60, y: 4, height: 30 } as TuiMouseEvent);
    assert.equal(v.guia().hablando, false);
    v.cerrar();
    const opaco = await preparar({ archivo: { ...A, opaco: true } });
    await opaco.pulsar(CTRL_N);
    assert.match(opaco.ver(), /null can't explain this file/);
    opaco.cerrar();
});

test("en terminales pequeñas nada se sale, y sin sitio propio se deshace al terminar", async () => {
    for (const idioma of ["en", "es"] as const) {
        ponerIdioma(idioma);
        for (const [columnas, filas] of [[200, 50], [81, 18], [60, 16], [30, 10]] as const) {
            const v = await preparar({ columnas, filas, saludar: true });
            await v.pasar(5000);
            await v.pulsar(CTRL_N);
            await v.decir(`[2-3] ${"larga ".repeat(30)}\n`, undefined);
            await v.globo();
            for (const linea of v.vista.render(columnas)) {
                assert.equal(visibleWidth(linea), columnas);
            }
            await v.pulsar(ESC);
            for (let i = 0; i < 4; i++) {
                await v.pasar(2000);
            }
            assert.equal(v.abiertos().length, 0, `${columnas}x${filas}`);
            v.cerrar();
        }
    }
});

test("después de la primera vez ya está en su sitio, sin espiral", async () => {
    const v = await preparar();
    assert.equal(v.abiertos().length, 0);
    assert.match(v.ver(), /Ask null/);
    v.cerrar();
    // Donde no tiene sitio, viene y se va sin ella.
    const estrecha = await preparar({ columnas: 60, filas: 16 });
    await estrecha.pulsar(CTRL_N);
    assert.equal((estrecha.guia() as any).escena.apareciendo, false);
    await estrecha.pulsar(ESC);
    assert.equal(estrecha.abiertos().length, 0);
    estrecha.cerrar();
});

test("lo señalado sin contenido no se explica, y la letra n ya no hace nada", async () => {
    const v = await preparar({ diff: ["@@ -1 +1,4 @@", "+", "+   ", "+algo", " tres"] });
    await v.pulsar(ENTER, "n");
    assert.equal(v.pedidos.length, 0);
    assert.match(v.ver(), /ctrl\+n explain file/);
    await v.pulsar("\x1b[1;2B", "\x1b[1;2B");
    assert.doesNotMatch(v.ver(), /ctrl\+n explain/);
    await v.pulsar(CTRL_N);
    assert.match(v.ver(), /no code in the selection/);
    assert.equal(v.pedidos.length, 0);
    // Con una línea más ya hay algo que explicar.
    await v.pulsar("\x1b[1;2B", CTRL_N);
    assert.match(v.pedidos[0]!.mensaje, /rows 1-3\./);
    v.cerrar();
});

test("al volver a abrir los cambios repite lo ya explicado sin gastar, salvo que cambiara", async () => {
    const recuerdo = new Recuerdo();
    const primera = await preparar({ recuerdo });
    await primera.pulsar(CTRL_N);
    await primera.decir("[-] Lo de siempre.\n", undefined);
    await primera.pulsar(ESC);
    primera.cerrar();

    const segunda = await preparar({ recuerdo, archivo: { ...A } });
    await segunda.pulsar(CTRL_N);
    assert.match(await segunda.globo(), /Lo de siempre/);
    assert.equal(segunda.pedidos.length, 0);
    segunda.cerrar();

    const cambiada = await preparar({ recuerdo, diff: ["@@ -1,3 +1,3 @@", " uno", "-dos", "+OTRO", " tres"] });
    await cambiada.pulsar(CTRL_N);
    assert.equal(cambiada.pedidos.length, 1);
    // A medias no se recuerda.
    await cambiada.decir("[-] Empieza.\n");
    await cambiada.pulsar(ESC, CTRL_N);
    assert.equal(cambiada.pedidos.length, 2);
    cambiada.cerrar();

    ponerIdioma("es");
    const traducida = await preparar({ recuerdo });
    await traducida.pulsar(CTRL_N);
    assert.equal(traducida.pedidos.length, 1);
    traducida.cerrar();
});
