import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { CharacterSelect } from '@/components/CharacterSelect';
import { SettingsModal } from '@/components/SettingsModal';
import { AuthForm } from '@/components/AuthForm';
import { TitleScene } from '@/components/TitleScene';

const FEATURES = [
  { icon: '🗺️', label: '4 REGIONS' },
  { icon: '⚔️', label: '4 CLASSES' },
  { icon: '☁️', label: 'CLOUD SAVES' },
];

export default function HomePage() {
  const { user, loading, signOut } = useAuth();
  const [showCharacterSelect, setShowCharacterSelect] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  if (showCharacterSelect) {
    return (
      <TitleScene>
        <CharacterSelect onBack={() => setShowCharacterSelect(false)} />
      </TitleScene>
    );
  }

  const firstName = user?.name?.split(' ')[0] || user?.email?.split('@')[0] || 'Adventurer';

  return (
    <TitleScene>
      <div className="min-h-screen flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-md space-y-6">
          {/* Logo */}
          <header className="text-center qf-rise">
            <div className="relative inline-block">
              <div
                className="qf-glow absolute inset-0 -z-10 blur-2xl rounded-full"
                style={{ background: 'radial-gradient(circle, rgba(255,215,0,0.45), rgba(255,215,0,0) 70%)' }}
                aria-hidden
              />
              <img
                src="/questforge-logo.png"
                alt="QuestForge"
                className="qf-float w-60 h-40 sm:w-72 sm:h-48 mx-auto object-contain drop-shadow-[0_6px_0_rgba(0,0,0,0.5)]"
              />
            </div>
            <p className="qf-title-text text-accent text-[10px] sm:text-xs mt-2 tracking-wider">
              FORGE YOUR LEGEND
            </p>
          </header>

          {loading ? (
            <p className="text-center text-xs text-white/70 qf-blink">LOADING...</p>
          ) : !user ? (
            <section className="qf-panel p-5 sm:p-6 qf-rise" style={{ animationDelay: '0.1s' }}>
              <AuthForm />
            </section>
          ) : (
            <section className="qf-panel p-5 sm:p-6 space-y-5 qf-rise" style={{ animationDelay: '0.1s' }}>
              <div className="text-center space-y-1">
                <p className="text-[10px] text-white/60">WELCOME BACK,</p>
                <p className="text-sm text-accent qf-title-text break-words" data-testid="text-welcome">
                  {firstName.toUpperCase()}
                </p>
              </div>

              <Button
                className="pixel-button pixel-border bg-accent text-accent-foreground w-full py-7 text-xl font-bold hover:bg-accent/90"
                onClick={() => setShowCharacterSelect(true)}
                data-testid="button-play"
              >
                <span className="qf-blink mr-3" aria-hidden>▶</span>PLAY
              </Button>

              <Button
                className="pixel-button pixel-border bg-secondary text-secondary-foreground w-full py-4 text-xs hover:bg-secondary/80"
                onClick={() => setShowSettings(true)}
                data-testid="button-settings"
              >
                ⚙ SETTINGS
              </Button>

              <div className="text-center pt-1 space-y-1">
                <p className="text-[9px] text-white/45 break-all" data-testid="text-signed-in">
                  Signed in as {user.email}
                </p>
                <button
                  className="text-[10px] text-white/60 hover:text-accent transition-colors underline underline-offset-4"
                  onClick={() => signOut()}
                  data-testid="button-sign-out"
                >
                  Sign Out
                </button>
              </div>
            </section>
          )}

          {/* Feature chips */}
          <ul className="flex flex-wrap justify-center gap-2 qf-rise" style={{ animationDelay: '0.2s' }}>
            {FEATURES.map(f => (
              <li
                key={f.label}
                className="text-[9px] text-white/85 bg-black/45 border-2 border-white/15 px-2.5 py-1.5 flex items-center gap-1.5"
              >
                <span aria-hidden>{f.icon}</span>{f.label}
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-8 text-[8px] text-white/40 text-center">
          WASD / ARROWS TO WALK · TOUCH AN ENEMY TO FIGHT
        </p>

        <img
          src="/glitchrealm-badge.svg" width={300} height={56} alt="Affiliated with GlitchRealm"
          className="mt-6 mx-auto max-w-full h-auto" data-testid="badge-glitchrealm"
        />
      </div>

      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </TitleScene>
  );
}
