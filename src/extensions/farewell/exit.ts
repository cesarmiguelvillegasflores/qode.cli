import { SettingsManager } from "@earendil-works/pi-coding-agent";

/**
 * Al cerrar en pantalla completa, Pi vuelca la conversación en la terminal
 * salvo que se elija `resume-hint` en su ajuste `fullscreenExitOutput`. En qode
 * ese es el valor por defecto, para que quede solo el resumen; quien elija
 * `transcript` en /settings conserva el volcado. No escribe en settings.json.
 */
export function closeWithoutConversation() {
    SettingsManager.prototype.getFullscreenExitOutput = function (this: SettingsManager) {
        const picked =
            this.getProjectSettings().fullscreenExitOutput ??
            this.getGlobalSettings().fullscreenExitOutput;
        return picked === "transcript" ? "transcript" : "resume-hint";
    };
}
