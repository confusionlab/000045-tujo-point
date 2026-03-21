import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from "react";

const REVEAL_DELAY_MS = 5000;
const CAT_IMAGE_PATH = "/tujo.png";
const MEOW_SOUND_PATHS = ["/meow/1.mp3", "/meow/2.mp3", "/meow/3.mp3", "/meow/4.mp3", "/meow/5.mp3"];
const PEEK_EDGES = ["left", "right", "top", "bottom"] as const;

type PeekEdge = (typeof PEEK_EDGES)[number];

type PeekPlacement = {
  edge: PeekEdge;
  left?: string;
  tilt: number;
  top?: string;
};

type PeekPhase = "hidden" | "entering" | "visible" | "exiting";

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function randomPercent(min: number, max: number) {
  return `${randomBetween(min, max).toFixed(2)}%`;
}

function createRandomPlacement(previousEdge: PeekEdge | null): PeekPlacement {
  const edgeChoices =
    previousEdge === null
      ? [...PEEK_EDGES]
      : PEEK_EDGES.filter((edge): edge is PeekEdge => edge !== previousEdge);
  const edge = edgeChoices[Math.floor(Math.random() * edgeChoices.length)] ?? "left";

  return {
    edge,
    left: edge === "top" || edge === "bottom" ? randomPercent(10, 72) : undefined,
    tilt: Number(randomBetween(-8, 8).toFixed(2)),
    top: edge === "left" || edge === "right" ? randomPercent(14, 72) : undefined,
  };
}

export function PeekabooCat() {
  const revealTimerRef = useRef<number | null>(null);
  const previousEdgeRef = useRef<PeekEdge | null>(null);
  const meowPlayersRef = useRef<HTMLAudioElement[]>([]);
  const [placement, setPlacement] = useState<PeekPlacement>(() => createRandomPlacement(null));
  const [phase, setPhase] = useState<PeekPhase>("hidden");

  const clearRevealTimer = useEffectEvent(() => {
    if (revealTimerRef.current === null) {
      return;
    }

    window.clearTimeout(revealTimerRef.current);
    revealTimerRef.current = null;
  });

  const revealCat = useEffectEvent(() => {
    const nextPlacement = createRandomPlacement(previousEdgeRef.current);

    previousEdgeRef.current = nextPlacement.edge;
    setPlacement(nextPlacement);
    setPhase("entering");
  });

  const scheduleReveal = useEffectEvent(() => {
    clearRevealTimer();
    revealTimerRef.current = window.setTimeout(() => {
      revealCat();
    }, REVEAL_DELAY_MS);
  });

  const playRandomMeow = useEffectEvent(() => {
    const meowPlayers = meowPlayersRef.current;

    if (meowPlayers.length === 0) {
      return;
    }

    const meow = meowPlayers[Math.floor(Math.random() * meowPlayers.length)];

    meow.pause();
    meow.currentTime = 0;
    void meow.play().catch(() => {
      const freshMeow = new Audio(meow.src);
      freshMeow.preload = "auto";
      void freshMeow.play().catch(() => {});
    });
  });

  const hideCat = useEffectEvent(() => {
    clearRevealTimer();
    setPhase((currentPhase) => (currentPhase === "hidden" ? currentPhase : "exiting"));
  });

  useEffect(() => {
    meowPlayersRef.current = MEOW_SOUND_PATHS.map((src) => {
      const audio = new Audio(src);

      audio.preload = "auto";
      return audio;
    });

    scheduleReveal();

    return () => {
      clearRevealTimer();
      meowPlayersRef.current.forEach((audio) => {
        audio.pause();
        audio.currentTime = 0;
      });
      meowPlayersRef.current = [];
    };
  }, []);

  if (phase === "hidden") {
    return null;
  }

  const style = {
    ...(placement.left ? { "--peek-left": placement.left } : {}),
    ...(placement.top ? { "--peek-top": placement.top } : {}),
    "--peek-tilt": `${placement.tilt}deg`,
  } as CSSProperties;

  return (
    <button
      aria-label="Tap the peeking Tujo cat"
      className="peekaboo-cat"
      data-edge={placement.edge}
      data-phase={phase}
      onAnimationEnd={(event) => {
        if (event.currentTarget !== event.target) {
          return;
        }

        if (phase === "entering") {
          setPhase("visible");
          return;
        }

        if (phase === "exiting") {
          setPhase("hidden");
          scheduleReveal();
        }
      }}
      onClick={() => {
        playRandomMeow();
        hideCat();
      }}
      style={style}
      type="button"
    >
      <span className="peekaboo-cat__art">
        <span className="peekaboo-cat__bob">
          <img
            alt=""
            className="peekaboo-cat__image"
            draggable="false"
            src={CAT_IMAGE_PATH}
          />
        </span>
      </span>
    </button>
  );
}
