import { defineTool } from "@earendil-works/pi-coding-agent";
import { Container, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { TASK_STATUSES, TASKS_TOOL, completedCount, currentIndex, describe } from "../../shared/tasks.ts";
import type { TaskStatus, Task } from "../../shared/tasks.ts";
import { escapeText, escapeLine } from "../../shared/text.ts";
import { apply } from "./list.ts";
import { texts } from "./texts.ts";

interface Details {
    tasks: Task[];
}

// The tool with which the model checks off the steps of the approved plan. What the model reads
// is in English and is not translated.
export function tasksTool(read: () => readonly Task[], save: (tasks: Task[]) => void) {
    return defineTool<ReturnType<typeof createParameters>, Details>({
        name: TASKS_TOOL,
        label: "Tasks",
        description:
            "Write and update the todo list the user sees, with the steps of the current work. Returns the " +
            "whole list; call it with no arguments to read it.",
        promptSnippet: "Keep a todo list of multi-step work, which the user sees",
        promptGuidelines: [
            `For work of 3 or more steps, write the list with ${TASKS_TOOL} before starting; not for ` +
                "questions or single changes. If the list belongs to other work, start a new one with replace",
            `Keep the todo list true with ${TASKS_TOOL}: mark a step in_progress right before ` +
                "starting it and completed as soon as it is really done, one at a time. You can close a " +
                "step and start the next in the same call. If more work turns up, add it as a step",
        ],
        parameters: createParameters(),
        defaultActive: false,
        // Each call starts from the list left by the previous one.
        executionMode: "sequential",
        async execute(_id, { updates = [], add = [], replace = false }) {
            // Read even to replace it: reading refuses while a task document is current.
            const current = read();
            const tasks = apply(replace ? [] : current, updates, add);
            save(tasks);
            return { content: [{ type: "text", text: describe(tasks) }], details: { tasks } };
        },
        // It all fits in the result line.
        renderCall: () => new Container(),
        renderResult(result, _options, theme) {
            const tasks = result.details?.tasks;
            if (!tasks) {
                // It failed: what the model reads.
                const text = result.content.map((part) => (part.type === "text" ? part.text : "")).join("\n");
                return new Text(theme.fg("error", escapeText(text)), 0, 0);
            }
            const t = texts();
            const current = tasks[currentIndex(tasks)];
            return new Text(
                theme.fg("toolTitle", theme.bold(t.title)) +
                    theme.fg("muted", ` · ${t.counter(completedCount(tasks), tasks.length)}`) +
                    (current ? theme.fg("text", ` · ${escapeLine(current.title)}`) : ""),
                0,
                0,
            );
        },
    });
}

function createParameters() {
    return Type.Object({
        replace: Type.Optional(
            Type.Boolean({ description: "Discard the current list first; the new one is what add says" }),
        ),
        updates: Type.Optional(
            Type.Array(
                Type.Object({
                    step: Type.Integer({ minimum: 1, description: "Number of the step, from 1" }),
                    status: Type.Unsafe<TaskStatus>({ type: "string", enum: [...TASK_STATUSES] }),
                    note: Type.Optional(
                        Type.String({
                            description: "A few words the user should know about it, in their language. Rarely needed",
                        }),
                    ),
                }),
            ),
        ),
        add: Type.Optional(
            Type.Array(Type.String(), {
                description: "Titles of new steps, short and in the user's language. They go last",
            }),
        ),
    });
}
