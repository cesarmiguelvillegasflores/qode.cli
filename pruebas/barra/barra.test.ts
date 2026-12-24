import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { rgbColor } from "@earendil-works/pi-tui";
import { barra } from "../../src/extensiones/barra/index.ts";
import { crearMemoria } from "../../src/extensiones/barra/memoria.ts";
import type { MemoriaDeUso } from "../../src/extensiones/barra/memoria.ts";

type Git = (args: string[]) => Promise<{ code: number; stdout: string }>;

function abrir(mode: string, git: Git, memoria: MemoriaDeUso = crearMemoria()) {
    const manejadores = new Map<string, Function>();
    let overlay: { render(ancho: number): string[] } | undefined;
    let opciones: any;
    let redibujados = 0;
    let nivel = "medium";
    const avisos: unknown[] = [];
    let avisarLateral = (_aviso: { visible: boolean }) => {};

    barra({
        on: (evento: string, funcion: Function) => manejadores.set(evento, funcion),
        exec: (_comando: string, args: string[]) => git(args),
        getThinkingLevel: () => nivel,
        events: {
            emit: (_evento: string, datos: unknown) => avisos.push(datos),
            on: (_evento: string, funcion: typeof avisarLateral) => (avisarLateral = funcion),
        },
    } as unknown as ExtensionAPI, memoria);

    const ctx = {
        mode,
        cwd: join(homedir(), "proyecto"),
        model: { id: "modelo-a", provider: "a", api: "a", reasoning: true },
        getContextUsage: () => ({ tokens: 12_000, contextWindow: 200_000, percent: 6 }),
        sessionManager: { getEntries: () => [] },
        ui: {
            custom: (crear: Function, dadas: unknown) => {
                opciones = dadas;
                overlay = crear(
                    { requestRender: () => redibujados++ },
                    {
                        fg: (_color: string, texto: string) => texto,
                        style: (texto: string) => texto,
                        colors: { mdLink: rgbColor(0, 0, 255), warning: rgbColor(255, 255, 0), error: rgbColor(255, 0, 0) },
                    },
                );
                return new Promise(() => {});
            },
        },
    };

    return {
        ctx,
        emitir: (evento: string, datos: object = {}) => manejadores.get(evento)?.(datos, ctx),
        cambiarNivel: (nuevo: string) => (nivel = nuevo),
        texto: () => overlay?.render(100).join("\n"),
        opciones: () => opciones,
        redibujados: () => redibujados,
        avisos,
        avisarLateral: (visible: boolean) => avisarLateral({ visible }),
    };
}

// El consumo que sale a la derecha con el contexto simulado.
const CONSUMO = String.raw` +ctx ■■■■■■■■ 6% ◇ \$0\.000 ◇ – tok/s $`;

// Un repositorio en la rama main sin cambios.
const enMain: Git = async (args) =>
    args[0] === "branch" ? { code: 0, stdout: "main\n" } : { code: 128, stdout: "" };

test("se ancla arriba a la izquierda sin quitar el foco", () => {
    const { emitir, opciones } = abrir("tui", enMain);
    emitir("session_start");
    assert.deepEqual(opciones(), {
        overlay: true,
        overlayOptions: { anchor: "top-left", width: "100%", nonCapturing: true },
    });
});

test("muestra la carpeta, el modelo y, cuando git responde, la rama", async () => {
    const { emitir, texto, redibujados } = abrir("tui", enMain);
    emitir("session_start");
    assert.match(texto() ?? "", new RegExp(String.raw`^ qode\.cli · ~[\\/]proyecto · modelo-a · medium` + CONSUMO));

    await setTimeout(0);
    assert.match(texto() ?? "", new RegExp(String.raw`^ qode\.cli · ~[\\/]proyecto · main · modelo-a · medium` + CONSUMO));
    assert.ok(redibujados() > 0);
});

test("avisa a la bienvenida dónde queda cada segmento, solo cuando cambia", () => {
    const { emitir, texto, avisos } = abrir("tui", enMain);
    emitir("session_start");
    texto();
    texto();
    assert.equal(avisos.length, 1);
    assert.deepEqual(avisos[0], {
        origen: "barra",
        zonas: [
            { id: "qode", fila: 0, col: 1, ancho: 8, alto: 1 },
            { id: "carpeta", fila: 0, col: 12, ancho: 10, alto: 1 },
            { id: "modelo", fila: 0, col: 25, ancho: 8, alto: 1 },
            { id: "razonamiento", fila: 0, col: 36, ancho: 6, alto: 1 },
            { id: "contexto", fila: 0, col: 65, ancho: 15, alto: 1 },
            { id: "costo", fila: 0, col: 83, ancho: 6, alto: 1 },
            { id: "velocidad", fila: 0, col: 92, ancho: 7, alto: 1 },
        ],
    });
});

test("con el panel de estado a la vista solo deja el nombre y lo consumido", () => {
    const { emitir, texto, avisarLateral } = abrir("tui", enMain);
    emitir("session_start");
    avisarLateral(true);
    assert.match(texto() ?? "", new RegExp(String.raw`^ qode\.cli` + CONSUMO));
    // Al empezar otra sesión el panel sigue ahí.
    emitir("session_start");
    assert.match(texto() ?? "", new RegExp(String.raw`^ qode\.cli` + CONSUMO));
    avisarLateral(false);
    assert.match(texto() ?? "", /proyecto · modelo-a · medium/);
});

