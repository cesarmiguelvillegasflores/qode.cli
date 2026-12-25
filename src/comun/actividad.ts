// Lo que está haciendo el agente, en las palabras que ve el usuario. Lo decide la
// extensión `actividad` y `chat` lo representa con null; se hablan por `pi.events`.

export const ACTIVIDADES = ["pensando", "explorando", "construyendo", "ejecutando", "conectando"] as const;
export type Actividad = (typeof ACTIVIDADES)[number];

export const EVENTO_ACTIVIDAD = "qode:actividad";

export interface AvisoActividad {
    // undefined cuando el agente termina.
    actividad: Actividad | undefined;
}
