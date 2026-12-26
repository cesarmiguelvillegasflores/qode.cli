import { saveSetting, readSetting } from "../../shared/settings.ts";

const KEY = "workflow";

// On unless the user turns it off.
export function workflowEnabled(path: string) {
    return readSetting(path, KEY) !== false;
}

export function saveWorkflow(path: string, isActive: boolean) {
    saveSetting(path, KEY, isActive);
}
