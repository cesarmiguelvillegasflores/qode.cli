import {
    createAgentSession,
    DefaultResourceLoader,
    getAgentDir,
    SessionManager,
} from "@earendil-works/pi-coding-agent";
import { escapar, permisos } from "./permisos.ts";
import type { Confirmar } from "./permisos.ts";

export async function crearSesion(confirmar: Confirmar) {
    const loader = new DefaultResourceLoader({
        cwd: process.cwd(),
        agentDir: getAgentDir(),
        extensionFactories: [permisos(confirmar)],
    });
    await loader.reload();

    const { session } = await createAgentSession({
        resourceLoader: loader,
        sessionManager: SessionManager.inMemory(),
        tools: ["read", "grep", "find", "ls", "write", "edit", "bash"],
    });

    session.subscribe((e) => {
        if (
            e.type === "message_update" &&
            e.assistantMessageEvent.type === "text_delta"
        ) {
            process.stdout.write(e.assistantMessageEvent.delta);
        }

        if (e.type === "tool_execution_start") {
            const ruta = escapar(String(e.args.path ?? ""));
            console.log(`\n [tool] ${e.toolName} ${ruta}`);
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
    const session = await crearSesion(async () => "no");

    try {
        await session.prompt(pregunta);
        console.log();
    } finally {
        session.dispose();
    }
}
