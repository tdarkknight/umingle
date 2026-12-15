function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.3 6.6 2.3 12s4.3 9.8 9.7 9.8c5.6 0 9.3-3.9 9.3-9.5 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}

/** Plain GET form so the invite code (if any) travels to the OAuth start route. */
export function GoogleSignIn({ inviteOnly, label }: { inviteOnly: boolean; label: string }) {
  return (
    <form action="/api/auth/google" method="get" className="space-y-2">
      {inviteOnly ? (
        <input
          name="invite"
          placeholder="Invite code (new accounts)"
          aria-label="Invite code for Google sign-up"
          className="h-10 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-sm placeholder:text-muted/70 focus:border-primary focus:outline-none"
          maxLength={64}
          autoComplete="off"
        />
      ) : null}
      <button
        type="submit"
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] text-sm font-semibold hover:bg-border/60"
      >
        <GoogleIcon />
        {label}
      </button>
    </form>
  );
}

export function Divider({ text = "or" }: { text?: string }) {
  return (
    <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wider text-muted">
      <span className="h-px flex-1 bg-border" />
      {text}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
