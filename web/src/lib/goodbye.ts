const SIGN_OFF = /\b(bye|goodbye|good bye|see you|see ya|good night|that's all for today)\b/i;

// Only short sign-offs count, so "how do I say goodbye in Spanish?" keeps the lesson going.
export const isGoodbye = (text: string) =>
  !text.includes("?") && text.trim().split(/\s+/).length <= 6 && SIGN_OFF.test(text);
