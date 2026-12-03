import { ChartCandlestick, Fuel, Wallet, type LucideIcon } from "lucide-react";

/** On your own computer the apps run on their own ports. Hosted, the hub forwards
 *  /apps/<name> to each app (see vercel.json), so they share the hub's address and login. */
const local = ["localhost", "127.0.0.1"].includes(globalThis.location?.hostname ?? "localhost");
export const hosted = !local;

export type HubApp = {
  /** Also the hub route: id "fintra" opens at /fintra. */
  id: string;
  name: string;
  tagline: string;
  /** What the iframe loads and the status dot pings. Use localhost, not 127.0.0.1. */
  url: string;
  /** What the status dot pings when hosted: a small endpoint, not the page itself. */
  probe?: string;
  port: number;
  /** Hex colour for this app's glow, active state and icon. */
  accent: string;
  icon: LucideIcon;
};

export const hub = {
  name: "Hub",
  userName: "Aditya",
};

/** The order here sets the keyboard shortcuts: the first app is 1, the second is 2, and so on. */
export const apps: HubApp[] = [
  {
    id: "fintra",
    name: "Fintra",
    tagline: "Spending, savings and cash flow, month by month.",
    url: local ? "http://localhost:3000" : "/apps/fintra",
    probe: "/apps/fintra/api/options",
    port: 3000,
    accent: "#34d399",
    icon: Wallet,
  },
  {
    id: "nivesh",
    name: "Nivesh",
    tagline: "Holdings, returns and allocation in one control room.",
    // The Vite UI. Don't point this at the API on 8000: every request there runs its
    // daily snapshot code, and the status dot pings this URL.
    url: local ? "http://localhost:5173" : "/apps/nivesh",
    port: 5173,
    accent: "#f5b544",
    icon: ChartCandlestick,
  },
  {
    id: "throttle",
    name: "Throttle",
    tagline: "Fuel fill-ups, mileage and cost per km for the Royal Enfield.",
    url: local ? "http://localhost:8600" : "/apps/throttle",
    probe: "/apps/throttle/health",
    port: 8600,
    accent: "#f97316",
    icon: Fuel,
  },
];
