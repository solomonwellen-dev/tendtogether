import type { Metadata, Viewport } from "next";
import { Native } from "@/components/native";
import "@fontsource-variable/hanken-grotesk";
import "./globals.css";
export const metadata: Metadata = {
  title: { default: "TendTogether: share the care of a parent", template: "%s | TendTogether" },
  description: "One shared list of rides, errands and medicines, so caring for a parent doesn’t fall on one person.",
  appleWebApp: { capable: true, title: "TendTogether", statusBarStyle: "default" }, icons: { icon: "/icon-192.png", apple: "/icon-180.png" },
};
export const viewport: Viewport = { themeColor: "#2340c4", viewportFit: "cover" };
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="en"><body><Native />{children}</body></html>; }
