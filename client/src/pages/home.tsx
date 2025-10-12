import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { CharacterSelect } from '@/components/CharacterSelect';
import { SettingsModal } from '@/components/SettingsModal';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { GooglePixelIcon, GithubPixelIcon } from '@/components/PixelIcons';

export default function HomePage() {
  const { user, signInGoogle, signInGithub, signInAnonymous, signOut } = useAuth();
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
            src="/.netlify/images?url=/assets/QuestForge%20Logo.png&w=192&h=192&fit=contain" 
            alt="QuestForge" 
            className="w-48 h-48 mx-auto object-contain"
          />
        </div>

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

        {/* Minimal Auth Status */}
        <div className="text-center">
          {user ? (
            <button
              className="text-xs text-muted-foreground hover:text-foreground transition-colors underline"
              onClick={() => signOut()}
            >
              Sign Out
            </button>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="text-xs text-muted-foreground hover:text-foreground transition-colors underline">
                  Sign In
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center" className="min-w-[200px]">
                <DropdownMenuItem onClick={() => signInGoogle()} className="flex items-center gap-2">
                  <GooglePixelIcon />
                  <span>Google</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => signInGithub()} className="flex items-center gap-2">
                  <GithubPixelIcon />
                  <span>GitHub</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => signInAnonymous()}>
                  <span>Guest</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {/* Modals */}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </div>
  );
}
