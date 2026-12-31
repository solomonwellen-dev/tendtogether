import type { Member, Task } from "@/lib/data";
import { COLORS } from "@/lib/util";
const letter = (n: string) => [...n][0]?.toUpperCase();
export const Avatar = ({ m, name }: { m?: Member; name?: string | null }) =>
  <span className="av" aria-hidden="true" style={{ background: m ? COLORS[m.color % COLORS.length] : "#4a4f63" }}>{letter(m?.name ?? name ?? "?")}</span>;

export function Ring({ person, parts }: { person: string; parts: { key: string; label: string; n: number; color: string }[] }) {
  const sum = parts.reduce((a, p) => a + p.n, 0), C = 2 * Math.PI * 74;
  let at = 0;
  return <svg viewBox="0 0 200 200" role="img" aria-label={sum ? `How tasks are shared: ${parts.map((p) => `${p.label} ${p.n}`).join(", ")}` : "No tasks yet"}>
    <circle cx="100" cy="100" r="98" fill="#fff" />{!sum && <circle cx="100" cy="100" r="74" fill="none" stroke="#dfe4fb" strokeWidth="30" />}
    {parts.filter((p) => p.n).map((p) => {
      const f = p.n / sum, o = at, a = (o + f / 2) * 2 * Math.PI - Math.PI / 2; at += f;
      return <g key={p.key}><circle cx="100" cy="100" r="74" fill="none" stroke={p.color} strokeWidth="30" strokeDasharray={`${Math.max(f * C - (f < 1 ? 4 : 0), 1).toFixed(2)} ${C.toFixed(2)}`} strokeDashoffset={(-o * C).toFixed(2)} transform="rotate(-90 100 100)" />
        {f > 0.05 && <text x={(100 + 74 * Math.cos(a)).toFixed(1)} y={(106 + 74 * Math.sin(a)).toFixed(1)} textAnchor="middle" fontSize="18" fontWeight="600" fill={p.key === "open" ? "#151b3d" : "#fff"}>{p.key === "open" ? "?" : letter(p.label)}</text>}</g>;
    })}
    <text x="100" y="108" textAnchor="middle" fontSize={person.length > 5 ? Math.max(11, 130 / person.length) : 28} fontWeight="700" fill="#151b3d">{person.length > 14 ? `${person.slice(0, 13)}…` : person}</text>
  </svg>;
}
export const ringParts = (members: Member[], tasks: Task[]) => [
  ...members.map((m) => ({ key: m.id, label: m.name, n: tasks.filter((t) => t.claimed_by === m.id).length, color: COLORS[m.color % COLORS.length] })),
  { key: "open", label: "nobody yet", n: tasks.filter((t) => !t.claimed_by && !t.done).length, color: "#ffd43b" }];
