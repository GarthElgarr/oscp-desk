import { LAB_SCRIPTS } from "@/data/lab-scripts";
import { TECHNIQUES } from "@/data/methodology";
import { WHY as BASE_WHY } from "@/data/why";
import { API_WHY } from "@/data/why-api";
import { SERVICE_WHY } from "@/data/why-services";
import { techniqueFields } from "@/lib/card-edits";
import { installBuiltinCards } from "@/lib/card-layout";
import { installBuiltinPackCards } from "@/lib/card-pack";

const WHY: Record<string, string> = { ...BASE_WHY, ...SERVICE_WHY, ...API_WHY };

let installed = false;

/** Register factory methodology cards for layout, hide/restore, and card packs. */
export function installDeskCardCatalog() {
  if (installed) return;
  installed = true;
  installBuiltinCards([
    ...TECHNIQUES.map((item) => ({ id: item.id, section: item.section, title: item.title })),
    ...LAB_SCRIPTS.map((item) => ({ id: item.id, section: "Scripts", title: item.title })),
  ]);
  installBuiltinPackCards([
    ...TECHNIQUES.map((item) => ({
      id: item.id,
      section: item.section,
      factory: techniqueFields(item, WHY[item.id] ?? ""),
    })),
    ...LAB_SCRIPTS.map((item) => ({
      id: item.id,
      section: "Scripts",
      factory: techniqueFields({ ...item, cmd: item.run }, WHY[item.id] ?? ""),
    })),
  ]);
}
