import assert from "node:assert/strict";
import { test } from "node:test";
import { leerProcesos } from "../../src/extensions/processes/list.ts";
import { crearMacos } from "../../src/extensions/processes/platforms/macos.ts";
import { crearAyudante, crearWindows } from "../../src/extensions/processes/platforms/windows.ts";
import type { Preguntar } from "../../src/extensions/processes/platforms/windows.ts";

const MAC = "/Users/ana/mi web";
const VARIABLES = `PATH=/bin HOME=/Users/ana QODE_PROCESO=100:${encodeURIComponent(MAC)} PI_SESSION_ID=a LANG=es`;

// pid, padre, grupo, estado, orden, variables a la vista
type FilaMac = [number, number, number, string, string, string?];

const macos = (filas: FilaMac[]) =>
    crearMacos(async (argumentos) => {
        const conVariables = argumentos.includes("-E");
        const pedidos = argumentos.includes("-p") ? argumentos.at(-1)!.split(",").map(Number) : undefined;
        return filas
            .filter(([pid]) => pedidos?.includes(pid) ?? true)
            .map(([pid, padre, grupo, estado, orden, variables = ""]) =>
                pedidos
                    ? `${String(pid).padStart(5)} ${orden}\n`
                    : `${String(pid).padStart(5)} ${String(padre).padStart(5)} ${String(grupo).padStart(5)} ${estado.padEnd(4)} ` +
                      `Fri Dec  4 16:08:${String(pid % 60).padStart(2, "0")} 2026    ${conVariables ? `${orden} ${variables}` : ""}\n`,
            )
            .join("");
    });

test("en macOS reconoce a bash por su grupo, porque no enseña sus variables", async () => {
    const lista = await leerProcesos(MAC, macos([
        [1, 0, 1, "Ss", "/sbin/launchd"],
        [100, 1, 100, "S+", "node qode", "PATH=/bin"],
        // Su comando no ha acabado.
        [110, 100, 110, "Ss", "/bin/bash -c npm test"],
        [111, 110, 110, "S", "npm test", VARIABLES],
        // «cd web && npm run dev &»
        [121, 1, 120, "S", "/bin/bash -c cd web && npm run dev &"],
        [122, 121, 120, "S", "npm run dev", VARIABLES],
        [123, 122, 120, "S", "/bin/sh -c vite"],
        [124, 123, 120, "S", "node vite", VARIABLES],
        // Un bucle, en pausa.
        [131, 1, 130, "T", "/bin/bash -c while true; do node x.js; date; done &"],
        [132, 131, 130, "T", `/opt/homebrew/bin/node ${MAC}/x.js`, VARIABLES],
        [133, 131, 130, "Z", "(date)"],
        // De otro proyecto y de nadie.
        [140, 1, 140, "S", "node otro.js", VARIABLES.replace("mi%20web", "otra")],
        [150, 1, 150, "S", "/usr/libexec/algo"],
    ]));
    assert.deepEqual(lista.map(({ pid, comando, pausado }) => [pid, comando, pausado]), [
        [121, "npm run dev", false],
        [131, "node x.js", true],
    ]);
    assert.equal(lista[0]!.desde, new Date(2026, 11, 4, 16, 8, 1).getTime());
});

test("en macOS, un ps que falla no se toma por una lista vacía", async () => {
    await assert.rejects(leerProcesos(MAC, crearMacos(async () => Promise.reject(new Error("no")))));
});

const WIN = "C:\\Users\\Ana Díaz\\web";
const MARCA = `QODE_PROCESO=100:${encodeURIComponent(WIN)}\0PI_SESSION_ID=a`;

test("en Windows entiende las órdenes, y quién es padre de quién", async () => {
    const preguntas: string[] = [];
    const ordenes = new Map([
        [111, "bash -c \"npm test\""],
        [120, `"C:\\Program Files\\nodejs\\node.exe" "C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js" run dev`],
        [121, "C:\\Windows\\system32\\cmd.exe /d /s /c vite"],
        [130, `node.exe "${WIN}\\api.js" "di \\"hola\\""`],
        [140, `"C:\\Program Files\\Git\\usr\\bin\\bash.exe" -c "while true; do date; sleep 1; done &"`],
    ]);
    const preguntar: Preguntar = async (pregunta) => {
        preguntas.push(pregunta);
        const [que, ...pids] = pregunta.split(" ");
        if (que === "ordenes") {
            return pids.map((pid) => [Number(pid), ordenes.get(Number(pid)) ?? ""]);
        }
        return [
            [
                [100, 50, 1000, false],
                [111, 100, 2000, false],
                // El 110, su padre, ya acabó.
                [120, 110, 3000, false],
                [121, 120, 3100, false],
                // El 100 de ahora es qode, pero este es anterior.
                [130, 100, 900, true],
                [140, 1, 4000, false],
                [150, 1, 5000, false],
            ],
            [111, 120, 130, 140].map((pid) => [pid, MARCA]),
        ];
    };
    const lista = await leerProcesos(WIN, crearWindows(preguntar));
    assert.deepEqual(lista.map(({ pid, comando, pausado }) => [pid, comando, pausado]), [
        [130, 'node api.js di "hola"', true],
        [120, "npm run dev", false],
        [140, "while true; do date; sleep 1; done &", false],
    ]);
    assert.deepEqual(preguntas, ["marcados", "ordenes 120 130 140 121"]);
});

test("en Windows cada señal tiene su equivalente", async () => {
    const preguntas: string[] = [];
    const windows = crearWindows(async (pregunta) => (preguntas.push(pregunta), pregunta !== "matar 7"));
    assert.equal(await windows.avisar(7, "SIGSTOP"), true);
    assert.equal(await windows.avisar(7, "SIGCONT"), true);
    assert.equal(await windows.avisar(7, "SIGTERM"), false);
    assert.deepEqual(preguntas, ["parar 7", "seguir 7", "matar 7"]);
});

test("el ayudante contesta en orden, y se abre otra vez si se cierra, pero no siempre", async (t) => {
    // El ayudante no mantiene abierto a qode, ni tampoco esta prueba.
    const abierta = setInterval(() => {}, 1000);
    t.after(() => clearInterval(abierta));
    const programa = `
        require("node:readline").createInterface({ input: process.stdin }).on("line", (linea) => {
            if (linea === "adios") process.exit();
            console.log(JSON.stringify([linea, process.pid]));
        });
    `;
    const preguntar = crearAyudante(process.execPath, ["-e", programa]) as (pregunta: string) => Promise<[string, number]>;
    const [uno, dos] = await Promise.all([preguntar("uno"), preguntar("dos")]);
    assert.deepEqual([uno[0], dos[0]], ["uno", "dos"]);
    assert.equal(uno[1], dos[1]);
    await assert.rejects(preguntar("adios"));
    assert.notEqual((await preguntar("tres"))[1], uno[1]);

    const roto = crearAyudante("no-existe-este-programa", []);
    for (let i = 0; i < 5; i++) {
        await assert.rejects(roto("estados"), i < 3 ? /se cerró/ : /no responde/);
    }
});
