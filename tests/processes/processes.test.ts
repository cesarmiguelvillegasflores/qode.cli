import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { REGLA, REGLA_TRABAJOS, procesos } from "../../src/extensions/processes/index.ts";
import { leerProcesos } from "../../src/extensions/processes/list.ts";
import { entornoDeTrabajo, entornoDelUsuario, leerMarca, marcar } from "../../src/extensions/processes/marker.ts";
import { crearLinux } from "../../src/extensions/processes/platforms/linux.ts";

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

const comandos = async (raiz: string) => (await leerProcesos(PROYECTO, crearLinux(raiz))).map(({ comando }) => comando);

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
    const lista = await leerProcesos(PROYECTO, crearLinux(raiz));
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

test("un comando de «!» encuentra los programas de Pi, se llame como se llame PATH", () => {
    const de = (entorno: NodeJS.ProcessEnv) => entornoDelUsuario(entorno, "/pi/bin");
    assert.deepEqual(de({ PATH: "/bin" }), { PATH: `/pi/bin${delimiter}/bin`, QODE_COMANDO: "1" });
    assert.deepEqual(de({ Path: "/pi/bin" }), { Path: "/pi/bin", QODE_COMANDO: "1" });
});

test("lo que lanza un comando cuenta como suyo aunque no conserve la marca", async (t) => {
    const raiz = await crearProc(t, {
        20: { padre: 1, orden: ["npm run dev"] },
        21: { padre: 20, orden: ["sh", "-c", "vite"], entorno: [] },
        22: { padre: 21, orden: ["vite"] },
    });
    assert.deepEqual(await comandos(raiz), ["npm run dev"]);
});

test("la regla solo va al prompt si está bash", () => {
    const oyentes = new Map<string, Function>();
    procesos({
        on: (evento: string, funcion: Function) => oyentes.set(evento, funcion),
        events: { on() {} },
        registerCommand() {},
        registerTool() {},
        registerMessageRenderer() {},
    } as unknown as ExtensionAPI);
    const reglas = (selectedTools: string[]) => {
        const systemPromptOptions = { selectedTools, promptGuidelines: [] as string[] };
        oyentes.get("before_agent_start")!({ systemPromptOptions });
        return systemPromptOptions.promptGuidelines;
    };
    assert.deepEqual(reglas(["read", "bash"]), [REGLA]);
    assert.deepEqual(reglas(["read", "bash", "bash_background"]), [REGLA_TRABAJOS]);
    assert.deepEqual(reglas(["read"]), []);
});

test("los de bash_background salen en el panel aunque aún los espere su qode", async (t) => {
    const trabajo = [...DEL_AGENTE, "QODE_TRABAJO=3"];
    const raiz = await crearProc(t, {
        [QODE]: { padre: 1, entorno: [] },
        110: { padre: QODE, orden: ["bash", "-c", "npm run dev"], entorno: trabajo },
        111: { padre: 110, orden: ["npm run dev"], entorno: trabajo },
    });
    assert.deepEqual(await comandos(raiz), ["npm run dev"]);
});

test("un trabajo lleva su número, y lo que lanza otro qode no lo hereda", () => {
    const entorno = entornoDeTrabajo({ PATH: "/bin" }, "/pi/bin", { sesion: "s", trabajo: 4 });
    assert.equal(entorno["PATH"], `/pi/bin${delimiter}/bin`);
    marcar(entorno, { qode: 7, proyecto: "/p" });
    assert.equal(entorno["QODE_TRABAJO"], undefined);
    const leida = leerMarca("QODE_PROCESO=7:/p\0PI_SESSION_ID=s\0QODE_TRABAJO=4\0");
    assert.deepEqual(leida, { qode: 7, proyecto: "/p", trabajo: 4 });
});

// Arranca la extensión y devuelve las herramientas que quedan activas.
function activas(hasUI: boolean, activas: string[], origen = "builtin") {
    const oyentes = new Map<string, Function>();
    let quedan = activas;
    procesos({
        on: (evento: string, funcion: Function) => oyentes.set(evento, funcion),
        events: { on() {}, emit() {} },
        registerCommand() {},
        registerTool() {},
        registerMessageRenderer() {},
        getActiveTools: () => quedan,
        getAllTools: () => [{ name: "bash", sourceInfo: { source: origen } }],
        setActiveTools: (nombres: string[]) => (quedan = nombres),
    } as unknown as ExtensionAPI);
    oyentes.get("session_start")!({}, { cwd: PROYECTO, hasUI, mode: "rpc", isIdle: () => true });
    oyentes.get("session_shutdown")!({ reason: "reload" });
    return quedan;
}

test("bash_background solo está con interfaz y con el bash de Pi", (t) => {
    const marca = process.env["QODE_PROCESO"];
    t.after(() => {
        if (marca === undefined) delete process.env["QODE_PROCESO"];
        else process.env["QODE_PROCESO"] = marca;
    });
    const todas = ["read", "bash", "bash_background"];
    assert.deepEqual(activas(true, todas), todas);
    assert.deepEqual(activas(false, todas), ["read", "bash"]);
    assert.deepEqual(activas(true, ["read", "bash_background"]), ["read"]);
    assert.deepEqual(activas(true, todas, "local"), ["read", "bash"]);
});
