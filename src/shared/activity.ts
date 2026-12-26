// Lo que está haciendo el agente, en las palabras que ve el usuario. Lo decide la
// extensión `actividad` y `chat` lo representa con null; se hablan por `pi.events`.

export const ACTIVITIES = ["thinking", "exploring", "building", "running", "connecting"] as const;
export type Activity = (typeof ACTIVITIES)[number];

export const ACTIVITY_EVENT = "qode:activity";

export interface ActivityNotice {
    // undefined cuando el agente termina.
    activity: Activity | undefined;
}
