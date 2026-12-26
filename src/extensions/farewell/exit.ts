import { SettingsManager } from "@earendil-works/pi-coding-agent";

/**
 * Al cerrar en pantalla completa, Pi vuelca la conversación en la terminal
 * salvo que se elija `resume-hint` en su ajuste `fullscreenExitOutput`. En qode
 * ese es el valor por defecto, para que quede solo el resumen; quien elija
 * `transcript` en /settings conserva el volcado. No escribe en settings.json.
 */
export function cerrarSinConversacion() {
    SettingsManager.prototype.getFullscreenExitOutput = function (this: SettingsManager) {
        const elegido =
            this.getProjectSettings().fullscreenExitOutput ??
            this.getGlobalSettings().fullscreenExitOutput;
        return elegido === "transcript" ? "transcript" : "resume-hint";
    };
}
