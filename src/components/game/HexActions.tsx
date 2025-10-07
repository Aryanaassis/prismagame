// src/components/game/HexActions.tsx
'use client';

import { Button } from '@/components/ui/button';
import { Eye, Move } from 'lucide-react';

interface HexActionsProps {
  onMove: () => void;
  onView: () => void;
}

const HexActions = ({ onMove, onView }: HexActionsProps) => {
  return (
    <div className="flex flex-col gap-2">
      <Button size="sm" onClick={onMove}>
        <Move className="mr-2" /> Move Here
      </Button>
      <Button size="sm" variant="secondary" onClick={onView}>
        <Eye className="mr-2" /> View Region
      </Button>
    </div>
  );
};

export default HexActions;
