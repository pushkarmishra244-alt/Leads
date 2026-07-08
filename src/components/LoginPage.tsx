import { useState, useEffect } from "react";
import { Sparkles, Shield, AlertCircle, ArrowRight, Lock, Mail, Users } from "lucide-react";
import { motion } from "motion/react";

interface LoginPageProps {
  onLoginSuccess: (token: string, email: string) => void;
}

export default function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isGoogleConfigured, setIsGoogleConfigured] = useState(false);
  const [allowedEmails, setAllowedEmails] = useState<string[]>([]);

  useEffect(() => {
    // Fetch auth configuration to see if real Google OAuth is set up
    fetch("/api/auth/config")
      .then((res) => {
        if (!res.ok) throw new Error("Config fetch failed");
        return res.json();
      })
      .then((data) => {
        setIsGoogleConfigured(data.isGoogleConfigured);
        setAllowedEmails(data.allowedEmails || []);
      })
      .catch((err) => {
        console.error("Failed to fetch auth configuration:", err);
      });
  }, []);

  useEffect(() => {
    // Listen for the OAUTH_AUTH_SUCCESS/FAILURE messages from the popup window
    const handleOAuthMessage = (event: MessageEvent) => {
      const origin = event.origin;
      if (!origin.endsWith(".run.app") && !origin.includes("localhost")) {
        return;
      }

      const data = event.data;
      if (!data) return;

      if (data.type === "OAUTH_AUTH_SUCCESS") {
        setLoading(false);
        setError(null);
        if (data.token && data.user?.email) {
          onLoginSuccess(data.token, data.user.email);
        }
      } else if (data.type === "OAUTH_AUTH_FAILURE") {
        setLoading(false);
        setError(data.message || "Authentication rejected or access denied.");
      }
    };

    window.addEventListener("message", handleOAuthMessage);
    return () => {
      window.removeEventListener("message", handleOAuthMessage);
    };
  }, [onLoginSuccess]);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);

    try {
      let authUrl = "/auth/simulated";

      if (isGoogleConfigured) {
        const redirectUri = `${window.location.origin}/auth/callback`;
        const res = await fetch(`/api/auth/google/url?redirect_uri=${encodeURIComponent(redirectUri)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.url) {
            authUrl = data.url;
          }
        }
      }

      // Open OAuth provider directly in popup window
      const width = 500;
      const height = 650;
      const left = window.screen.width / 2 - width / 2;
      const top = window.screen.height / 2 - height / 2;

      const popup = window.open(
        authUrl,
        "Google_OAuth_Sign_In",
        `width=${width},height=${height},top=${top},left=${left},status=no,resizable=yes`
      );

      if (!popup) {
        setLoading(false);
        setError("Popup was blocked by your browser. Please allow popups for this site to complete authentication.");
      }
    } catch (err: any) {
      setLoading(false);
      setError(err.message || "Failed to initiate OAuth login flow.");
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-950 flex flex-col justify-between relative overflow-hidden font-sans text-slate-100" id="login-container">
      {/* Abstract Background Accents */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full bg-blue-600/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[45%] h-[45%] rounded-full bg-indigo-500/10 blur-[120px] pointer-events-none" />

      {/* Main Center Block */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 z-10">
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl relative"
          id="login-card"
        >
          {/* Logo Heading */}
          <div className="text-center mb-8">
            <div className="inline-flex h-12 w-12 rounded-xl bg-blue-600 items-center justify-center text-white mb-4 shadow-lg shadow-blue-500/25">
              <Sparkles className="h-6 w-6 text-white fill-blue-300/30 animate-pulse" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">OutboundAI</h1>
            <p className="text-xs text-slate-400 mt-1 uppercase tracking-widest font-semibold">Enterprise Lead Prospecting Suite</p>
          </div>

          {/* Intro description */}
          <div className="space-y-4 mb-6">
            <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 text-xs text-slate-300 space-y-2 leading-relaxed">
              <div className="flex items-center gap-2 text-blue-400 font-bold mb-1">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>Protected Workspace Session</span>
              </div>
              <p>This workspace is restricted to authorized specialists. Please authenticate via your Google Account to unlock CRM, campaigns, and lead mining engines.</p>
            </div>

            {/* Allowed accounts box */}
            <div className="bg-slate-950/60 border border-slate-800/50 rounded-xl p-4">
              <div className="flex items-center gap-2 text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-2.5">
                <Users className="h-3.5 w-3.5 text-slate-500" />
                <span>Permitted Specialists Only</span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-300">
                <div className="flex items-center gap-2 py-1 px-2 rounded bg-slate-900 border border-slate-800/40">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span className="font-semibold text-slate-200">Pushkar Mishra</span>
                </div>
                <div className="flex items-center gap-2 py-1 px-2 rounded bg-slate-900 border border-slate-800/40">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span className="font-semibold text-slate-200">Ravi Kumar</span>
                </div>
              </div>
            </div>
          </div>

          {/* Error notice */}
          {error && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-rose-500/10 border border-rose-500/20 text-rose-300 p-3.5 rounded-xl text-xs mb-6 flex items-start gap-2.5"
            >
              <AlertCircle className="h-4.5 w-4.5 shrink-0 text-rose-400 mt-0.5" />
              <div className="flex-1">
                <span className="font-bold block mb-0.5">Authorization Failed</span>
                <span className="leading-relaxed block">{error}</span>
              </div>
            </motion.div>
          )}

          {/* Action buttons */}
          <div className="space-y-3">
            <button
              onClick={handleSignIn}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 bg-white hover:bg-slate-100 text-slate-950 font-semibold py-3 px-4 rounded-xl text-sm transition-all active:scale-95 disabled:opacity-50 cursor-pointer shadow-lg shadow-white/5"
              id="btn-google-sign-in"
            >
              {loading ? (
                <>
                  <div className="h-4 w-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                  <span>Contacting Google...</span>
                </>
              ) : (
                <>
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
                  </svg>
                  <span>Authenticate with Google OAuth</span>
                </>
              )}
            </button>
            
            <div className="text-center">
              <span className="text-[10px] text-slate-500 font-medium">
                {isGoogleConfigured 
                  ? "🔒 Live production OAuth handshake configured" 
                  : "💡 Sandbox Simulation Active. Perfect for testing."}
              </span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Footer copyright */}
      <footer className="text-center py-6 text-slate-600 text-xs border-t border-slate-900 shrink-0">
        <p>© {new Date().getFullYear()} OutboundAI Technologies Inc. All rights reserved.</p>
      </footer>
    </div>
  );
}
