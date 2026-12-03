// Haptics are disabled app-wide. The calls stay as no-ops so call sites don't change;
// re-enable a specific one here if needed.
const none = () => {};
export const haptic = { tap: none, send: none, success: none, error: none, select: none, press: none };
