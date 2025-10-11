import React from 'react';
import { render, screen } from '@testing-library/react';
import BattleStatus from '../battle-status';
import { PlayerContext } from '@/contexts/PlayerContext';
import { useToast } from '@/hooks/use-toast';

// Mock the useToast hook
jest.mock('@/hooks/use-toast', () => ({
  useToast: jest.fn(),
}));

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  Swords: () => <div data-testid="swords-icon">Swords</div>,
  Shield: () => <div data-testid="shield-icon">Shield</div>,
}));

const mockUseToast = useToast as jest.MockedFunction<typeof useToast>;

const mockToast = jest.fn();

const mockPlayerContext = {
  strongholds: [
    {
      id: 'stronghold-1',
      battle: {
        challengerFactionId: 'faction-1',
        defenderFactionId: 'faction-2',
        scores: {
          'faction-1': 30,
          'faction-2': 70,
        },
        endTime: Date.now() + 300000, // 5 minutes from now
      },
    },
  ],
  factions: [
    { id: 'faction-1', name: 'Red Faction' },
    { id: 'faction-2', name: 'Blue Faction' },
  ],
  handleContributeToBattle: jest.fn(),
  player: {
    factionId: 'faction-1',
  },
};

const MockPlayerProvider = ({ children, value = mockPlayerContext }: { children: React.ReactNode; value?: any }) => (
  <PlayerContext.Provider value={value}>
    {children}
  </PlayerContext.Provider>
);

describe('BattleStatus', () => {
  beforeEach(() => {
    mockUseToast.mockReturnValue({
      toast: mockToast,
      dismiss: jest.fn(),
      toasts: [],
    });
    jest.clearAllMocks();
  });

  it('should not render when there is no battle', () => {
    const contextWithoutBattle = {
      ...mockPlayerContext,
      strongholds: [{ id: 'stronghold-1', battle: null }],
    };

    render(
      <MockPlayerProvider value={contextWithoutBattle}>
        <BattleStatus />
      </MockPlayerProvider>
    );

    expect(screen.queryByText(/Battle for Stronghold/)).not.toBeInTheDocument();
  });

  it('should render battle information when there is a battle', () => {
    render(
      <MockPlayerProvider>
        <BattleStatus />
      </MockPlayerProvider>
    );

    expect(screen.getByText('Battle for Stronghold stronghold-1')).toBeInTheDocument();
    expect(screen.getByText('Red Faction')).toBeInTheDocument();
    expect(screen.getByText('Blue Faction')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getByText('70')).toBeInTheDocument();
  });

  it('should show contribute button when player is in one of the battling factions', () => {
    render(
      <MockPlayerProvider>
        <BattleStatus />
      </MockPlayerProvider>
    );

    expect(screen.getByText('Fight for your Faction! (+10 pts)')).toBeInTheDocument();
  });

  it('should not show contribute button when player is not in battling factions', () => {
    const contextWithDifferentFaction = {
      ...mockPlayerContext,
      player: {
        factionId: 'faction-3', // Not in the battle
      },
    };

    render(
      <MockPlayerProvider value={contextWithDifferentFaction}>
        <BattleStatus />
      </MockPlayerProvider>
    );

    expect(screen.queryByText('Fight for your Faction! (+10 pts)')).not.toBeInTheDocument();
  });

  it('should handle missing factions gracefully', () => {
    const contextWithMissingFactions = {
      ...mockPlayerContext,
      factions: [], // No factions available
    };

    render(
      <MockPlayerProvider value={contextWithMissingFactions}>
        <BattleStatus />
      </MockPlayerProvider>
    );

    // Should not render anything when factions are missing
    expect(screen.queryByText(/Battle for Stronghold/)).not.toBeInTheDocument();
  });

  it('should display timer correctly', () => {
    render(
      <MockPlayerProvider>
        <BattleStatus />
      </MockPlayerProvider>
    );

    // Should display time in MM:SS format
    expect(screen.getByText(/\d{2}:\d{2}/)).toBeInTheDocument();
  });
});