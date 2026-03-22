import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { getCardClassName } from "@/components/cardStyles";
import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;
const MOBILE_DIALOG_MEDIA_QUERY = "(max-width: 639px)";
const MOBILE_DIALOG_VIEWPORT_INSET_PX = 12;
const MOBILE_DIALOG_MIN_HEIGHT_PX = 240;
type DialogPlacement = "center" | "top";

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-[rgba(40,33,28,0.45)] backdrop-blur-[6px]",
      className,
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

function useMobileDialogViewportStyle(enabled: boolean) {
  const [style, setStyle] = React.useState<React.CSSProperties>();

  React.useEffect(() => {
    if (typeof window === "undefined" || !enabled) {
      setStyle(undefined);
      return;
    }

    const mediaQuery = window.matchMedia(MOBILE_DIALOG_MEDIA_QUERY);
    const viewport = window.visualViewport;
    if (!viewport) {
      return;
    }

    const updateStyle = () => {
      if (!mediaQuery.matches) {
        setStyle(undefined);
        return;
      }

      const top = Math.max(
        MOBILE_DIALOG_VIEWPORT_INSET_PX,
        viewport.offsetTop + MOBILE_DIALOG_VIEWPORT_INSET_PX,
      );
      const maxHeight = Math.max(
        MOBILE_DIALOG_MIN_HEIGHT_PX,
        viewport.height - MOBILE_DIALOG_VIEWPORT_INSET_PX * 2,
      );

      setStyle({
        maxHeight: `${maxHeight}px`,
        top: `${top}px`,
      });
    };

    updateStyle();
    viewport.addEventListener("resize", updateStyle);
    viewport.addEventListener("scroll", updateStyle);
    window.addEventListener("resize", updateStyle);

    mediaQuery.addEventListener("change", updateStyle);

    return () => {
      viewport.removeEventListener("resize", updateStyle);
      viewport.removeEventListener("scroll", updateStyle);
      window.removeEventListener("resize", updateStyle);
      mediaQuery.removeEventListener("change", updateStyle);
    };
  }, []);

  return style;
}

type DialogContentProps = React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  placement?: DialogPlacement;
};

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(({ className, children, placement = "top", style, ...props }, ref) => {
  const mobileViewportStyle = useMobileDialogViewportStyle(placement === "top");

  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          getCardClassName({ tone: "panel" }),
          "fixed left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-y-auto overscroll-contain p-6 focus:outline-none sm:w-full sm:p-7",
          placement === "center"
            ? "top-1/2 -translate-y-1/2 max-h-[calc(100dvh-1.5rem)]"
            : "top-3 max-h-[calc(100dvh-1.5rem)] sm:top-[14vh] sm:max-h-[calc(100dvh-7rem)]",
          className,
        )}
        style={{ ...style, ...mobileViewportStyle }}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

function DialogHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mb-5", className)} {...props} />;
}

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("font-display text-3xl text-[var(--ink)]", className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
};
