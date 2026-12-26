import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { Proceso } from "../../src/comun/procesos.ts";
import { terminar } from "../../src/extensiones/procesos/control.ts";
import { REGLA, procesos } from "../../src/extensiones/procesos/index.ts";
import { leerProcesos } from "../../src/extensiones/procesos/lista.ts";
import { entornoDelUsuario, leerMarca, marcar } from "../../src/extensiones/procesos/marca.ts";

const QODE = 100;
const PROYECTO = "/p/web";
const DEL_AGENTE = ["PATH=/bin", `QODE_PROCESO=${QODE}:${PROYECTO}`, "PI_SESSION_ID=a"];

interface Falso {
    padre: number;
    orden?: string[];
    entorno?: string[];
    inicio?: number;
}

// Un /proc con 100 segundos encendido.
async function crearProc(t: TestContext, falsos: Record<number, Falso>) {
    const raiz = await mkdtemp(join(tmpdir(), "qode-proc-"));
    t.after(() => rm(raiz, { recursive: true }));
    await writeFile(join(raiz, "uptime"), "100.00 50.00\n");
    await mkdir(join(raiz, "sys"));
    for (const [pid, { padre, orden = ["x"], entorno = DEL_AGENTE, inicio = 1000 }] of Object.entries(falsos)) {
        const carpeta = join(raiz, pid);
        await mkdir(carpeta);
        await writeFile(join(carpeta, "stat"), `${pid} (un (raro) x) S ${padre} ${"0 ".repeat(17)}${inicio} 0 0\n`);
        await writeFile(join(carpeta, "cmdline"), orden.map((parte) => `${parte}\0`).join(""));
        await writeFile(join(carpeta, "environ"), entorno.map((variable) => `${variable}\0`).join(""));
    }
    return raiz;
}

const comandos = async (raiz: string) => (await leerProcesos(PROYECTO, raiz)).map(({ comando }) => comando);

test("enseña los que se quedaron sin su comando, el más antiguo primero", async (t) => {
    const raiz = await crearProc(t, {
        1: { padre: 0, entorno: [] },
        [QODE]: { padre: 1, entorno: [] },
        // Su comando no ha acabado.
        110: { padre: QODE, orden: ["bash", "-c", "npm test"] },
        111: { padre: 110, orden: ["npm test"] },
        120: { padre: 1, orden: ["npm run dev"], inicio: 5000 },
        121: { padre: 120, orden: ["sh", "-c", "vite"] },
        122: { padre: 121, orden: ["/usr/bin/node", `${PROYECTO}/node_modules/.bin/vite`] },
        130: { padre: 1, orden: ["/usr/bin/node", `${PROYECTO}/api.js`, "--port", "3000"], inicio: 4000 },
    });
    const lista = await leerProcesos(PROYECTO, raiz);
    assert.deepEqual(
        lista.map(({ pid, comando }) => [pid, comando]),
        [[130, "node api.js --port 3000"], [120, "npm run dev"]],
    );
    // Empezó a los 40 s de 100.
    assert.ok(Math.abs(Date.now() - lista[0]!.desde - 60_000) < 2000);
});

test("de un shell enseña lo que espera, o su orden si no es una sola cosa", async (t) => {
    const raiz = await crearProc(t, {
        20: { padre: 1, orden: ["/bin/bash", "-c", "cd web && npm run dev > /tmp/x &"] },
        21: { padre: 20, orden: ["npm run dev"] },
        30: { padre: 1, orden: ["bash", "-c", "while true; do date; sleep 1; done &"], inicio: 2000 },
        40: { padre: 1, orden: ["bash", "servir.sh"], inicio: 3000 },
    });
    assert.deepEqual(await comandos(raiz), [
        "npm run dev",
        "while true; do date; sleep 1; done &",
        "bash servir.sh",
    ]);
});

test("deja fuera los de otro proyecto, los que Pi ejecuta por su cuenta y los que ya acabaron", async (t) => {
    const raiz = await crearProc(t, {
        20: { padre: 1, entorno: ["QODE_PROCESO=100:/p/otro", "PI_SESSION_ID=a"] },
        21: { padre: 1, entorno: [`QODE_PROCESO=100:${PROYECTO}`] },
        22: { padre: 1, entorno: ["PI_SESSION_ID=a"] },
        23: { padre: 1, orden: [] },
    });
    assert.deepEqual(await comandos(raiz), []);
});

test("la marca vuelve igual, aunque la carpeta tenga caracteres raros", () => {
    const entorno: NodeJS.ProcessEnv = {};
    const marca = { qode: 7, proyecto: "/p/a:b=c\nd" };
    marcar(entorno, marca);
    const leer = (otra: string) => leerMarca(`QODE_PROCESO=${entorno["QODE_PROCESO"]}\0${otra}\0`);
    assert.deepEqual(leer("PI_SESSION_ID=x"), marca);
    assert.deepEqual(leer("QODE_COMANDO=1"), marca);
    assert.equal(leer("OTRA=1"), undefined);
});

test("encuentra un proceso de verdad cuando acaba su comando", { skip: process.platform !== "linux" }, async (t) => {
    const proyecto = await mkdtemp(join(tmpdir(), "qode-proyecto-"));
    t.after(() => rm(proyecto, { recursive: true }));
    const env = entornoDelUsuario(process.env, "/programas");
    assert.match(env["PATH"]!, /^\/programas:/);
    delete env["PI_SESSION_ID"];
    marcar(env, { qode: process.pid, proyecto });
    const orden = "(while true; do sleep 47; done) > /dev/null 2>&1 & echo $!; read x";
    let lista: Proceso[] = [];
    const shell = spawn("bash", ["-c", orden], { env, stdio: ["pipe", "pipe", "ignore"] });
    const pid = Number(await new Promise((resolver) => shell.stdout.once("data", resolver)));
    t.after(() => terminar({ pid, inicio: lista[0]!.inicio }));
    await esperar(50);
    assert.deepEqual(await leerProcesos(proyecto), []);
    const fin = new Promise((resolver) => shell.once("exit", resolver));
    shell.stdin.end("\n");
    await fin;
    // El shell que repite, no lo que está repitiendo.
    lista = await leerProcesos(proyecto);
    assert.deepEqual(lista.map((uno) => uno.pid), [pid]);
    assert.ok(Math.abs(Date.now() - lista[0]!.desde) < 5000);
});

test("la regla solo va al prompt si está bash", () => {
    const oyentes = new Map<string, Function>();
    procesos({
        on: (evento: string, funcion: Function) => oyentes.set(evento, funcion),
        events: { on() {} },
        registerCommand() {},
    } as unknown as ExtensionAPI);
    const reglas = (selectedTools: string[]) => {
        const systemPromptOptions = { selectedTools, promptGuidelines: [] as string[] };
        oyentes.get("before_agent_start")!({ systemPromptOptions });
        return systemPromptOptions.promptGuidelines;
    };
    assert.deepEqual(reglas(["read", "bash"]), [REGLA]);
    assert.deepEqual(reglas(["read"]), []);
});
