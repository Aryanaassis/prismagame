import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import QuestsPanel from '../QuestsPanel';
import { Quest, PlayerQuest } from '@/lib/types';

// Mock dos componentes UI
jest.mock('../../ui/card', () => ({
  Card: ({ children, className }: any) => <div className={className}>{children}</div>,
  CardHeader: ({ children }: any) => <div>{children}</div>,
  CardTitle: ({ children }: any) => <h3>{children}</h3>,
  CardContent: ({ children }: any) => <div>{children}</div>,
  CardDescription: ({ children }: any) => <p>{children}</p>
}));

jest.mock('../../ui/badge', () => ({
  Badge: ({ children, variant }: any) => <span className={`badge-${variant}`}>{children}</span>
}));

jest.mock('../../ui/progress', () => ({
  Progress: ({ value }: any) => <div data-testid="progress-bar" data-value={value} />
}));

jest.mock('../../ui/button', () => ({
  Button: ({ children, onClick, variant }: any) => (
    <button onClick={onClick} className={`button-${variant}`}>
      {children}
    </button>
  )
}));

// Mock dos componentes UI
jest.mock('../../ui/card', () => ({
  Card: ({ children, className }: any) => <div className={className}>{children}</div>,
  CardHeader: ({ children }: any) => <div>{children}</div>,
  CardTitle: ({ children }: any) => <h3>{children}</h3>,
  CardContent: ({ children }: any) => <div>{children}</div>,
  CardDescription: ({ children }: any) => <p>{children}</p>
}));

jest.mock('../../ui/tabs', () => ({
  Tabs: ({ children, defaultValue, className }: any) => (
    <div className={className} data-default-value={defaultValue}>{children}</div>
  ),
  TabsList: ({ children, className }: any) => <div className={className}>{children}</div>,
  TabsTrigger: ({ children, value }: any) => <button data-value={value}>{children}</button>,
  TabsContent: ({ children, value }: any) => <div data-value={value}>{children}</div>
}));

jest.mock('../../ui/badge', () => ({
  Badge: ({ children, variant }: any) => <span className={`badge-${variant}`}>{children}</span>
}));

jest.mock('../../ui/progress', () => ({
  Progress: ({ value }: any) => <div data-testid="progress-bar" data-value={value} />
}));

jest.mock('../../ui/button', () => ({
  Button: ({ children, onClick, variant, size, className }: any) => (
    <button onClick={onClick} className={`button-${variant} ${className}`} data-size={size}>
      {children}
    </button>
  )
}));

jest.mock('../../ui/scroll-area', () => ({
  ScrollArea: ({ children, className }: any) => <div className={className}>{children}</div>
}));

jest.mock('lucide-react', () => ({
  Check: () => <span data-testid="check-icon" />,
  CheckCircle: () => <span data-testid="check-circle-icon" />
}));

describe('QuestsPanel', () => {
  const mockQuests: Quest[] = [
    {
      id: 'quest-1',
      title: 'Find the Lost Artifact',
      description: 'Search for the ancient artifact in the ruins',
      objectives: [
        { id: 'obj-1', description: 'Find the artifact', type: 'harvest' as const, targetId: 'artifact', quantity: 1 }
      ],
      rewards: { exp: 100, gold: 50 }
    },
    {
      id: 'quest-2',
      title: 'Defeat the Dragon',
      description: 'Slay the dragon terrorizing the village',
      objectives: [
        { id: 'obj-2', description: 'Defeat the dragon', type: 'defeat' as const, targetId: 'dragon', quantity: 1 }
      ],
      rewards: { exp: 500, gold: 200 }
    },
    {
      id: 'quest-3',
      title: 'Gather Herbs',
      description: 'Collect medicinal herbs for the healer',
      objectives: [
        { id: 'obj-3', description: 'Gather herbs', type: 'harvest' as const, targetId: 'herbs', quantity: 5 }
      ],
      rewards: { exp: 50, gold: 25 }
    }
  ];

  const mockPlayerQuests: PlayerQuest[] = [
    {
      questId: 'quest-1',
      status: 'active',
      progress: { 'obj-1': 1 } // Progresso completo para mostrar o botão "Complete Quest"
    },
    {
      questId: 'quest-2',
      status: 'completed',
      progress: { 'obj-2': 1 }
    }
  ];

  const mockOnUpdateQuests = jest.fn();

  beforeEach(() => {
    mockOnUpdateQuests.mockClear();
  });

  it('should render quests panel with title', () => {
    render(
      <QuestsPanel
        quests={mockQuests}
        playerQuests={mockPlayerQuests}
        onUpdateQuests={mockOnUpdateQuests}
      />
    );
    expect(screen.getByText('Quest Journal')).toBeInTheDocument();
  });

  it('should display active quests', () => {
    render(
      <QuestsPanel
        quests={mockQuests}
        playerQuests={mockPlayerQuests}
        onUpdateQuests={mockOnUpdateQuests}
      />
    );
    expect(screen.getByText('Find the Lost Artifact')).toBeInTheDocument();
    expect(screen.getByText('Search for the ancient artifact in the ruins')).toBeInTheDocument();
  });

  it('should display completed quests', () => {
    render(
      <QuestsPanel
        quests={mockQuests}
        playerQuests={mockPlayerQuests}
        onUpdateQuests={mockOnUpdateQuests}
      />
    );
    expect(screen.getByText('Defeat the Dragon')).toBeInTheDocument();
  });

  it('should display available quests', () => {
    render(
      <QuestsPanel
        quests={mockQuests}
        playerQuests={mockPlayerQuests}
        onUpdateQuests={mockOnUpdateQuests}
      />
    );
    expect(screen.getByText('Gather Herbs')).toBeInTheDocument();
  });

  it('should show quest progress bars', () => {
    render(
      <QuestsPanel
        quests={mockQuests}
        playerQuests={mockPlayerQuests}
        onUpdateQuests={mockOnUpdateQuests}
      />
    );
    const progressBars = screen.getAllByTestId('progress-bar');
    expect(progressBars.length).toBeGreaterThan(0);
  });

  it('should handle accept quest button', () => {
    render(
      <QuestsPanel
        quests={mockQuests}
        playerQuests={mockPlayerQuests}
        onUpdateQuests={mockOnUpdateQuests}
      />
    );
    
    const acceptButtons = screen.getAllByText('Accept Quest');
    expect(acceptButtons.length).toBeGreaterThan(0);
    
    fireEvent.click(acceptButtons[0]);
    expect(mockOnUpdateQuests).toHaveBeenCalledWith('accept', 'quest-3');
  });

  it('should handle complete quest button', () => {
    render(
      <QuestsPanel
        quests={mockQuests}
        playerQuests={mockPlayerQuests}
        onUpdateQuests={mockOnUpdateQuests}
      />
    );
    
    const completeButtons = screen.getAllByText('Complete Quest');
    expect(completeButtons.length).toBeGreaterThan(0);
    
    fireEvent.click(completeButtons[0]);
    expect(mockOnUpdateQuests).toHaveBeenCalledWith('complete', 'quest-1');
  });

  it('should show empty state when no quests', () => {
    render(
      <QuestsPanel
        quests={[]}
        playerQuests={[]}
        onUpdateQuests={mockOnUpdateQuests}
      />
    );
    
    expect(screen.getByText('No active quests. Explore the world and talk to people to find quests.')).toBeInTheDocument();
    expect(screen.getByText('No new quests available right now.')).toBeInTheDocument();
    expect(screen.getByText('No quests completed yet.')).toBeInTheDocument();
  });
});