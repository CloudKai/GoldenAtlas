import { useState } from "react";
import { Link } from "react-router";
import { MapPin } from "lucide-react";
import { useAppData } from "../contexts/AppDataContext";
import { AtlasBrand } from "./AtlasBrand";

export function WelcomeScreen() {
  const { startGuest, remote } = useAppData();
  const [startingGuest, setStartingGuest] = useState(false);
  const [guestError, setGuestError] = useState("");

  const tryAsGuest = async () => {
    setStartingGuest(true);
    setGuestError("");
    try {
      await startGuest();
    } catch (reason) {
      setGuestError(reason instanceof Error ? reason.message : "Guest mode couldn’t start. Try again.");
      setStartingGuest(false);
    }
  };

  return (
    <main className="h-full overflow-y-auto md:grid md:grid-cols-[1.12fr_1fr]">
      <figure className="relative h-[31svh] min-h-36 md:sticky md:top-0 md:h-dvh">
        <img src="/kyoto.webp" alt="A lantern-lit street leading to Yasaka Pagoda at dusk" className="absolute inset-0 h-full w-full object-cover" />
        <figcaption className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/75 px-6 pt-12 pb-5 text-sm text-white md:p-10">
          <MapPin size={16} /> Kyoto, Japan
        </figcaption>
      </figure>
      <section className="mx-auto flex w-full max-w-[500px] flex-col justify-center px-6 py-7 sm:px-10 md:py-14">
        <AtlasBrand />
        <h1 className="mt-7 text-[2.6rem] leading-[1.06] font-normal tracking-tight md:mt-14 lg:text-[3.65rem]" style={{ fontFamily: "Georgia, serif" }}>Your private<br/>travel diary</h1>
        <p className="mt-4 mb-7 text-base leading-relaxed text-muted-foreground">Save a photo and a few words each day. Find them later on a globe that turns gold as you travel.</p>
        <Link to="/signup" className="flex min-h-13 items-center justify-center rounded-xl bg-gold font-semibold text-primary-foreground hover:brightness-95">Create account</Link>
        <Link to="/signin" className="mt-3 flex min-h-13 items-center justify-center rounded-xl border border-foreground/30 font-semibold hover:bg-secondary">Sign in</Link>
        <button type="button" className="mt-2 min-h-12 font-semibold underline underline-offset-4 disabled:opacity-60" onClick={tryAsGuest} disabled={startingGuest}>
          {startingGuest ? "Starting…" : "Try as guest"}
        </button>
        {guestError && <p className="text-sm text-destructive" role="alert">{guestError}</p>}
        <p className="mx-auto max-w-xs text-center text-sm leading-5 text-muted-foreground">
          Guest trips stay in this browser and disappear when you leave guest mode.
          {!remote && " Accounts on this site are also stored in this browser."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-x-6 text-sm text-muted-foreground">
          <Link className="py-3 hover:underline" to="/legal/privacy">Privacy policy</Link>
          <Link className="py-3 hover:underline" to="/legal/terms">Terms</Link>
        </div>
      </section>
    </main>
  );
}
