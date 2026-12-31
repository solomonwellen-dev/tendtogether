import Link from "next/link";
import { legalReady } from "@/lib/legal";
export const Legal = () => legalReady() && <p className="legal"><Link href="/privacy">Privacy</Link> <Link href="/terms">Terms</Link> <Link href="/support">Help</Link></p>;
