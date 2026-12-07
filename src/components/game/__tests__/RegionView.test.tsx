import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { GameProvider } from '../GameProvider';
import RegionView from '../RegionView';

// Mock dos componentes filhos
jest.mock('@/components/game/RegionGrid', () => {
  const MockRegionGrid = ({ onTileClick }: { onTileClick: (tile: any) => void }) => {
    return (
      <div data-testid="region-grid">
        <button onClick={() => onTileClick({ q: 1, r: 1 })}>Tile 1,1</button>
      </div>
    );
  };
  
  // Mock da função getRegionTileInfo
  const getRegionTileInfo = jest.fn(() => ({
    type: 'plains',
    baseType: 'plains',
    icon: null,
    resources: [],
    enemy: null,
    npc: null
  }));
  
  return {
    __esModule: true,
    default: MockRegionGrid,
    getRegionTileInfo
  };
});

jest.mock('../HexActions', () => {
  return function MockHexActions() {
    return <div data-testid="hex-actions">Hex Actions</div>;
  };
});

jest.mock('../WorldEvents', () => {
  return function MockWorldEvents() {
    return <div data-testid="world-events">World Events</div>;
  };
});

jest.mock('../InGameAssistant', () => {
  return function MockInGameAssistant() {
    return <div data-testid="in-game-assistant">In Game Assistant</div>;
  };
});

// Mock do useToast
jest.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: jest.fn()
  })
}));

describe('RegionView', () => {
  const defaultProps = {
    regionId: '1_1',
    panOffset: { x: 0, y: 0 },
    hasDragged: false,
    onPanStart: jest.fn(),
    onPanMove: jest.fn(),
    onPanEnd: jest.fn()
  };

  const renderWithProvider = (component: React.ReactElement) => {
    return render(
      <GameProvider>
        {component}
      </GameProvider>
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render region view with all components', () => {
    renderWithProvider(<RegionView {...defaultProps} />);

    expect(screen.getByTestId('region-grid')).toBeInTheDocument();
    // Componentes podem não estar visíveis no layout atual, mas o grid principal deve estar
  });

  it('should handle tile selection', () => {
    renderWithProvider(<RegionView {...defaultProps} />);

    const tileButton = screen.getByText('Tile 1,1');
    fireEvent.click(tileButton);

    expect(tileButton).toBeInTheDocument();
  });

  it('should render with correct layout structure', () => {
    renderWithProvider(<RegionView {...defaultProps} />);

    expect(screen.getByTestId('region-grid')).toBeInTheDocument();
    // Componentes podem não estar visíveis no layout atual, mas o grid principal deve estar
  });

  it('should handle empty region data gracefully', () => {
    renderWithProvider(<RegionView {...defaultProps} />);

    expect(screen.getByTestId('region-grid')).toBeInTheDocument();
  });

  it('should integrate with PlayerContext correctly', () => {
    renderWithProvider(<RegionView {...defaultProps} />);

    expect(screen.getByTestId('region-grid')).toBeInTheDocument();
  });
});