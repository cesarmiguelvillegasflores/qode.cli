import { createInterface } from "node:readline/promises";
import { crearSesion } from "./sesion.ts";

export async function chatear() {
    const session = await crearSesion();
    const terminal = createInterface({
        input: process.stdin,
        output: process.stdout,
    });
    terminal.on("SIGINT", () => {
        if (session.isStreaming) {
            session.abort();
        } else {
            terminal.close();
        }
    });

    console.log("Welcome to qode.cli, write /help to show commands");
    terminal.setPrompt("> ");
    terminal.prompt();

    try {
        for await (const linea of terminal) {
            const texto = linea.trim();

            if (texto !== "") {
                if (texto === "/help") {
                    console.log("/help: show commands");
                    console.log("/exit: close qode.cli");
                    console.log("/tools: show tools");
                } else if (texto === "/exit") {
                    break;
                } else if (texto === "/tools") {
                    for (const t of session.getActiveToolNames()) {
                        console.log(`- ${t}`);
                    }
                } else {
                    await session.prompt(texto);
                    console.log();
                }
            }

            terminal.prompt();
        }
    } finally {
        terminal.close();
        session.dispose();
    }
}
