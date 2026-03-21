const CHILD_MANIFEST_HREF = "/manifest-child.webmanifest";
const PARENT_MANIFEST_HREF = "/manifest-parent.webmanifest";

type NavigatorWithStandalone = Navigator & {
  standalone?: boolean;
};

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

export function syncPlatformFlags() {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return;
  }

  const navigatorWithStandalone = window.navigator as NavigatorWithStandalone;
  const isIOS =
    /iPad|iPhone|iPod/.test(navigatorWithStandalone.userAgent) ||
    (navigatorWithStandalone.platform === "MacIntel" &&
      navigatorWithStandalone.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    navigatorWithStandalone.standalone === true;

  const root = document.documentElement;

  if (isIOS) {
    root.dataset.platform = "ios";
  } else {
    delete root.dataset.platform;
  }

  root.dataset.displayMode = isStandalone ? "standalone" : "browser";
}
