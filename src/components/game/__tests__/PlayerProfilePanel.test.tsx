// src/components/game/__tests__/PlayerProfilePanel.test.tsx
import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import PlayerProfilePanel from '../PlayerProfilePanel';
import { PlayerContext } from '@/contexts/PlayerContext';
import { Player, Item, Faction } from '@/lib/types';

// Mock Next.js Image component
jest.mock('next/image', () => {
  return function MockImage({ src, alt, ...props }: any) {
    return <img src={src} alt={alt} {...props} data-testid="player-avatar" />;
  };
});

// Mock Lucide React icons
jest.mock('lucide-react', () => ({
  Shield: () => <span data-testid="shield-icon" />,
  Coins: () => <span data-testid="coins-icon" />,
}));

// Mock next/link
jest.mock('next/link', () => {
  return function MockLink({ children, href, ...props }: any) {
    return <a href={href} {...props}>{children}</a>;
  };
});

// Mock the PlayerContext with a simpler approach
jest.mock('@/contexts/PlayerContext', () => ({
  PlayerContext: {
    Provider: ({ children, value }: any) => children,
    Consumer: ({ children }: any) => children({}),
  },
  usePlayer: () => ({
    factions: [
      {
        id: 'faction-1',
        name: 'Test Faction',
        tag: 'TEST',
        leaderId: 'player-1',
        treasury: 1000,
        lastMaintenanceCheck: null
      }
    ],
    items: [
      {
        id: 'player-avatar',
        name: 'Player Avatar',
        description: 'Player character avatar',
        imageUrl: '/avatar.png',
        aiHint: 'player character',
        type: 'cosmetic'
      }
    ]
  })
}));

describe('PlayerProfilePanel', () => {
  const mockPlayer: Player = {
    id: 'player-1',
    name: 'Test Player',
    level: 5,
    attributePoints: 2,
    hp: { current: 75, max: 100 },
    mp: { current: 50, max: 80 },
    exp: { current: 1250, max: 2000 },
    stats: {
      strength: 12,
      dexterity: 10,
      intelligence: 8,
      constitution: 14
    },
    gold: 1500,
    equipment: {},
    inventory: [],
    position: { q: 0, r: 0 },
    worldPosition: { q: 0, r: 0 },
    skills: [],
    skillPointsCap: 0,
    factionId: null,
    currentView: { type: 'world' },
    factions: [],
    strongholds: [],
    currentAction: null,
    travel: null
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render player information', () => {
    render(<PlayerProfilePanel player={mockPlayer} />);

    expect(screen.getByText('Test Player')).toBeInTheDocument();
    expect(screen.getByText('Level 5')).toBeInTheDocument();
    expect(screen.getByText('75 / 100')).toBeInTheDocument(); // HP
    expect(screen.getByText('50 / 80')).toBeInTheDocument(); // MP
    expect(screen.getByText('1,250 / 2,000')).toBeInTheDocument(); // EXP
    expect(screen.getByText('1,500')).toBeInTheDocument(); // Gold
  });

  it('should render player avatar', () => {
    render(<PlayerProfilePanel player={mockPlayer} />);

    const avatar = screen.getByTestId('player-avatar');
    expect(avatar).toBeInTheDocument();
    expect(avatar).toHaveAttribute('src', '/avatar.png');
    expect(avatar).toHaveAttribute('alt', 'Player Avatar');
  });

  it('should show faction shield when player has faction', () => {
    const playerWithFaction = {
      ...mockPlayer,
      factionId: 'faction-1'
    };

    render(<PlayerProfilePanel player={playerWithFaction} />);

    expect(screen.getByTestId('shield-icon')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/game/faction');
  });

  it('should not show faction shield when player has no faction', () => {
    render(<PlayerProfilePanel player={mockPlayer} />);

    expect(screen.queryByTestId('shield-icon')).not.toBeInTheDocument();
  });

  it('should display correct progress bars', () => {
    render(<PlayerProfilePanel player={mockPlayer} />);

    // Check that progress bars are rendered
    expect(screen.getByText('HP')).toBeInTheDocument();
    expect(screen.getByText('MP')).toBeInTheDocument();
    expect(screen.getByText('EXP')).toBeInTheDocument();
    expect(screen.getByText('Gold')).toBeInTheDocument();
  });

  it('should handle player without avatar gracefully', () => {
    // Mock the usePlayer hook to return no items
    jest.doMock('@/contexts/PlayerContext', () => ({
      usePlayer: () => ({
        factions: [],
        items: []
      })
    }));

    render(<PlayerProfilePanel player={mockPlayer} />);

    // Should still render player info without avatar
    expect(screen.getByText('Test Player')).toBeInTheDocument();
    expect(screen.getByText('Level 5')).toBeInTheDocument();
  });
});