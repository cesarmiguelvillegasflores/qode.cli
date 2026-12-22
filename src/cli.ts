#!/usr/bin/env node
import {
    createAgentSession,
    SessionManager,
} from "@earendil-works/pi-coding-agent";

import { createInterface } from "node:readline/promises";

const argumentos: string[] = process.argv.slice(2);

if (argumentos[0] === "-v" || argumentos[0] === "--version") {
    console.log("qode.cli 1.0.0");
} else if (argumentos.length === 0) {
    await chatear();
} else {
    await preguntar(argumentos.join(" "));
}

async function crearSesion() {
    const { session } = await createAgentSession({
        sessionManager: SessionManager.inMemory(),
        tools: ["read", "grep", "find", "ls"],
    });

    session.subscribe((e) => {
        if (
            e.type === "message_update" &&
            e.assistantMessageEvent.type === "text_delta"
        ) {
            process.stdout.write(e.assistantMessageEvent.delta);
        }

        if (e.type === "tool_execution_start") {
            console.log(`\n [tool] ${e.toolName} ${JSON.stringify(e.args)}`);
        }

        if (
            e.type === "message_end" &&
            e.message.role === "assistant" &&
            e.message.errorMessage
        ) {
            console.error("Error del modelo:", e.message.errorMessage);
        }
    });

    return session;
}

async function preguntar(pregunta: string) {
    const session = await crearSesion();

    try {
        await session.prompt(pregunta);
        console.log();
    } finally {
        session.dispose();
    }
}

async function chatear() {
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
