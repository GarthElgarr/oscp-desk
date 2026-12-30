/** Public website for the Kerberos Security brand. */
export const KERBEROS_SECURITY_URL = "https://kerberossecurity.co.uk";
export const BRAND_NAME = "Kerberos Security";

/** Brand name as a link for the HTML pages and the HTML report export. */
export function brandLinkHtml(label: string = BRAND_NAME): string {
  return `<a class="brand-link" href="${KERBEROS_SECURITY_URL}" target="_blank" rel="noopener noreferrer">${label}</a>`;
}

/** Brand name as a Markdown link for the Markdown report export. */
export function brandLinkMarkdown(label: string = BRAND_NAME): string {
  return `[${label}](${KERBEROS_SECURITY_URL})`;
}
