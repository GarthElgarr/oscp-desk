export type UploadSource = "default" | "custom";

/** URL path with no leading slash. Custom files use the /custom/ prefix. */
export function uploadPublicPath(source: UploadSource, name: string): string {
  return source === "custom" ? `custom/${name}` : name;
}

export function uploadChoiceKey(source: UploadSource, name: string): string {
  return `${source}:${name}`;
}

/** A select value from the uploads panel, or a bare file name from an older control. */
export function uploadChoice(key: string): { source: UploadSource; name: string; publicPath: string } | null {
  if (key.startsWith("custom:")) {
    const name = key.slice("custom:".length);
    if (!name) return null;
    return { source: "custom", name, publicPath: uploadPublicPath("custom", name) };
  }
  if (key.startsWith("default:")) {
    const name = key.slice("default:".length);
    if (!name) return null;
    return { source: "default", name, publicPath: name };
  }
  if (!key) return null;
  return { source: "default", name: key, publicPath: key };
}
