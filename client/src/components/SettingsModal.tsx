import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { GooglePixelIcon, GithubPixelIcon } from '@/components/PixelIcons';
import { Separator } from '@/components/ui/separator';

interface SettingsModalProps {
  onClose: () => void;
}

export function SettingsModal({ onClose }: SettingsModalProps) {
  const { user, signInGoogle, signInGithub, signInAnonymous, signOut } = useAuth();

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="pixel-border bg-card p-6 max-w-4xl w-full h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-accent text-2xl">SETTINGS</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Manage your account and preferences
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto">
          <div className="space-y-6 mt-4 max-w-2xl mx-auto">{/* Account Section */}
          {/* Account Section */}
          <div>
            <h3 className="text-sm font-bold text-accent mb-2">ACCOUNT</h3>
            {user ? (
              <div className="space-y-3">
                <div className="pixel-border bg-background p-3">
                  <p className="text-xs text-muted-foreground mb-1">Signed in as:</p>
                  <p className="text-sm font-bold">{user.email || user.displayName || 'Anonymous User'}</p>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    Provider: {user.providerData[0]?.providerId || 'anonymous'}
                  </p>
                </div>
                <Button
                  className="pixel-button pixel-border bg-destructive text-destructive-foreground w-full py-2 text-xs"
                  onClick={() => {
                    signOut();
                    onClose();
                  }}
                >
                  SIGN OUT
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground mb-2">
                  Sign in to save your characters to the cloud
                </p>
                <Button
                  className="pixel-button pixel-border bg-primary text-primary-foreground w-full py-2 text-xs flex items-center justify-center gap-2"
                  onClick={() => {
                    signInGoogle();
                    onClose();
                  }}
                >
                  <GooglePixelIcon className="w-4 h-4" />
                  Sign in with Google
                </Button>
                <Button
                  className="pixel-button pixel-border bg-secondary text-secondary-foreground w-full py-2 text-xs flex items-center justify-center gap-2"
                  onClick={() => {
                    signInGithub();
                    onClose();
                  }}
                >
                  <GithubPixelIcon className="w-4 h-4" />
                  Sign in with GitHub
                </Button>
                <Button
                  className="pixel-button pixel-border bg-ui text-foreground w-full py-2 text-xs"
                  onClick={() => {
                    signInAnonymous();
                    onClose();
                  }}
                >
                  Continue as Guest
                </Button>
              </div>
            )}
          </div>

          <Separator />

          {/* Game Info Section */}
          <div>
            <h3 className="text-sm font-bold text-accent mb-2">ABOUT</h3>
            <div className="pixel-border bg-background p-3 space-y-1">
              <p className="text-xs"><strong>Game:</strong> QuestForge</p>
              <p className="text-xs"><strong>Version:</strong> 1.0.0</p>
              <p className="text-xs"><strong>Developer:</strong> InfinityByte Studios</p>
              <p className="text-[10px] text-muted-foreground mt-2">
                A retro-style RPG adventure
              </p>
            </div>
          </div>

          <Separator />

          {/* Storage Info */}
          <div>
            <h3 className="text-sm font-bold text-accent mb-2">STORAGE</h3>
            <div className="pixel-border bg-background p-3">
              <p className="text-xs">
                {user ? (
                  <>
                    <span className="text-accent">Cloud Save:</span> Enabled
                    <br />
                    <span className="text-[10px] text-muted-foreground">
                      Characters saved to Firebase
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-warning">Local Save:</span> Active
                    <br />
                    <span className="text-[10px] text-muted-foreground">
                      Characters saved to browser only
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
        </div>

        <div className="mt-6 flex justify-end border-t border-border pt-4">
          <Button
            className="pixel-button pixel-border bg-accent text-accent-foreground px-8 py-3 text-sm"
            onClick={onClose}
          >
            CLOSE
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
