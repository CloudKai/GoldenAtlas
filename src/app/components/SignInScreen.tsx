import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Globe2, ShieldCheck } from "lucide-react";
import { useAppData } from "../contexts/AppDataContext";

export function SignInScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn, remote, requestPasswordReset } = useAppData();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const destination = (location.state as { from?: string } | null)?.from ?? "/app/map";

  const handleSignIn = async () => {
    if (!email || !password) return setError("Enter your email and password to continue.");
    if (!email.includes("@")) return setError("Enter a valid email address.");
    setLoading(true);
    setError("");
    try { await signIn(email, password); navigate(destination, { replace: true }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Sign in failed."); }
    finally { setLoading(false); }
  };

  const sendReset = async () => {
    if (!email.includes("@")) return setError("Enter the email address linked to your account.");
    if (!remote) return setError("Email reset links become available after the hosted authentication service is connected. If you are signed in, change your password from Profile.");
    setLoading(true);
    setError("");
    try { await requestPasswordReset(email); setResetSent(true); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The reset email could not be sent."); }
    finally { setLoading(false); }
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-background">
      <div className="relative h-[31%] min-h-[210px] flex-shrink-0 overflow-hidden">
        <img src="https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=900&q=82&auto=format&fit=crop" alt="Quiet mountain lake" className="h-full w-full object-cover" />
        <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, rgba(0,0,0,.18), rgba(0,0,0,.56))" }} />
        <button type="button" onClick={() => resetMode ? setResetMode(false) : navigate(-1)} className="absolute left-4 top-12 flex h-11 w-11 items-center justify-center rounded-full text-white" style={{ background: "rgba(0,0,0,.32)", backdropFilter: "blur(8px)" }} aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <div className="absolute bottom-5 left-6 right-6 text-white">
          <div className="mb-2 flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl" style={{ background: "var(--gold)", color: "#1A1814" }}><Globe2 size={17} /></span><span className="text-xs font-semibold tracking-[0.18em]">GOLDEN ATLAS</span></div>
          <h1 style={{ fontSize: "29px", fontWeight: 650, letterSpacing: "-0.035em" }}>{resetMode ? "Reset your password" : "Welcome back"}</h1>
          <p className="mt-1 text-white/75" style={{ fontSize: "13px" }}>{resetMode ? "We’ll send a secure reset link." : "Your private world is waiting."}</p>
        </div>
      </div>

      <main className="relative -mt-3 flex-1 overflow-y-auto rounded-t-3xl px-6 pb-7 pt-6" style={{ background: "var(--background)" }}>
        {resetSent ? (
          <div className="flex h-full flex-col items-center justify-center pb-12 text-center">
            <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full" style={{ background: "var(--gold-light)" }}><CheckCircle2 size={26} color="var(--gold)" /></span>
            <h2 style={{ color: "var(--foreground)", fontSize: "21px", fontWeight: 600 }}>Check your inbox</h2>
            <p className="mb-6 mt-2 max-w-[280px]" style={{ color: "var(--muted-foreground)", fontSize: "14px", lineHeight: 1.55 }}>If an account exists for {email}, a password reset link is on its way.</p>
            <button type="button" onClick={() => { setResetMode(false); setResetSent(false); }} className="h-12 w-full rounded-xl font-semibold" style={{ background: "var(--gold)", color: "#1A1814" }}>Back to sign in</button>
          </div>
        ) : (
          <>
            {error && <div className="mb-4 flex items-center gap-2 rounded-xl p-3" style={{ background: "rgba(226,85,85,.1)", color: "#E25555" }} role="alert"><AlertCircle size={16} /><span style={{ fontSize: "13px" }}>{error}</span></div>}
            <form className="space-y-3.5" onSubmit={(event) => { event.preventDefault(); resetMode ? sendReset() : handleSignIn(); }}>
              <label className="block"><span className="mb-1.5 block" style={{ color: "var(--muted-foreground)", fontSize: "12px", fontWeight: 600 }}>Email</span><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="h-12 w-full rounded-xl px-4 outline-none focus:ring-2" style={{ background: "var(--input-background)", color: "var(--foreground)", border: "1px solid var(--border)", "--tw-ring-color": "var(--gold)" } as React.CSSProperties} /></label>
              {!resetMode && <label className="block"><span className="mb-1.5 block" style={{ color: "var(--muted-foreground)", fontSize: "12px", fontWeight: 600 }}>Password</span><span className="relative block"><input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} onKeyDown={(event) => event.key === "Enter" && handleSignIn()} placeholder="Your password" className="h-12 w-full rounded-xl px-4 pr-12 outline-none focus:ring-2" style={{ background: "var(--input-background)", color: "var(--foreground)", border: "1px solid var(--border)", "--tw-ring-color": "var(--gold)" } as React.CSSProperties} /><button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1" style={{ color: "var(--muted-foreground)" }} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>}
            {!resetMode && <button type="button" onClick={() => { setResetMode(true); setError(""); }} className="mt-2 block w-full text-right" style={{ color: "var(--gold)", fontSize: "12px", fontWeight: 600 }}>Forgot password?</button>}
            <button type="submit" disabled={loading} className="mt-5 flex h-13 w-full items-center justify-center rounded-xl font-semibold disabled:opacity-60" style={{ height: "52px", background: "var(--gold)", color: "#1A1814" }}>{loading ? (resetMode ? "Sending…" : "Signing in…") : resetMode ? "Send reset link" : "Sign in"}</button>
            </form>

            {!resetMode && <>
              <p className="mt-5 text-center" style={{ color: "var(--muted-foreground)", fontSize: "13px" }}>New to Golden Atlas? <button type="button" onClick={() => navigate("/signup")} style={{ color: "var(--gold)", fontWeight: 600 }}>Create account</button></p>
              {!remote && <button type="button" onClick={() => navigate("/admin-login")} className="mx-auto mt-3 flex min-h-11 items-center justify-center gap-2 px-4 text-xs font-semibold" style={{ color: "var(--muted-foreground)" }}><ShieldCheck size={15} />Admin access</button>}
            </>}
          </>
        )}
      </main>
    </div>
  );
}
