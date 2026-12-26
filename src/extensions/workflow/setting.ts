import { guardarAjuste, leerAjuste } from "../../shared/settings.ts";

const CLAVE = "workflow";

// Activado salvo que el usuario lo apague.
export function flujoActivo(ruta: string) {
    return leerAjuste(ruta, CLAVE) !== false;
}

export function guardarFlujo(ruta: string, activo: boolean) {
    guardarAjuste(ruta, CLAVE, activo);
}
