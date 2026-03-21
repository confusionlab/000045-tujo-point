const CHILD_MANIFEST_HREF = "/manifest-child.webmanifest";
const PARENT_MANIFEST_HREF = "/manifest-parent.webmanifest";

function getManifestHref(pathname: string) {
  return pathname.startsWith("/parent") || pathname.startsWith("/admin")
    ? PARENT_MANIFEST_HREF
    : CHILD_MANIFEST_HREF;
}

export function syncRouteManifest(pathname: string) {
  if (typeof document === "undefined") {
    return;
  }

  const manifestHref = getManifestHref(pathname);
  const existingLink = document.head.querySelector<HTMLLinkElement>(
    'link[rel="manifest"]',
  );
  const manifestLink = existingLink ?? document.createElement("link");

  manifestLink.rel = "manifest";
  manifestLink.id = "app-manifest";

  if (!existingLink) {
    document.head.appendChild(manifestLink);
  }

  if (manifestLink.getAttribute("href") !== manifestHref) {
    manifestLink.setAttribute("href", manifestHref);
  }
}
