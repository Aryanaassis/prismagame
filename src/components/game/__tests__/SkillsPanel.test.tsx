import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import SkillsPanel from '../SkillsPanel';
import { Player, Skill } from '@/lib/types';

// Mock dos componentes UI
jest.mock('../../ui/card', () => ({
  Card: ({ children, className }: any) => <div className={className}>{children}</div>,
  CardHeader: ({ children }: any) => <div>{children}</div>,
  CardTitle: ({ children }: any) => <h3>{children}</h3>,
  CardContent: ({ children }: any) => <div>{children}</div>,
  CardDescription: ({ children }: any) => <p>{children}</p>
}));

jest.mock('../../ui/progress', () => ({
  Progress: ({ value }: any) => <div data-testid="progress-bar" data-value={value} />
}));

jest.mock('../../ui/button', () => ({
  Button: ({ children, onClick, disabled, variant, size, className }: any) => (
    <button 
      onClick={onClick} 
      disabled={disabled}
      className={`button-${variant} ${className}`}
      data-size={size}
    >
      {children}
    </button>
  )
}));

jest.mock('../../ui/badge', () => ({
  Badge: ({ children, variant }: any) => <span className={`badge-${variant}`}>{children}</span>
}));

// Mock dos componentes UI
jest.mock('../../ui/card', () => ({
  Card: ({ children, className }: any) => <div className={className}>{children}</div>,
  CardHeader: ({ children }: any) => <div>{children}</div>,
  CardTitle: ({ children }: any) => <h3>{children}</h3>,
  CardContent: ({ children }: any) => <div>{children}</div>,
  CardDescription: ({ children }: any) => <p>{children}</p>
}));

jest.mock('../../ui/progress', () => ({
  Progress: ({ value }: any) => <div data-testid="progress-bar" data-value={value} />
}));

jest.mock('../../ui/button', () => ({
  Button: ({ children, onClick, disabled, variant, size, className }: any) => (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`button-${variant} ${className}`}
      data-size={size}
    >
      {children}
    </button>
  )
}));

jest.mock('../../ui/tooltip', () => ({
  Tooltip: ({ children }: any) => <div>{children}</div>,
  TooltipContent: ({ children }: any) => <div>{children}</div>,
  TooltipProvider: ({ children }: any) => <div>{children}</div>,
  TooltipTrigger: ({ children, className, asChild }: any) => <div className={className}>{children}</div>
}));

jest.mock('lucide-react', () => ({
  Lock: () => <span data-testid="lock-icon" />,
  Unlock: () => <span data-testid="unlock-icon" />
}));

// Remover mock do cn que não existe

describe('SkillsPanel', () => {
  const mockPlayer: Player = {
    id: 'player-1',
    name: 'Test Player',
    level: 1,
    attributePoints: 0,
    hp: { current: 100, max: 100 },
    mp: { current: 50, max: 50 },
    exp: { current: 0, max: 100 },
    stats: {
      strength: 10,
      dexterity: 10,
      intelligence: 10,
      constitution: 10
    },
    gold: 100,
    equipment: {},
    inventory: [],
    position: { q: 0, r: 0 },
    worldPosition: { q: 0, r: 0 },
    skills: [
      {
        id: 'woodcutting',
        name: 'Woodcutting',
        value: 25,
        isLocked: false
      },
      {
        id: 'mining',
        name: 'Mining',
        value: 15,
        isLocked: false
      },
      {
        id: 'swordsmanship',
        name: 'Swordsmanship',
        value: 0,
        isLocked: true
      }
    ],
    skillPointsCap: 100,
    factionId: null,
    currentView: { type: 'world' },
    factions: [],
    strongholds: [],
    currentAction: null,
    travel: null
  };

  const mockOnToggleLock = jest.fn();

  beforeEach(() => {
    mockOnToggleLock.mockClear();
  });

  it('should render skills panel with title', () => {
    render(<SkillsPanel player={mockPlayer} onToggleLock={mockOnToggleLock} />);
    expect(screen.getByText('Habilidades')).toBeInTheDocument();
  });

  it('should display all skills', () => {
    render(<SkillsPanel player={mockPlayer} onToggleLock={mockOnToggleLock} />);
    
    expect(screen.getByText('Woodcutting')).toBeInTheDocument();
    expect(screen.getByText('Mining')).toBeInTheDocument();
    expect(screen.getByText('Swordsmanship')).toBeInTheDocument();
  });

  it('should show skill levels', () => {
    render(<SkillsPanel player={mockPlayer} onToggleLock={mockOnToggleLock} />);
    
    expect(screen.getByText('25')).toBeInTheDocument(); // Woodcutting level
    expect(screen.getByText('15')).toBeInTheDocument(); // Mining level
    expect(screen.getByText('0')).toBeInTheDocument(); // Swordsmanship level
  });

  it('should show skill progress bars', () => {
    render(<SkillsPanel player={mockPlayer} onToggleLock={mockOnToggleLock} />);
    
    const progressBars = screen.getAllByTestId('progress-bar');
    expect(progressBars).toHaveLength(3);
  });

  it('should show lock/unlock buttons for skills', () => {
    render(<SkillsPanel player={mockPlayer} onToggleLock={mockOnToggleLock} />);
    
    // Verificar se há botões de lock/unlock
    const lockIcons = screen.getAllByTestId('lock-icon');
    const unlockIcons = screen.getAllByTestId('unlock-icon');
    
    expect(lockIcons.length + unlockIcons.length).toBe(3); // Total de skills
  });

  it('should handle lock toggle button click', () => {
    render(<SkillsPanel player={mockPlayer} onToggleLock={mockOnToggleLock} />);
    
    const buttons = screen.getAllByRole('button');
    fireEvent.click(buttons[0]); // Clicar no primeiro botão
    
    expect(mockOnToggleLock).toHaveBeenCalledWith('woodcutting');
  });

  it('should show total skill points', () => {
    render(<SkillsPanel player={mockPlayer} onToggleLock={mockOnToggleLock} />);
    
    expect(screen.getByText(/Total Skill Points:/)).toBeInTheDocument();
    expect(screen.getByText(/40.0/)).toBeInTheDocument(); // 25 + 15 + 0 = 40
  });

  it('should show skill points cap', () => {
    render(<SkillsPanel player={mockPlayer} onToggleLock={mockOnToggleLock} />);
    
    expect(screen.getByText(/10.0/)).toBeInTheDocument(); // skillPointsCap / 10
  });

  it('should show skill headers', () => {
    render(<SkillsPanel player={mockPlayer} onToggleLock={mockOnToggleLock} />);
    
    expect(screen.getByText('Habilidade')).toBeInTheDocument();
    expect(screen.getByText('Progresso')).toBeInTheDocument();
    expect(screen.getByText('Nível')).toBeInTheDocument();
  });
});