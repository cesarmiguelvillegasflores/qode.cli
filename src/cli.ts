#!/usr/bin/env node
import {
    createAgentSession,
    SessionManager,
} from "@earendil-works/pi-coding-agent";

const argumentos: string[] = process.argv.slice(2);

if (argumentos[0] === "-v" || argumentos[0] === "--version") {
    console.log("qode.cli 1.0.0");
} else if (argumentos.length === 0) {
    console.log("Escribe algo después del comando");
} else {
    await preguntar(argumentos.join(" "));
}

async function preguntar(pregunta: string) {
    const { session } = await createAgentSession({
        sessionManager: SessionManager.inMemory(),
        noTools: "all",
    });

    session.subscribe((e) => {
        if (
            e.type === "message_update" &&
            e.assistantMessageEvent.type === "text_delta"
        ) {
            process.stdout.write(e.assistantMessageEvent.delta);
        }

        if (
            e.type === "message_end" &&
            e.message.role === "assistant" &&
            e.message.errorMessage
        ) {
            console.error("Error del modelo:", e.message.errorMessage);
        }
    });

    try {
        await session.prompt(pregunta);
        console.log();
    } finally {
        session.dispose();
    }
}
