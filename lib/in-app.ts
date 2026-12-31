import "server-only";
import { headers } from "next/headers";
/** True inside the iPhone app. Prices and checkout are hidden there: Apple requires its own payment system for in-app subscriptions. */
export const inApp = async () => ((await headers()).get("user-agent") ?? "").includes("TendTogetherApp");