test("refleja el cambio de modelo y nivel", () => {
    const { ctx, emitir, cambiarNivel, texto } = abrir("tui", enMain);
    emitir("session_start");

    cambiarNivel("high");
    emitir("thinking_level_select");
    assert.match(texto() ?? "", new RegExp(String.raw`modelo-a · high` + CONSUMO));

    ctx.model = { id: "modelo-b", provider: "b", api: "b", reasoning: false };
    emitir("model_select");
    assert.match(texto() ?? "", new RegExp(String.raw`modelo-b` + CONSUMO));

    // El modelo de relleno de Pi sin sesión iniciada.
    ctx.model = { id: "unknown", provider: "unknown", api: "unknown", reasoning: false };
    emitir("model_select");
    assert.match(texto() ?? "", /no model$/);
});

test("vuelve a leer git tras usar herramientas, sin lecturas simultáneas", async () => {
    let rama = "main";
    let enCurso = 0;
    let maximo = 0;
    let lecturas = 0;
    const git: Git = async (args) => {
        if (args[0] !== "branch") {
            return { code: 128, stdout: "" };
        }
        lecturas++;
        enCurso++;
        maximo = Math.max(maximo, enCurso);
        await setTimeout(5);
        enCurso--;
        return { code: 0, stdout: `${rama}\n` };
    };
    const { emitir, texto } = abrir("tui", git);
    emitir("session_start");
    rama = "otra";
    emitir("tool_result");
    emitir("agent_end");
    emitir("input");

    await setTimeout(50);
    assert.match(texto() ?? "", / otra · /);
    assert.equal(maximo, 1);
    // La lectura inicial y una sola repetición por los tres avisos.
    assert.equal(lecturas, 2);
});

test("deja de leer git al cerrar la sesión", async () => {
    let lecturas = 0;
    const { emitir } = abrir("tui", async () => {
        lecturas++;
        return { code: 128, stdout: "" };
    });
    emitir("session_start");
    await setTimeout(0);
    const antes = lecturas;
    emitir("session_shutdown");
    emitir("tool_result");
    await setTimeout(0);
    assert.equal(lecturas, antes);
});

test("sin git solo falta la rama", async () => {
    const { emitir, texto } = abrir("tui", async () => {
        throw new Error("git no existe");
    });
    emitir("session_start");
    await setTimeout(0);
    assert.match(texto() ?? "", new RegExp(String.raw`^ qode\.cli · ~[\\/]proyecto · modelo-a · medium` + CONSUMO));
});

test("no hace nada fuera de la interfaz", () => {
    for (const modo of ["rpc", "json", "print"]) {
        const { emitir, texto } = abrir(modo, enMain);
        emitir("session_start");
        emitir("tool_result");
        assert.equal(texto(), undefined);
    }
});

test("muestra el uso de la suscripción que llega en las cabeceras", () => {
    const { ctx, emitir, texto } = abrir("tui", enMain);
    emitir("session_start");
    emitir("after_provider_response", {
        status: 200,
        headers: {
            "anthropic-ratelimit-unified-5h-utilization": "0.1",
            "anthropic-ratelimit-unified-7d-utilization": "0.4",
        },
    });
    assert.match(texto() ?? "", /ctx 6% ◇ \$0\.000 ◇ – tok\/s ◇ 5h 10% ◇ 7d 40% $/);

    // Al cambiar de proveedor, el uso del anterior ya no vale…
    ctx.model = { id: "modelo-b", provider: "b", api: "b", reasoning: false };
    emitir("model_select");
    assert.match(texto() ?? "", /◇ \$0\.000 ◇ – tok\/s $/);

    // …pero al volver a él se muestra lo último que se supo.
    ctx.model = { id: "modelo-a2", provider: "a", api: "a", reasoning: false };
    emitir("model_select");
    assert.match(texto() ?? "", /◇ 5h ■* ?10% ◇ 7d ■* ?40% $/);
});

test("al cambiar de sesión muestra el uso ya conocido sin esperar un mensaje", () => {
    const memoria = crearMemoria();
    const anterior = abrir("tui", enMain, memoria);
    anterior.emitir("session_start");
    anterior.emitir("after_provider_response", {
        status: 200,
        headers: { "anthropic-ratelimit-unified-5h-utilization": "0.25" },
    });
    anterior.emitir("session_shutdown");

    // Pi vuelve a ejecutar la extensión con /resume, /new, /fork y /reload.
    const nueva = abrir("tui", enMain, memoria);
    nueva.emitir("session_start");
    assert.match(nueva.texto() ?? "", /ctx ■+ 6% ◇ \$0\.000 ◇ – tok\/s ◇ 5h ■+ 25% $/);
});

test("al abrir muestra el uso que guardó otra ventana de qode", async () => {
    const carpeta = await mkdtemp(join(tmpdir(), "qode-barra-"));
    try {
        const archivo = join(carpeta, "qode-uso.json");
        await crearMemoria(() => archivo).guardar("a", { ventanas: [{ nombre: "5h", porcentaje: 60 }] });

        const { emitir, texto } = abrir("tui", enMain, crearMemoria(() => archivo));
        emitir("session_start");
        for (let i = 0; i < 50 && !/60%/.test(texto() ?? ""); i++) {
            await setTimeout(5);
        }
        assert.match(texto() ?? "", /◇ 5h ■* ?60% $/);
    } finally {
        await rm(carpeta, { recursive: true, force: true });
    }
});

test("muestra la velocidad de la última respuesta hasta que cambia el modelo", async () => {
    const { emitir, texto } = abrir("tui", enMain);
    emitir("session_start");
    const message = { role: "assistant", stopReason: "stop", usage: { output: 30, cost: { total: 0 } } };
    emitir("message_start", { message });
    emitir("message_update", { message });
    await setTimeout(300);
    emitir("message_end", { message });
    assert.match(texto() ?? "", /◇ \d+ tok\/s/);
    emitir("model_select");
    assert.match(texto() ?? "", /– tok\/s/);
    emitir("session_shutdown");
});
