import { Live, Nav } from "@/components/client";
import { requireMember } from "@/lib/auth";
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireMember(id);
  return <>{children}<Nav id={id} /><Live /></>;
}
