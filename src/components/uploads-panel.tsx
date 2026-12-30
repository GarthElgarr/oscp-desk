import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Copy, RefreshCw } from "lucide-react";
import {
  listUploadFiles,
  refreshUploadFiles,
  updateStandardPeas,
  type UploadsListing,
} from "@/lib/uploads";
import {
  PIVOT_AGENT_ARCHES,
  PIVOT_AGENT_NAMES,
  defaultPivotArch,
  normalizePivotArch,
  type PivotAgentName,
  type PivotArchConfig,
} from "@/lib/pivot-arch";
import { uploadChoice, uploadChoiceKey, uploadPublicPath } from "@/lib/upload-path";
import {
  transferPlan,
  transferBundle,
  transferOsForFile,
  transferPortWarning,
  deskFileUrl,
  fileDownloadCommands,
  TRANSFER_PRESETS,
  type TransferClient,
  type TransferOs,
} from "@/lib/transfer-plan";
import { getGlobals, getGlobalsServer, subscribeGlobals } from "@/lib/desk-globals";
import { deskFetch } from "@/lib/desk-fetch";
import { refreshTunnelAddress, useTunnelWatch } from "@/lib/tun0-sync";
import { useGlobalField } from "@/lib/use-global-field";
import { TransferMenace } from "@/components/transfer-menace";
import { UploadsHud } from "@/components/uploads-hud";

const control =
  "min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none";

function formatSize(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* Plain HTTP origins often block the clipboard API. */
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.left = "-9999px";
  document.body.appendChild(area);
  area.focus();
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}

