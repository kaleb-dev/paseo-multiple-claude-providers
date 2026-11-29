import type { PluginClientContext } from "@getpaseo/plugin/client";
import { contributePills } from "./client/pill";
import { contributeSidebar } from "./client/sidebar";

export default function contribute(client: PluginClientContext) {
  const removePills = contributePills(client);
  const removeSidebar = contributeSidebar(client);
  return () => {
    removePills();
    removeSidebar();
  };
}
