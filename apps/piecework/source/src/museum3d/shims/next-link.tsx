// Stands in for next/link: the museum code came from a Next.js app.
import type { AnchorHTMLAttributes, ReactNode } from "react";
export default function Link({ href, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children?: ReactNode; prefetch?: boolean }) {
  delete (rest as { prefetch?: boolean }).prefetch;
  return <a href={href} {...rest}>{children}</a>;
}
