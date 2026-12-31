/** Refuses slurs and calls to self-harm. Kept short on purpose: care notes need plain medical words. */
const BAD = /\b(nigg(er|a)s?|fagg?ots?|kikes?|spics?|chinks?|trann(y|ies)|kys|(go )?kill yourself|go die)\b/i;
export const BLOCKED_WORDS = "That includes words that aren’t allowed here. Change it and try again.";
export const objectionable = (...s: string[]) => s.some((x) => BAD.test(x.normalize("NFKC")));
