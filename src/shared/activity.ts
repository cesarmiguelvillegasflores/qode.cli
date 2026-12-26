// What the agent is doing, in the words the user sees. The `activity` extension decides it and
// `chat` acts it out with null; they talk through `pi.events`.

export const ACTIVITIES = ["thinking", "exploring", "building", "running", "connecting"] as const;
export type Activity = (typeof ACTIVITIES)[number];

export const ACTIVITY_EVENT = "qode:activity";

export interface ActivityNotice {
    // undefined when the agent finishes.
    activity: Activity | undefined;
}
