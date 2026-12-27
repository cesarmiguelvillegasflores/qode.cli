// The command menu announces through `pi.events` the command it runs, so the help knows which
// screen opens next: some of pi's are generic selectors (the first of /login, for example) that
// do not say what they are for.
export const COMMAND_EVENT = "qode:command";

export interface CommandNotice {
    // Without the leading slash, like "login".
    name: string;
}
