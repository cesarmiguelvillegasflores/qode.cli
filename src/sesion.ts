import {
    createAgentSession,
    SessionManager,
} from "@earendil-works/pi-coding-agent";

export async function crearSesion() {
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

export async function preguntar(pregunta: string) {
    const session = await crearSesion();

    try {
        await session.prompt(pregunta);
        console.log();
    } finally {
        session.dispose();
    }
}
