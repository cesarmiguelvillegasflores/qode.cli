// La extensión `lateral` dibuja a la derecha el panel de estado, que dice la
// carpeta, la rama, el modelo y su nivel. Mientras se ve, la barra superior no
// los repite. Se avisa por `pi.events`.
export const EVENTO_LATERAL = "qode:lateral";

export interface AvisoLateral {
    visible: boolean;
}
