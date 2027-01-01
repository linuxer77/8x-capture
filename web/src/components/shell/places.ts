import { MonitorPlayIcon, PlugsConnectedIcon, StackIcon } from "@phosphor-icons/react/ssr";

/** The main pages, in the sidebar, the bar and the search. */
export const places = [
  { href: "/library", name: "Videos", icon: MonitorPlayIcon, inside: /^\/(library|edit|v)(\/|$)/ },
  { href: "/projects", name: "Projects", icon: StackIcon, inside: /^\/(projects|organizations)(\/|$)/ },
  { href: "/mcp", name: "MCP", icon: PlugsConnectedIcon, inside: /^\/mcp$/ },
] as const;
