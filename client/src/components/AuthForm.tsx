import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { GooglePixelIcon, GithubPixelIcon } from '@/components/PixelIcons';
import type { SocialProvider } from '@/contexts/AuthContext';

/** Email + password sign-in and sign-up. The game requires an account so progress is saved to it. */
export function AuthForm() {
  const { signIn, signUp, signInWithProvider } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [redirecting, setRedirecting] = useState<SocialProvider | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'signup' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    const result = mode === 'signup'
      ? await signUp(name.trim() || email.split('@')[0], email.trim(), password)
      : await signIn(email.trim(), password);
    setBusy(false);
    if (result.error) setError(result.error);
  };

  const social = async (provider: SocialProvider) => {
    setError('');
    setRedirecting(provider);
    const result = await signInWithProvider(provider);
    // On success the browser navigates away; we only get here if it could not start.
    if (result.error) {
      setError(result.error);
      setRedirecting(null);
    }
  };

  const locked = busy || redirecting !== null;

  return (
    <form onSubmit={submit} className="space-y-5" data-testid="auth-form">
      <div className="text-center space-y-2">
        <h2 className="text-accent text-sm qf-title-text">
          {mode === 'signup' ? 'BEGIN YOUR QUEST' : 'WELCOME BACK'}
        </h2>
        <p className="text-[9px] text-white/55 leading-relaxed">
          {mode === 'signup'
            ? 'Create a free account to save your heroes.'
            : 'Sign in to pick up where you left off.'}
        </p>
      </div>

      {/* Mode toggle */}
      <div className="grid grid-cols-2 border-[3px] border-[#5a3a1c] bg-black/40" role="tablist">
        {(['signin', 'signup'] as const).map(m => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            className={`py-2.5 text-[10px] transition-colors ${
              mode === m ? 'bg-accent text-black' : 'text-white/70 hover:text-white hover:bg-white/10'
            }`}
            onClick={() => { setMode(m); setError(''); }}
            data-testid={`tab-${m}`}
          >
            {m === 'signup' ? 'CREATE ACCOUNT' : 'SIGN IN'}
          </button>
        ))}
      </div>

      {/* Fields */}
      <div className="space-y-4">
        {mode === 'signup' && (
          <div>
            <label htmlFor="auth-name" className="block text-[10px] text-white/70 mb-1.5">HERO NAME</label>
            <input
              id="auth-name" className="qf-input" value={name} onChange={e => setName(e.target.value)}
              autoComplete="name" maxLength={40} placeholder="What should we call you?"
            />
          </div>
        )}
        <div>
          <label htmlFor="auth-email" className="block text-[10px] text-white/70 mb-1.5">EMAIL</label>
          <input
            id="auth-email" type="email" required className="qf-input" value={email}
            onChange={e => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com"
          />
        </div>
        <div>
          <label htmlFor="auth-password" className="block text-[10px] text-white/70 mb-1.5">PASSWORD</label>
          <div className="relative">
            <input
              id="auth-password" type={showPassword ? 'text' : 'password'} required
              minLength={mode === 'signup' ? 8 : undefined} className="qf-input pr-16"
              value={password} onChange={e => setPassword(e.target.value)}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
            />
            <button
              type="button"
              onClick={() => setShowPassword(s => !s)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-white/60 hover:text-accent px-1"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              data-testid="button-toggle-password"
            >
              {showPassword ? 'HIDE' : 'SHOW'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <p
          className="text-[10px] leading-relaxed text-white bg-destructive/80 border-2 border-destructive px-3 py-2"
          role="alert" data-testid="auth-error"
        >
          ⚠ {error}
        </p>
      )}

      <Button
        type="submit" disabled={locked || !email || !password}
        className="pixel-button pixel-border bg-accent text-accent-foreground hover:bg-accent/90 w-full py-5 text-xs font-bold"
        data-testid="button-auth-submit"
      >
        {busy ? 'PLEASE WAIT...' : mode === 'signup' ? 'CREATE ACCOUNT & PLAY' : 'SIGN IN'}
      </Button>

      <div className="flex items-center gap-3 text-[9px] text-white/45">
        <div className="h-[3px] flex-1 bg-[#5a3a1c]" />
        OR
        <div className="h-[3px] flex-1 bg-[#5a3a1c]" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Button
          type="button" disabled={locked} onClick={() => social('google')}
          className="pixel-button pixel-border bg-white text-black hover:bg-white/90 py-3 text-[10px] flex items-center justify-center gap-2"
          data-testid="button-google"
        >
          <GooglePixelIcon size={20} />
          {redirecting === 'google' ? 'OPENING...' : 'GOOGLE'}
        </Button>
        <Button
          type="button" disabled={locked} onClick={() => social('github')}
          className="pixel-button pixel-border bg-[#161b22] text-white hover:bg-[#21262d] py-3 text-[10px] flex items-center justify-center gap-2"
          data-testid="button-github"
        >
          <GithubPixelIcon size={20} />
          {redirecting === 'github' ? 'OPENING...' : 'GITHUB'}
        </Button>
      </div>

      <p className="text-[9px] text-white/40 text-center leading-relaxed">
        Your characters live in your account, so you can play on any device.
      </p>
    </form>
  );
}
