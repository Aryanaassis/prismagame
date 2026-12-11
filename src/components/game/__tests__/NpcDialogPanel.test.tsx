// src/components/game/__tests__/NpcDialogPanel.test.tsx
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import NpcDialogPanel from '../NpcDialogPanel';
import { NPC, PlayerQuest } from '@/lib/types';
import { mockQuests } from '@/lib/data';

// Mock Lucide React icons
jest.mock('lucide-react', () => ({
  UserSquare: () => <span data-testid="user-icon" />,
  X: () => <span data-testid="x-icon" />,
  Check: () => <span data-testid="check-icon" />,
  CheckCircle: () => <span data-testid="check-circle-icon" />,
}));

// Mock the data module
jest.mock('@/lib/data', () => ({
  mockQuests: [
    {
      id: 'quest-1',
      title: 'Test Quest 1',
      description: 'A test quest description',
      rewards: { exp: 100, gold: 50 },
      requirements: { level: 1 }
    },
    {
      id: 'quest-2',
      title: 'Test Quest 2',
      description: 'Another test quest',
      rewards: { exp: 200, gold: 100 },
      requirements: { level: 2 }
    },
    {
      id: 'quest-3',
      title: 'Test Quest 3',
      description: 'Completed quest',
      rewards: { exp: 150, gold: 75 },
      requirements: { level: 1 }
    }
  ]
}));

describe('NpcDialogPanel', () => {
  const mockNpc: NPC = {
    id: 'npc-1',
    name: 'Test NPC',
    description: 'A friendly test NPC',
    questIds: ['quest-1', 'quest-2', 'quest-3'],
    profession: 'Merchant'
  };

  const mockOnAcceptQuest = jest.fn();
  const mockOnClose = jest.fn();

  const defaultProps = {
    npc: mockNpc,
    playerQuests: [],
    onAcceptQuest: mockOnAcceptQuest,
    onCapture: jest.fn(),
    onClose: mockOnClose
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render NPC information', () => {
    render(<NpcDialogPanel {...defaultProps} />);

    expect(screen.getByText('Test NPC')).toBeInTheDocument();
    expect(screen.getByText('A friendly test NPC')).toBeInTheDocument();
    expect(screen.getByText('Available Quests')).toBeInTheDocument();
  });

  it('should show available quests', () => {
    render(<NpcDialogPanel {...defaultProps} />);

    expect(screen.getByText('Test Quest 1')).toBeInTheDocument();
    expect(screen.getByText('A test quest description')).toBeInTheDocument();
    expect(screen.getByText('Rewards: 100 EXP, 50 Gold')).toBeInTheDocument();
    expect(screen.getByText('Test Quest 2')).toBeInTheDocument();
    expect(screen.getByText('Test Quest 3')).toBeInTheDocument();
  });

  it('should call onAcceptQuest when accept button is clicked', () => {
    render(<NpcDialogPanel {...defaultProps} />);

    const acceptButtons = screen.getAllByText('Accept');
    fireEvent.click(acceptButtons[0]);

    expect(mockOnAcceptQuest).toHaveBeenCalledWith('quest-1');
  });

  it('should call onClose when close button is clicked', () => {
    render(<NpcDialogPanel {...defaultProps} />);

    const closeButton = screen.getByRole('button', { name: '' });
    fireEvent.click(closeButton);

    expect(mockOnClose).toHaveBeenCalled();
  });

  it('should show active quests', () => {
    const playerQuests: PlayerQuest[] = [
      { questId: 'quest-1', status: 'active', progress: {} }
    ];

    render(<NpcDialogPanel {...defaultProps} playerQuests={playerQuests} />);

    expect(screen.getByText('Active Quests')).toBeInTheDocument();
    expect(screen.getByText('Test Quest 1')).toBeInTheDocument();
    expect(screen.getByText('You are currently on this quest.')).toBeInTheDocument();
  });

  it('should show completed quests', () => {
    const playerQuests: PlayerQuest[] = [
      { questId: 'quest-3', status: 'completed', progress: {} }
    ];

    render(<NpcDialogPanel {...defaultProps} playerQuests={playerQuests} />);

    expect(screen.getByText('Completed Quests')).toBeInTheDocument();
    expect(screen.getByText('Test Quest 3')).toBeInTheDocument();
  });

  it('should show message when no quests are available', () => {
    const npcWithoutQuests: NPC = {
      ...mockNpc,
      questIds: []
    };

    render(<NpcDialogPanel {...defaultProps} npc={npcWithoutQuests} />);

    expect(screen.getByText('I have no tasks for you right now.')).toBeInTheDocument();
  });

  it('should filter out quests that player already has', () => {
    const playerQuests: PlayerQuest[] = [
      { questId: 'quest-1', status: 'active', progress: {} },
      { questId: 'quest-2', status: 'completed', progress: {} }
    ];

    render(<NpcDialogPanel {...defaultProps} playerQuests={playerQuests} />);

    // Only quest-3 should be available (not active or completed)
    const acceptButtons = screen.getAllByText('Accept');
    expect(acceptButtons).toHaveLength(1);
    
    fireEvent.click(acceptButtons[0]);
    expect(mockOnAcceptQuest).toHaveBeenCalledWith('quest-3');
  });

  it('should not show active quests section when no active quests', () => {
    render(<NpcDialogPanel {...defaultProps} />);

    expect(screen.queryByText('Active Quests')).not.toBeInTheDocument();
  });

  it('should not show completed quests section when no completed quests', () => {
    render(<NpcDialogPanel {...defaultProps} />);

    expect(screen.queryByText('Completed Quests')).not.toBeInTheDocument();
  });
});