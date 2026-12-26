import type { Modo } from "../../shared/mode.ts";

// Lo que pasa en qode.cli mientras dura una lección: qué se ve ahora y qué ha
// hecho ya el usuario. Las lecciones avanzan según esto, no según el orden en
// que pasen las cosas, para ir a la par aunque el usuario se adelante o se
// desvíe.

// Qué tiene delante el usuario: el chat o una pantalla de Pi o de qode.
export type Pantalla =
    | "chat"
    | "login"
    | "modelos"
    | "razonamiento"
    | "ajustes"
    | "sesiones"
    | "arbol"
    | "mcp"
    | "comandos"
    | "atajos"
    | "permiso"
    | "otra";

export type Hecho =
    | { tipo: "pantalla"; pantalla: Pantalla }
    // Un mensaje o comando enviado desde el chat.
    | { tipo: "envio"; texto: string }
    // El agente terminó de responder.
    | { tipo: "respuesta" }
    | { tipo: "modelo" }
    | { tipo: "razonamiento" };

// Lo que ha hecho el usuario desde que empezó la lección, en orden.
export class Historial {
    private readonly hechos: Hecho[] = [];

    agregar(hecho: Hecho) {
        this.hechos.push(hecho);
    }

    vio(pantalla: Pantalla) {
        return this.hechos.some((h) => h.tipo === "pantalla" && h.pantalla === pantalla);
    }

    // Si envió algo que empieza así ("" = cualquier cosa).
    envio(prefijo = "") {
        return this.indiceDeEnvio(prefijo) >= 0;
    }

    hubo(tipo: "respuesta" | "modelo" | "razonamiento") {
        return this.hechos.some((h) => h.tipo === tipo);
    }

    // Si el agente terminó de responder después de un envío que empieza así.
    respuestaTrasEnvio(prefijo = "") {
        const envio = this.indiceDeEnvio(prefijo);
        return envio >= 0 && this.hechos.slice(envio + 1).some((h) => h.tipo === "respuesta");
    }

    private indiceDeEnvio(prefijo: string) {
        return this.hechos.findIndex((h) => h.tipo === "envio" && h.texto.trimStart().startsWith(prefijo));
    }
}

// La foto de cada fotograma.
export interface Estado {
    pantalla: Pantalla;
    // El texto del chat (el de la última vez que tuvo el foco).
    chat: string;
    trabajando: boolean;
    modo: Modo;
    historial: Historial;
}
