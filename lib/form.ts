export type State = { error?: string; ok?: string };
export const text = (f: FormData, key: string, max: number) => String(f.get(key) ?? "").trim().slice(0, max);