export function UploadsPanel() {
  const globals = useSyncExternalStore(subscribeGlobals, getGlobals, getGlobalsServer);
  useTunnelWatch();
  const [listing, setListing] = useState<UploadsListing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [host, setHost] = useGlobalField(globals.localIp);
  const [port, setPort] = useState("80");
  const [portTouched, setPortTouched] = useState(false);
  const [file, setFile] = useState("");
  const [os, setOs] = useState<TransferOs>("windows");
  const [client, setClient] = useState<TransferClient>("certutil");
  const [copied, setCopied] = useState(false);
  const [copiedRow, setCopiedRow] = useState("");
  const [busy, setBusy] = useState("");
  const [customDraft, setCustomDraft] = useState("");
  const [draftDirty, setDraftDirty] = useState(false);
  const [uploadTarget, setUploadTarget] = useState<"default" | "custom">("default");
  const [targetTouched, setTargetTouched] = useState(false);
  const [pivotArch, setPivotArch] = useState<PivotArchConfig>(defaultPivotArch);
  const [archTouched, setArchTouched] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const archRef = useRef<PivotArchConfig>(defaultPivotArch());
  const archQueue = useRef(Promise.resolve());

  async function persistPivotArch(config: PivotArchConfig): Promise<boolean> {
    const body = new FormData();
    body.append("action", "set-pivot-arch");
    for (const name of PIVOT_AGENT_NAMES) body.append(name, config[name]);
    const response = await deskFetch("/api/upload", { method: "POST", body });
    if (!response.ok) {
      const text = await response.text();
      setError(text.trim() || "The architecture was not saved.");
      return false;
    }
    return true;
  }

  function choosePivotArch(name: PivotAgentName, arch: string) {
    const next = { ...archRef.current, [name]: normalizePivotArch(name, arch) };
    archRef.current = next;
    setArchTouched(true);
    setPivotArch(next);
    setError(null);
    const pending = next;
    archQueue.current = archQueue.current
      .catch(() => undefined)
      .then(async () => {
        try {
          await persistPivotArch(pending);
        } catch (err) {
          setError(err instanceof Error ? err.message : "The architecture was not saved.");
        }
      });
  }

  async function load(update = false) {
    setError(null);
    setBusy(update ? "Updating the standard files." : "");
    try {
      if (update) {
        await archQueue.current;
        const saved = await persistPivotArch(archRef.current);
        if (!saved) return;
      }
      setListing(update ? await updateStandardPeas() : await refreshUploadFiles());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read the folder");
    } finally {
      setBusy("");
    }
  }

  useEffect(() => {
    let gone = false;
    listUploadFiles()
      .then((data) => {
        if (!gone) setListing(data);
      })
      .catch((err: unknown) => {
        if (!gone) setError(err instanceof Error ? err.message : "Could not read the folder");
      });
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    if (!listing || portTouched) return;
    setPort(String(listing.hostPort));
  }, [listing, portTouched]);

  useEffect(() => {
    if (!listing || draftDirty) return;
    setCustomDraft(listing.customRoot);
  }, [listing, draftDirty]);

  useEffect(() => {
    if (!listing || targetTouched) return;
    setUploadTarget(listing.customRoot ? "custom" : "default");
  }, [listing, targetTouched]);

  useEffect(() => {
    if (!listing || archTouched) return;
    archRef.current = listing.pivotArch;
    setPivotArch(listing.pivotArch);
  }, [listing, archTouched]);

  const chosen = uploadChoice(file);
  const transferFile = chosen?.publicPath ?? "";
  const plan = useMemo(
    () => transferPlan({ host, port, file: transferFile, os, client }),
    [host, port, transferFile, os, client],
  );
  const bundle = useMemo(
    () =>
      transferBundle({
        host,
        port,
        file: transferFile,
        smb:
          chosen?.source === "custom" && listing?.customRoot
            ? { dir: listing.customRoot, rel: chosen.name }
            : undefined,
      }),
    [host, port, transferFile, chosen?.source, chosen?.name, listing?.customRoot],
  );
  const ready = !("error" in plan);

  async function uploadChosen(list: FileList | null) {
    if (!list?.length) return;
    if (uploadTarget === "custom" && !listing?.customRoot) {
      setError("Set a custom folder before uploading into it.");
      if (picker.current) picker.current.value = "";
      return;
    }
    setError(null);
    setBusy("Uploading.");
    const body = new FormData();
    body.append("target", uploadTarget);
    for (const item of list) body.append("file", item);
    try {
      const response = await deskFetch("/api/upload", { method: "POST", body });
      const text = await response.text();
      if (!response.ok) {
        setError(text.trim() || "The upload failed.");
        return;
      }
      await load(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The upload failed.");
    } finally {
      setBusy("");
      if (picker.current) picker.current.value = "";
    }
  }

  async function saveCustomFolder(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy("Saving the custom folder.");
    const body = new FormData();
    body.append("action", "set-folder");
    body.append("folder", customDraft);
    try {
      const response = await deskFetch("/api/upload", { method: "POST", body });
      const text = await response.text();
      if (!response.ok) {
        setError(text.trim() || "The custom folder was not saved.");
        return;
      }
      setDraftDirty(false);
      await load(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The custom folder was not saved.");
    } finally {
      setBusy("");
    }
  }

  async function clearCustomFolder() {
    setError(null);
    setBusy("Clearing the custom folder.");
    const body = new FormData();
    body.append("action", "clear-folder");
    try {
      const response = await deskFetch("/api/upload", { method: "POST", body });
      const text = await response.text();
      if (!response.ok) {
        setError(text.trim() || "The custom folder was not cleared.");
        return;
      }
      setCustomDraft("");
      setDraftDirty(false);
      if (uploadTarget === "custom") setUploadTarget("default");
      await load(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The custom folder was not cleared.");
    } finally {
      setBusy("");
    }
  }

  async function removeChosen() {
    if (!chosen) return;
    const place = chosen.source === "custom" ? "custom folder" : "uploads folder";
    if (
      !confirm(
        `Delete ${chosen.name} from the ${place}? Port 80 will stop serving it. A standard file can be fetched again with Update standard files.`,
      )
    )
      return;
    setError(null);
    setBusy("Deleting.");
    try {
      const response = await deskFetch("/api/upload", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: chosen.name, source: chosen.source }),
      });
      const text = await response.text();
      if (!response.ok) {
        setError(text.trim() || "The file was not deleted.");
        return;
      }
      setFile("");
      await load(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The file was not deleted.");
    } finally {
      setBusy("");
    }
  }

  function pickOs(next: TransferOs) {
    setOs(next);
    setClient(next === "windows" ? "certutil" : "curl");
  }

  function chooseFile(name: string) {
    const match =
      listing?.files.find((item) => item.source === "default" && item.name === name) ??
      listing?.files.find((item) => item.name === name);
    setFile(match ? uploadChoiceKey(match.source, match.name) : uploadChoiceKey("default", name));
    const guessed = transferOsForFile(name);
    if (guessed) pickOs(guessed);
  }

  async function copy() {
    if (!ready) return;
    const ok = await writeClipboard(plan.command);
    if (!ok) {
      setCopied(false);
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }

  async function copyRow(key: string, command: string) {
    const ok = await writeClipboard(command);
    if (!ok) {
      setCopiedRow("");
      return;
    }
    setCopiedRow(key);
    window.setTimeout(() => setCopiedRow((current) => (current === key ? "" : current)), 1200);
  }

  return (
    <TransferMenace>
      <article
        id="panel-uploads"
        className="min-w-0 scroll-mt-4 overflow-hidden rounded-lg border border-primary bg-surface"
      >
        <div className="border-b border-border px-4 py-3">
          <p className="font-mono text-xs text-primary">Transfer</p>
          <h2 className="text-lg font-semibold">Pull a file onto the target</h2>
          <p className="mt-1 text-sm text-muted">
            Put the file in the default uploads folder, or set a custom folder and upload into that.
            Port 80 serves both, so anyone who can reach this machine on port 80 can download the
            files. Paste the command on the target. The address is your tun0 address. 127.0.0.1 is
            this desk, and the target cannot reach it. linpeas, winpeas, accesschk.exe, pspy64,
            GodPotato-NET4.exe, SharpHound.exe, chisel_agent, chisel_agent.exe, ligolo_agent, and
            ligolo_agent.exe are fetched into the default folder when it is opened. The tunnel
            builder uses the names chisel_agent, chisel_agent.exe, ligolo_agent, and
            ligolo_agent.exe. Nothing here is executed.
          </p>
        </div>
        <div className="flex flex-col gap-4 px-4 py-4">
          <div className="flex flex-col gap-1">
            <p className="min-w-0 break-all font-mono text-xs text-muted">
              <span className="text-primary">default</span>{" "}
              {listing
                ? listing.root
                : busy ||
                  "Reading the default folder. Standard files are added if they are missing."}
            </p>
            <p className="min-w-0 break-all font-mono text-xs text-muted">
              <span className="text-primary">custom</span>{" "}
              {listing
                ? listing.customRoot ||
                  "Not set. Pick a folder on this machine, such as /tmp/transfer."
                : "Reading the custom folder."}
            </p>
          </div>
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={(event) => void saveCustomFolder(event)}
          >
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
              <span className="font-mono text-xs tracking-wide text-muted">CUSTOM FOLDER</span>
              <input
                className={control}
                value={customDraft}
                onChange={(event) => {
                  setDraftDirty(true);
                  setCustomDraft(event.target.value);
                }}
                placeholder="/tmp/transfer"
                spellCheck={false}
              />
            </label>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
            >
              Save custom folder
            </button>
            <button
              type="button"
              onClick={() => void clearCustomFolder()}
              className="inline-flex min-h-11 items-center rounded-lg border border-border bg-bg px-3 text-sm text-muted"
            >
              Clear custom folder
            </button>
          </form>
          {listing && !listing.customRoot ? (
            <p className="text-sm text-muted">
              Set a custom folder above to upload into a folder you choose. The default folder stays
              the home of the standard files.
            </p>
          ) : null}
          {listing?.customError ? <p className="text-sm text-dead">{listing.customError}</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            {(["linux", "windows"] as const).map((os) => (
              <fieldset
                key={os}
                className="flex min-w-0 flex-col gap-2 rounded-lg border border-border px-3 pb-3 pt-2"
              >
                <legend className="px-1 font-mono text-xs tracking-wide text-muted">
                  {os === "linux" ? "LINUX AGENTS" : "WINDOWS AGENTS"}
                </legend>
                {PIVOT_AGENT_ARCHES.filter((agent) => agent.os === os).map((agent) => (
                  <label
                    key={agent.name}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="min-w-0 font-mono text-xs text-fg">
                      {agent.tool}
                      <span className="text-muted"> {agent.name}</span>
                    </span>
                    <select
                      aria-label={`${agent.tool} ${os} architecture`}
                      className="min-h-11 min-w-28 shrink-0 rounded-lg border border-border bg-bg px-3 text-sm text-fg outline-none"
                      value={pivotArch[agent.name]}
                      disabled={busy !== ""}
                      onChange={(event) => choosePivotArch(agent.name, event.target.value)}
                    >
                      {agent.arches.map((arch) => (
                        <option key={arch.id} value={arch.id}>
                          {arch.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
          <p className="text-sm text-muted">
            Linux and Windows are chosen separately. The served names stay chisel_agent,
            chisel_agent.exe, ligolo_agent, and ligolo_agent.exe. Update standard files downloads
            the selected architecture. linpeas, winpeas, accesschk.exe, pspy64,
            GodPotato-NET4.exe, and SharpHound.exe stay as they are.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex min-w-48 flex-col gap-1 text-sm">
              <span className="font-mono text-xs tracking-wide text-muted">UPLOAD TO</span>
              <select
                className={control}
                value={uploadTarget}
                onChange={(event) => {
                  setTargetTouched(true);
                  setUploadTarget(event.target.value === "custom" ? "custom" : "default");
                }}
              >
                <option value="default">Default folder</option>
                <option value="custom" disabled={!listing?.customRoot}>
                  Custom folder
                </option>
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => picker.current?.click()}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary bg-raised px-3 text-sm text-fg"
              >
                Upload for file transfer
              </button>
              <input
                ref={picker}
                type="file"
                multiple
                className="hidden"
                onChange={(event) => void uploadChosen(event.target.files)}
              />
              <button
                type="button"
                onClick={() => {
                  void refreshTunnelAddress();
                  void load(false);
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-bg px-3 text-sm text-muted"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => void load(true)}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-bg px-3 text-sm text-fg"
              >
                Update standard files
              </button>
            </div>
          </div>
          {listing ? (
            <p className={listing.hostOk ? "text-sm text-alive" : "text-sm text-dead"}>
              {listing.hostOk
                ? "Port 80 is serving the default folder and the custom folder when one is set. Anyone who can reach this machine on port 80 can download these files."
                : `Port 80 is not serving the folders. Start the desk as root, and make sure nothing else is using port 80. ${listing.hostError}`}
            </p>
          ) : null}
          {error ? <p className="text-sm text-dead">{error}</p> : null}
          {busy ? <p className="text-sm text-muted">{busy}</p> : null}
          {listing?.note ? <p className="text-sm text-muted">{listing.note}</p> : null}
          {listing && listing.files.length === 0 ? (
            <p className="text-sm text-muted">
              The folder is empty. The standard files did not download. Press Update standard files,
              or copy a file in and refresh.
            </p>
          ) : null}
          {listing && listing.files.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="font-mono text-xs tracking-wide text-muted">FILES</p>
              <ul className="flex flex-col gap-2">
                {listing.files.map((item) => {
                  const key = uploadChoiceKey(item.source, item.name);
                  const url = deskFileUrl(host, port, uploadPublicPath(item.source, item.name));
                  const commands = url ? fileDownloadCommands(url, item.name) : null;
                  return (
                    <li
                      key={key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                    >
                      <span className="min-w-0 break-all font-mono text-xs text-fg">
                        {item.source} · {item.name} ({formatSize(item.size)})
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={!commands}
                          title={commands?.linux ?? "Set the tun0 address and port first."}
                          onClick={() => commands && void copyRow(`${key}:linux`, commands.linux)}
                          className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-xs text-fg disabled:opacity-40"
                        >
                          {copiedRow === `${key}:linux` ? "Copied" : "Linux"}
                        </button>
                        <button
                          type="button"
                          disabled={!commands}
                          title={commands?.windows ?? "Set the tun0 address and port first."}
                          onClick={() => commands && void copyRow(`${key}:windows`, commands.windows)}
                          className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-xs text-fg disabled:opacity-40"
                        >
                          {copiedRow === `${key}:windows` ? "Copied" : "Windows"}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">
              <span className="font-mono text-xs tracking-wide text-muted">FILE</span>
              <select
                className={control}
                value={file}
                onChange={(event) => {
                  const next = event.target.value;
                  setFile(next);
                  const guessed = transferOsForFile(uploadChoice(next)?.name ?? "");
                  if (guessed) pickOs(guessed);
                }}
              >
                <option value="">Choose a file</option>
                {listing?.files.map((item) => (
                  <option
                    key={uploadChoiceKey(item.source, item.name)}
                    value={uploadChoiceKey(item.source, item.name)}
                  >
                    {item.source} · {item.name} ({formatSize(item.size)})
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              {TRANSFER_PRESETS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => chooseFile(item.file)}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-xs text-fg"
                >
                  {item.file}
                </button>
              ))}
            </div>
            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={() => void removeChosen()}
                disabled={!chosen}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted disabled:opacity-40"
              >
                Delete this file
              </button>
            </div>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-mono text-xs tracking-wide text-muted">TUN0 ADDRESS</span>
              <input
                className={control}
                value={host}
                onChange={(event) => setHost(event.target.value.trim())}
                placeholder="10.10.14.5"
                spellCheck={false}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-mono text-xs tracking-wide text-muted">PORT</span>
              <input
                className={control}
                value={port}
                onChange={(event) => {
                  setPortTouched(true);
                  setPort(event.target.value.trim());
                }}
                spellCheck={false}
              />
              {listing &&
              transferPortWarning(port, { port: listing.hostPort, listening: listing.hostOk }) ? (
                <span className="text-sm text-fg">
                  {transferPortWarning(port, { port: listing.hostPort, listening: listing.hostOk })}
                </span>
              ) : null}
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-mono text-xs tracking-wide text-muted">TARGET</span>
              <select
                className={control}
                value={os}
                onChange={(event) => pickOs(event.target.value === "linux" ? "linux" : "windows")}
              >
                <option value="windows">Windows</option>
                <option value="linux">Linux</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-mono text-xs tracking-wide text-muted">CLIENT</span>
              <select
                className={control}
                value={client}
                onChange={(event) => setClient(event.target.value as TransferClient)}
              >
                {os === "windows" ? (
                  <>
                    <option value="certutil">certutil</option>
                    <option value="iwr">PowerShell IWR</option>
                    <option value="curl-win">curl.exe</option>
                  </>
                ) : (
                  <>
                    <option value="curl">curl</option>
                    <option value="wget">wget</option>
                  </>
                )}
              </select>
            </label>
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-xs tracking-wide text-muted">PASTE ON THE TARGET</p>
            <button
              type="button"
              onClick={() => void copy()}
              disabled={!ready}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs text-muted disabled:opacity-40"
            >
              <Copy className="size-3.5" aria-hidden="true" />
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="whitespace-pre-wrap break-all rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed text-fg">
            {ready ? plan.command : plan.error}
          </pre>
          {ready ? <p className="text-sm text-fg">{plan.why}</p> : null}
          {"lines" in bundle ? (
            <div className="flex flex-col gap-2">
              <p className="font-mono text-xs tracking-wide text-muted">
                ALL ONE-LINERS, SAME FILE, TUN0
              </p>
              {bundle.lines.map((line) => (
                <pre
                  key={line.label}
                  className="whitespace-pre-wrap break-all rounded-lg bg-bg p-3 font-mono text-xs text-fg"
                >{`${line.label}\n${line.command}`}</pre>
              ))}
              <p className="text-sm text-muted">
                Presets if the file is already in the folder:{" "}
                {TRANSFER_PRESETS.map((item) => item.file).join(", ")}. The SMB line is
                impacket-smbserver on Kali, then copy on the target. Nothing is started from this
                page.
              </p>
            </div>
          ) : null}
        </div>
      </article>
      <UploadsHud />
    </TransferMenace>
  );
}
