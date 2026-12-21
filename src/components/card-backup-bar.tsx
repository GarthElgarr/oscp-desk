import { useState } from "react";
import {
  backupRestoredNote,
  backupSavedNote,
  exportCardBackup,
  importCardBackup,
  resetAllEdits,
  resetAllNote,
} from "@/lib/card-edits";

const button = "inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted";

function download(filename: string, json: string) {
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

/** Home-page controls for card edits, exam-report steps, and builder and tunnel commands. */
export function CardBackupBar() {
  const [confirmReset, setConfirmReset] = useState(false);
  const [note, setNote] = useState("");
  const [bad, setBad] = useState(false);

  function backup() {
    const file = exportCardBackup(new Date());
    download(file.filename, file.json);
    setConfirmReset(false);
    setBad(false);
    setNote(backupSavedNote(file.includesReport, file.includesCommands));
  }

  function restore(file: File) {
    void file
      .text()
      .then((text) => {
        const result = importCardBackup(text);
        setConfirmReset(false);
        if (!result.ok) {
          setBad(true);
          setNote(result.error);
          return;
        }
        setBad(false);
        setNote(backupRestoredNote(result.restoredReport, result.restoredCommands));
      })
      .catch(() => {
        setBad(true);
        setNote("That file could not be read.");
      });
  }

  function resetAll() {
    if (!confirmReset) {
      setConfirmReset(true);
      setNote("");
      return;
    }
    resetAllEdits();
    setConfirmReset(false);
    setBad(false);
    setNote(resetAllNote());
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={backup} className={button}>
        Backup edits
      </button>
      <label className={button + " cursor-pointer"}>
        Restore backup
        <input
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) restore(file);
          }}
        />
      </label>
      <button type="button" onClick={resetAll} className={button}>
        {confirmReset ? "Confirm reset all" : "Reset all edits"}
      </button>
      {confirmReset ? (
        <button type="button" onClick={() => setConfirmReset(false)} className={button}>
          Cancel
        </button>
      ) : null}
      {note ? <p className={"text-sm " + (bad ? "text-dead" : "text-muted")}>{note}</p> : null}
    </div>
  );
}
