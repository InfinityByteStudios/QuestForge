import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { GooglePixelIcon, GithubPixelIcon } from '@/components/PixelIcons';
import type { SocialProvider } from '@/contexts/AuthContext';

/** Email + password sign-in and sign-up. The game requires an account so progress is saved to it. */
export function AuthForm() {
  const { signIn, signUp, signInWithProvider } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

  return (
    <form onSubmit={submit} className="space-y-4" data-testid="auth-form">
      <div className="space-y-2">
        <Button
          type="button"
          disabled={busy || redirecting !== null}
          onClick={() => social('google')}
          className="pixel-button pixel-border bg-white text-black hover:bg-white/90 w-full py-3 text-xs flex items-center justify-center gap-3"
          data-testid="button-google"
        >
          <GooglePixelIcon size={24} />
          {redirecting === 'google' ? 'OPENING GOOGLE...' : 'CONTINUE WITH GOOGLE'}
        </Button>
        <Button
          type="button"
          disabled={busy || redirecting !== null}
          onClick={() => social('github')}
          className="pixel-button pixel-border bg-[#161b22] text-white hover:bg-[#21262d] w-full py-3 text-xs flex items-center justify-center gap-3"
          data-testid="button-github"
        >
          <GithubPixelIcon size={24} />
          {redirecting === 'github' ? 'OPENING GITHUB...' : 'CONTINUE WITH GITHUB'}
        </Button>
      </div>

      <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
        <div className="h-px flex-1 bg-border" />
        OR USE EMAIL
        <div className="h-px flex-1 bg-border" />
      </div>

      <div className="flex gap-1">
        {(['signup', 'signin'] as const).map(m => (
          <Button
            key={m}
            type="button"
            className={`pixel-button pixel-border flex-1 py-2 text-xs ${
              mode === m ? 'bg-accent text-accent-foreground' : 'bg-primary text-primary-foreground'
            }`}
            onClick={() => { setMode(m); setError(''); }}
            data-testid={`tab-${m}`}
          >
            {m === 'signup' ? 'CREATE ACCOUNT' : 'SIGN IN'}
          </Button>
        ))}
      </div>

      {mode === 'signup' && (
        <div>
          <Label htmlFor="auth-name" className="block text-xs mb-2">NAME</Label>
          <Input id="auth-name" value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={40} />
        </div>
      )}
      <div>
        <Label htmlFor="auth-email" className="block text-xs mb-2">EMAIL</Label>
        <Input id="auth-email" type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" />
      </div>
      <div>
        <Label htmlFor="auth-password" className="block text-xs mb-2">PASSWORD</Label>
        <Input
          id="auth-password" type="password" required minLength={mode === 'signup' ? 8 : undefined}
          value={password} onChange={e => setPassword(e.target.value)}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
        />
      </div>

      {error && <p className="text-xs text-destructive" role="alert" data-testid="auth-error">{error}</p>}

      <Button
        type="submit" disabled={busy || !email || !password}
        className="pixel-button pixel-border bg-accent text-accent-foreground w-full py-4 text-sm font-bold"
        data-testid="button-auth-submit"
      >
        {busy ? 'PLEASE WAIT...' : mode === 'signup' ? 'CREATE ACCOUNT & PLAY' : 'SIGN IN'}
      </Button>
      <p className="text-[10px] text-muted-foreground text-center">
        Your characters are saved to your account, so you can play on any device.
      </p>
    </form>
  );
}
