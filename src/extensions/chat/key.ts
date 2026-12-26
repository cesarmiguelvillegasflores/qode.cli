import { Key, isKeyRelease, matchesKey, parseKey } from "@earendil-works/pi-tui";
import { teclasDeAccion } from "../../shared/shortcuts.ts";

// Lo que hace una tecla en la portada: «empezar» muestra el chat y se queda
// la tecla; «abrir» lo muestra y la deja seguir, para que se escriba o haga lo
// suyo; con «pasar» el chat sigue escondido.
export type Efecto = "empezar" | "abrir" | "pasar";

// Las que cierran o suspenden qode no necesitan el chat.
const AJENAS = ["app.clear", "app.exit", "app.suspend"];
const PEGADO = "\x1b[200~";

export function efectoDe(datos: string): Efecto {
    if (isKeyRelease(datos) || matchesKey(datos, Key.escape)) {
        return "pasar";
    }
    if (matchesKey(datos, Key.enter)) {
        return "empezar";
    }
    if (AJENAS.some((accion) => teclasDeAccion(accion).some((tecla) => matchesKey(datos, tecla)))) {
        return "pasar";
    }
    // Lo que no es una tecla ni texto: el ratón, el foco de la ventana o una
    // respuesta de la terminal.
    const desconocida = datos.startsWith("\x1b") && parseKey(datos) === undefined;
    return desconocida && !datos.startsWith(PEGADO) ? "pasar" : "abrir";
}
