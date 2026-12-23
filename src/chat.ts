import { createInterface } from "node:readline/promises";
import { crearSesion } from "./sesion.ts";
import { exit, help, tools } from "./comandos.ts";

export async function chatear() {
    const terminal = createInterface({
        input: process.stdin,
        output: process.stdout,
    });
    const cierre = new AbortController();
    terminal.on("close", () => cierre.abort());

    const session = await crearSesion(async (pregunta, signal) => {
        const senal = signal
            ? AbortSignal.any([signal, cierre.signal])
            : cierre.signal;

        try {
            const texto = await terminal.question(pregunta, {
                signal: senal,
            });
            switch (texto.trim().toLowerCase()) {
                case "y":
                    return "una-vez";
                case "a":
                    return "sesion";
                default:
                    return "no";
            }
        } catch {
            return "no";
        }
    });

    // session.isStreaming no cubre la preparación ni el cierre de cada petición.
    let ocupado = false;
    let cancelado = false;

    // Un abort() anterior al arranque no tiene efecto: se repite al arrancar.
    session.subscribe((e) => {
        if (e.type === "agent_start" && cancelado) {
            session.abort();
        }
    });

    terminal.on("SIGINT", () => {
        if (ocupado) {
            cancelado = true;
            session.abort();
        } else {
            terminal.close();
        }
    });

    console.log("Welcome to qode.cli, write /help to show commands");

    try {
        while (true) {
            let texto: string;
            try {
                texto = (
                    await terminal.question("> ", { signal: cierre.signal })
                ).trim();
            } catch {
                break;
            }

            if (texto !== "") {
                if (texto === "/help") {
                    help();
                } else if (texto === "/exit") {
                    exit();
                    break;
                } else if (texto === "/tools") {
                    tools(session);
                } else {
                    ocupado = true;
                    cancelado = false;
                    try {
                        await session.prompt(texto);
                    } finally {
                        ocupado = false;
                    }
                    console.log();
                }
            }
        }
    } finally {
        terminal.close();
        session.dispose();
    }
}
