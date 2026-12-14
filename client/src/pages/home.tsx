import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { CharacterSelect } from '@/components/CharacterSelect';
import { SettingsModal } from '@/components/SettingsModal';
import { AuthForm } from '@/components/AuthForm';

export default function HomePage() {
  const { user, loading, signOut } = useAuth();
  const [showCharacterSelect, setShowCharacterSelect] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  if (showCharacterSelect) {
    return <CharacterSelect onBack={() => setShowCharacterSelect(false)} />;
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-sm w-full space-y-8">
        {/* Logo */}
        <div className="text-center">
          <img 
            src="/questforge-logo.png" 
            alt="QuestForge" 
            className="w-64 h-48 mx-auto object-contain"
          />
        </div>

        {loading ? (
          <p className="text-center text-xs text-muted-foreground">Loading...</p>
        ) : !user ? (
          <div className="pixel-border bg-card p-4">
            <AuthForm />
          </div>
        ) : (
          <>
            {/* Main Menu Buttons */}
            <div className="space-y-4">
              <Button
                className="pixel-button pixel-border bg-accent text-accent-foreground w-full py-6 text-xl font-bold hover:bg-accent/90"
                onClick={() => setShowCharacterSelect(true)}
              >
                PLAY
              </Button>

              <Button
                className="pixel-button pixel-border bg-secondary/50 text-secondary-foreground w-full py-3 text-sm hover:bg-secondary/70"
                onClick={() => setShowSettings(true)}
              >
                SETTINGS
              </Button>
            </div>

            <div className="text-center space-y-1">
              <p className="text-[10px] text-muted-foreground" data-testid="text-signed-in">
                Signed in as {user.email}
              </p>
              <button
                className="text-xs text-muted-foreground hover:text-foreground transition-colors underline"
                onClick={() => signOut()}
              >
                Sign Out
              </button>
            </div>
          </>
        )}
      </div>

      {/* Modals */}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </div>
  );
}
