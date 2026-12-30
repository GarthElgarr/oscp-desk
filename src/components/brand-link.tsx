import type { ReactNode } from "react";
import { BRAND_NAME, KERBEROS_SECURITY_URL } from "@/lib/brand";

/** Kerberos Security brand text that opens the Kerberos Security website in a new tab. */
export function BrandLink({ children = BRAND_NAME }: { children?: ReactNode }) {
  return (
    <a
      href={KERBEROS_SECURITY_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="text-inherit no-underline decoration-current underline-offset-4 hover:underline"
    >
      {children}
    </a>
  );
}
