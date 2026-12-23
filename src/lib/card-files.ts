import { exportCardPack, importCardPack, importCardPackNote } from "./card-pack.ts";

export function downloadJson(filename: string, json: string) {
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function readUploadFile(file: File, onDone: (note: string, bad: boolean) => void) {
  void file
    .text()
    .then((text) => {
      const result = importCardPack(text);
      if (!result.ok) {
        onDone(result.error, true);
        return;
      }
      onDone(importCardPackNote(result), false);
    })
    .catch(() => onDone("That file could not be read.", true));
}

export function downloadSelectedCards(ids: string[], when = new Date()): { note: string; bad: boolean } {
  const file = exportCardPack(ids, when);
  if ("error" in file) return { note: file.error, bad: true };
  downloadJson(file.filename, file.json);
  const n = file.pack.cards.length;
  return { note: `Downloaded ${n} ${n === 1 ? "card" : "cards"}.`, bad: false };
}
