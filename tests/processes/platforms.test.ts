import assert from "node:assert/strict";
import { test } from "node:test";
import { readProcesses } from "../../src/extensions/processes/list.ts";
import { createMacos } from "../../src/extensions/processes/platforms/macos.ts";
import { createHelper, createWindows } from "../../src/extensions/processes/platforms/windows.ts";
import type { AskQuestion } from "../../src/extensions/processes/platforms/windows.ts";

const MAC = "/Users/ana/mi web";
const VARIABLE_NAMES = `PATH=/bin HOME=/Users/ana QODE_PROCESS=100:${encodeURIComponent(MAC)} PI_SESSION_ID=a LANG=es`;

// pid, padre, grupo, estado, orden, variables a la vista
type MacRow = [number, number, number, string, string, string?];

const macos = (rows: MacRow[]) =>
    createMacos(async (args) => {
        const withVariables = args.includes("-E");
        const asks = args.includes("-p") ? args.at(-1)!.split(",").map(Number) : undefined;
        return rows
            .filter(([pid]) => asks?.includes(pid) ?? true)
            .map(([pid, parent, group, status, shellCommand, variableNames = ""]) =>
                asks
                    ? `${String(pid).padStart(5)} ${shellCommand}\n`
                    : `${String(pid).padStart(5)} ${String(parent).padStart(5)} ${String(group).padStart(5)} ${status.padEnd(4)} ` +
                      `Fri Dec  4 16:08:${String(pid % 60).padStart(2, "0")} 2026    ${withVariables ? `${shellCommand} ${variableNames}` : ""}\n`,
            )
            .join("");
    });

test("en macOS reconoce a bash por su grupo, porque no enseña sus variables", async () => {
    const list = await readProcesses(MAC, macos([
        [1, 0, 1, "Ss", "/sbin/launchd"],
        [100, 1, 100, "S+", "node qode", "PATH=/bin"],
        // Su comando no ha acabado.
        [110, 100, 110, "Ss", "/bin/bash -c npm test"],
        [111, 110, 110, "S", "npm test", VARIABLE_NAMES],
        // «cd web && npm run dev &»
        [121, 1, 120, "S", "/bin/bash -c cd web && npm run dev &"],
        [122, 121, 120, "S", "npm run dev", VARIABLE_NAMES],
        [123, 122, 120, "S", "/bin/sh -c vite"],
        [124, 123, 120, "S", "node vite", VARIABLE_NAMES],
        // Un bucle, en pausa.
        [131, 1, 130, "T", "/bin/bash -c while true; do node x.js; date; done &"],
        [132, 131, 130, "T", `/opt/homebrew/bin/node ${MAC}/x.js`, VARIABLE_NAMES],
        [133, 131, 130, "Z", "(date)"],
        // De otro proyecto y de nadie.
        [140, 1, 140, "S", "node otro.js", VARIABLE_NAMES.replace("mi%20web", "other")],
        [150, 1, 150, "S", "/usr/libexec/algo"],
    ]));
    assert.deepEqual(list.map(({ pid, command, isPaused }) => [pid, command, isPaused]), [
        [121, "npm run dev", false],
        [131, "node x.js", true],
    ]);
    assert.equal(list[0]!.from, new Date(2026, 11, 4, 16, 8, 1).getTime());
});

test("en macOS, un ps que falla no se toma por una lista vacía", async () => {
    await assert.rejects(readProcesses(MAC, createMacos(async () => Promise.reject(new Error("no")))));
});

const WIN = "C:\\Users\\Ana Díaz\\web";
const MARKER = `QODE_PROCESS=100:${encodeURIComponent(WIN)}\0PI_SESSION_ID=a`;

test("en Windows entiende las órdenes, y quién es padre de quién", async () => {
    const questions: string[] = [];
    const orderList = new Map([
        [111, "bash -c \"npm test\""],
        [120, `"C:\\Program Files\\nodejs\\node.exe" "C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js" run dev`],
        [121, "C:\\Windows\\system32\\cmd.exe /d /s /c vite"],
        [130, `node.exe "${WIN}\\api.js" "di \\"hola\\""`],
        [140, `"C:\\Program Files\\Git\\usr\\bin\\bash.exe" -c "while true; do date; sleep 1; done &"`],
    ]);
    const askQuestion: AskQuestion = async (question) => {
        questions.push(question);
        const [what, ...pids] = question.split(" ");
        if (what === "commands") {
            return pids.map((pid) => [Number(pid), orderList.get(Number(pid)) ?? ""]);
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
            [111, 120, 130, 140].map((pid) => [pid, MARKER]),
        ];
    };
    const list = await readProcesses(WIN, createWindows(askQuestion));
    assert.deepEqual(list.map(({ pid, command, isPaused }) => [pid, command, isPaused]), [
        [130, 'node api.js di "hola"', true],
        [120, "npm run dev", false],
        [140, "while true; do date; sleep 1; done &", false],
    ]);
    assert.deepEqual(questions, ["marked", "commands 120 130 140 121"]);
});

test("en Windows cada señal tiene su equivalente", async () => {
    const questions: string[] = [];
    const windows = createWindows(async (question) => (questions.push(question), question !== "kill 7"));
    assert.equal(await windows.announce(7, "SIGSTOP"), true);
    assert.equal(await windows.announce(7, "SIGCONT"), true);
    assert.equal(await windows.announce(7, "SIGTERM"), false);
    assert.deepEqual(questions, ["stop 7", "resume 7", "kill 7"]);
});

test("el ayudante contesta en orden, y se abre otra vez si se cierra, pero no siempre", async (t) => {
    // El ayudante no mantiene abierto a qode, ni tampoco esta prueba.
    const opened = setInterval(() => {}, 1000);
    t.after(() => clearInterval(opened));
    const program = `
        require("node:readline").createInterface({ input: process.stdin }).on("line", (linea) => {
            if (linea === "adios") process.exit();
            console.log(JSON.stringify([linea, process.pid]));
        });
    `;
    const askQuestion = createHelper(process.execPath, ["-e", program]) as (question: string) => Promise<[string, number]>;
    const [oneItem, two] = await Promise.all([askQuestion("uno"), askQuestion("dos")]);
    assert.deepEqual([oneItem[0], two[0]], ["uno", "dos"]);
    assert.equal(oneItem[1], two[1]);
    await assert.rejects(askQuestion("adios"));
    assert.notEqual((await askQuestion("tres"))[1], oneItem[1]);

    const broken = createHelper("no-existe-este-programa", []);
    for (let i = 0; i < 5; i++) {
        await assert.rejects(broken("statuses"), i < 3 ? /se cerró/ : /no responde/);
    }
});
