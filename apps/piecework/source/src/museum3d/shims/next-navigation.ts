// Stands in for next/navigation: the museum code came from a Next.js app.
export function useRouter() {
  return {
    push: (href: string) => window.location.assign(href),
    replace: (href: string) => window.location.replace(href),
    prefetch: (_href: string) => {},
    back: () => window.history.back(),
  };
}
export function usePathname() {
  return window.location.pathname;
}
