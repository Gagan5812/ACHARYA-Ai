// How many recent messages the tutor sees per reply; older ones are dropped to stay inside free-tier token limits.
// shortcut: older turns are simply forgotten; summarise them when lessons get long
export const CONTEXT_TURNS = 30;
