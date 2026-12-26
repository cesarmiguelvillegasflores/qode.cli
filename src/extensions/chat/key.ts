import { Key, isKeyRelease, matchesKey, parseKey } from "@earendil-works/pi-tui";
import { actionKeys } from "../../shared/shortcuts.ts";

// Lo que hace una tecla en la portada: «empezar» muestra el chat y se queda
// la tecla; «abrir» lo muestra y la deja seguir, para que se escriba o haga lo
// suyo; con «pasar» el chat sigue escondido.
export type Effect = "start" | "open" | "pass";

// Las que cierran o suspenden qode no necesitan el chat.
const FOREIGN = ["app.clear", "app.exit", "app.suspend"];
const PASTE = "\x1b[200~";

export function effectOf(data: string): Effect {
    if (isKeyRelease(data) || matchesKey(data, Key.escape)) {
        return "pass";
    }
    if (matchesKey(data, Key.enter)) {
        return "start";
    }
    if (FOREIGN.some((action) => actionKeys(action).some((key) => matchesKey(data, key)))) {
        return "pass";
    }
    // Lo que no es una tecla ni texto: el ratón, el foco de la ventana o una
    // respuesta de la terminal.
    const unknownOne = data.startsWith("\x1b") && parseKey(data) === undefined;
    return unknownOne && !data.startsWith(PASTE) ? "pass" : "open";
}
