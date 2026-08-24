/**
 * Full-screen loading state, shown while the session is being restored.
 *
 * The ring and the piece are layers of one fixed-size square, so they stay
 * concentric — the previous version sized the ring independently of the glyph
 * and the two never lined up.
 */
export function LoadingScreen() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-dvh flex-col items-center justify-center gap-7 bg-[#0f1419] px-6"
    >
      <div className="relative grid size-24 place-items-center">
        <div
          aria-hidden
          className="absolute -inset-8 rounded-full bg-[#e2b96f]/[0.07] blur-2xl"
        />

        {/* Full circle underneath, so the sweep reads as motion along a track
            rather than as a broken ring. */}
        <div
          aria-hidden
          className="absolute inset-0 rounded-full border border-[#e2b96f]/15 motion-reduce:border-[#e2b96f]/40"
        />

        <div
          aria-hidden
          className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-[#e2b96f] [animation-duration:1.6s] motion-reduce:hidden"
        />

        <span className="relative text-[2.8rem] leading-none text-[#f2f4f8] select-none">
          ♟
        </span>
      </div>

      <p className="text-[0.7rem] font-medium tracking-[0.34em] text-[#8b9bb8] uppercase">
        Loading
      </p>
    </div>
  );
}

export default LoadingScreen;
