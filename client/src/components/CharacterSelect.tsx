import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useGame } from '@/contexts/GameContext';
import { apiRequest } from '@/lib/queryClient';
import { getUserCharactersList, deleteUserCharacter } from '@/lib/firebase';
import { getUserCharactersListFirestore, deleteUserCharacterFirestore } from '@/lib/firestore-saves';
import type { Character } from '@shared/schema';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { CharacterCreation } from '@/components/CharacterCreation';
import { useLocation } from 'wouter';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface CharacterSelectProps {
  onBack: () => void;
}

export function CharacterSelect({ onBack }: CharacterSelectProps) {
  const { user } = useAuth();
  const { dispatch } = useGame();
  const [, setLocation] = useLocation();
  const [showCreation, setShowCreation] = useState(false);
  const [deleteCharacterId, setDeleteCharacterId] = useState<string | null>(null);
  const [cloudCharacters, setCloudCharacters] = useState<Array<{ id: string; name: string; level: number; class: string }>>([]);
  const [localCharacters, setLocalCharacters] = useState<Array<{ id: string; name: string; level: number; class: string }>>([]);

  // Load cloud characters if user is signed in
  useEffect(() => {
    if (user) {
      const loadCloudCharacters = async () => {
        try {
          let chars = await getUserCharactersListFirestore(user.uid);
          if (!chars || chars.length === 0) {
            chars = await getUserCharactersList(user.uid);
          }
          setCloudCharacters(chars);
        } catch (error) {
          console.error('Error loading cloud characters:', error);
        }
      };
      loadCloudCharacters();
    }
  }, [user]);

  // Load local characters from localStorage
  useEffect(() => {
    const localIds = localStorage.getItem('localCharacterIds');
    if (localIds) {
      try {
        const ids = JSON.parse(localIds) as string[];
        const chars = ids.map(id => {
          const data = localStorage.getItem(`character_${id}`);
          if (data) {
            const char = JSON.parse(data);
            return { id, name: char.name, level: char.level, class: char.class };
          }
          return null;
        }).filter(Boolean) as Array<{ id: string; name: string; level: number; class: string }>;
        setLocalCharacters(chars);
      } catch (error) {
        console.error('Error loading local characters:', error);
      }
    }
  }, []);

  const handleSelectCharacter = (characterId: string) => {
    dispatch({ type: 'SET_CHARACTER_ID', payload: characterId });
    localStorage.setItem('adventureQuestCharacter', characterId);
    setLocation('/game');
  };

  const handleDeleteCharacter = async (characterId: string) => {
    try {
      // Delete from cloud if user is signed in
      if (user) {
        try {
          await deleteUserCharacterFirestore(user.uid, characterId);
        } catch {
          await deleteUserCharacter(user.uid, characterId);
        }
        setCloudCharacters(prev => prev.filter(c => c.id !== characterId));
      } else {
        // Delete from local storage
        const localIds = localStorage.getItem('localCharacterIds');
        if (localIds) {
          const ids = JSON.parse(localIds) as string[];
          const newIds = ids.filter(id => id !== characterId);
          localStorage.setItem('localCharacterIds', JSON.stringify(newIds));
        }
        localStorage.removeItem(`character_${characterId}`);
        setLocalCharacters(prev => prev.filter(c => c.id !== characterId));
      }

      // If this was the active character, clear it
      const activeId = localStorage.getItem('adventureQuestCharacter');
      if (activeId === characterId) {
        localStorage.removeItem('adventureQuestCharacter');
      }
    } catch (error) {
      console.error('Error deleting character:', error);
    }
    setDeleteCharacterId(null);
  };

  const characters = user ? cloudCharacters : localCharacters;

  if (showCreation) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <CharacterCreation />
          <Button
            className="pixel-button pixel-border bg-secondary text-secondary-foreground w-full mt-4 py-2 text-xs"
            onClick={() => setShowCreation(false)}
          >
            ← BACK TO CHARACTER SELECT
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="pixel-border bg-card p-6 max-w-2xl w-full">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <Button
            className="pixel-button pixel-border bg-secondary text-secondary-foreground px-4 py-2 text-xs"
            onClick={onBack}
          >
            ← BACK
          </Button>
          <h2 className="text-xl font-bold text-accent">SELECT CHARACTER</h2>
          <div className="w-20" /> {/* Spacer for centering */}
        </div>

        {/* Storage Info */}
        <div className="mb-4 text-center">
          <Badge variant={user ? 'default' : 'secondary'} className="text-xs">
            {user ? 'Cloud Storage' : 'Local Storage'}
          </Badge>
        </div>

        {/* Character List */}
        <ScrollArea className="h-96 mb-4">
          {characters.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-sm text-muted-foreground mb-2">No characters found</p>
              <p className="text-xs text-muted-foreground">Create your first character to begin!</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-2">
              {characters.map(char => (
                <Card key={char.id} className="pixel-border bg-background p-4 hover:bg-accent/10 transition-colors">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-bold text-accent text-sm">{char.name}</h3>
                      <p className="text-xs text-muted-foreground">Level {char.level} {char.class}</p>
                    </div>
                    <div className="text-2xl">HERO</div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      className="pixel-button pixel-border bg-accent text-accent-foreground flex-1 py-2 text-xs"
                      onClick={() => handleSelectCharacter(char.id)}
                    >
                      PLAY
                    </Button>
                    <Button
                      className="pixel-button pixel-border bg-destructive text-destructive-foreground px-3 py-2 text-xs"
                      onClick={() => setDeleteCharacterId(char.id)}
                    >
                      DELETE
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </ScrollArea>

        {/* Create New Character Button */}
        <Button
          className="pixel-button pixel-border bg-primary text-primary-foreground w-full py-3 text-sm font-bold"
          onClick={() => setShowCreation(true)}
        >
          + CREATE NEW CHARACTER
        </Button>

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={!!deleteCharacterId} onOpenChange={() => setDeleteCharacterId(null)}>
          <AlertDialogContent className="pixel-border bg-card">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Character?</AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. This will permanently delete this character
                {user ? ' from the cloud' : ' from local storage'}.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="pixel-button pixel-border">Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="pixel-button pixel-border bg-destructive text-destructive-foreground"
                onClick={() => deleteCharacterId && handleDeleteCharacter(deleteCharacterId)}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
