// src/components/game/__tests__/InGameAssistant.test.tsx
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import InGameAssistant from '../InGameAssistant';
import { useToast } from '@/hooks/use-toast';

// Mock the dependencies
jest.mock('@/hooks/use-toast');
jest.mock('@/app/actions', () => ({
  fetchExplorationTip: jest.fn(),
}));
jest.mock('lucide-react', () => ({
  Wand2: () => <span data-testid="wand-icon" />,
}));

const mockUseToast = useToast as jest.MockedFunction<typeof useToast>;
const mockFetchExplorationTip = require('@/app/actions').fetchExplorationTip as jest.MockedFunction<any>;

describe('InGameAssistant', () => {
  const mockToast = jest.fn();
  const mockDismiss = jest.fn();

  beforeEach(() => {
    mockUseToast.mockReturnValue({
      toast: mockToast,
      dismiss: mockDismiss,
      toasts: [],
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should render the assistant component', () => {
    render(<InGameAssistant />);

    expect(screen.getByText('In-Game Assistant')).toBeInTheDocument();
    expect(screen.getByText('Get a hint from the world\'s echoes.')).toBeInTheDocument();
    expect(screen.getByText('Get Exploration Tip')).toBeInTheDocument();
  });

  it('should handle successful tip fetch', async () => {
    const mockTip = {
      suggestedLocation: 'Ancient Ruins',
      reason: 'Rumors of hidden treasure have been circulating among travelers.'
    };

    mockFetchExplorationTip.mockResolvedValue({
      success: true,
      data: mockTip
    });

    render(<InGameAssistant />);

    const button = screen.getByText('Get Exploration Tip');
    fireEvent.click(button);

    // Should show loading state
    expect(button).toBeDisabled();

    await waitFor(() => {
      expect(screen.getByText('Go to: Ancient Ruins')).toBeInTheDocument();
      expect(screen.getByText('Rumors of hidden treasure have been circulating among travelers.')).toBeInTheDocument();
    });

    expect(mockFetchExplorationTip).toHaveBeenCalledWith({
      currentTime: expect.any(String),
      playerLocation: 'Whispering Woods',
      nearbyPlayers: ['Elara', 'Grimbold'],
      worldEvents: ['Goblin Raid on the Western Caravan Route'],
    });
  });

  it('should handle failed tip fetch', async () => {
    mockFetchExplorationTip.mockResolvedValue({
      success: false,
      error: 'Failed to fetch tip'
    });

    render(<InGameAssistant />);

    const button = screen.getByText('Get Exploration Tip');
    fireEvent.click(button);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith({
        variant: 'destructive',
        title: 'Assistant Error',
        description: 'Failed to fetch tip',
      });
    });

    // Should not show any tip
    expect(screen.queryByText('Go to:')).not.toBeInTheDocument();
  });

  it('should clear previous tip when fetching new one', async () => {
    const mockTip1 = {
      suggestedLocation: 'Ancient Ruins',
      reason: 'First tip'
    };

    const mockTip2 = {
      suggestedLocation: 'Mountain Peak',
      reason: 'Second tip'
    };

    mockFetchExplorationTip
      .mockResolvedValueOnce({
        success: true,
        data: mockTip1
      })
      .mockResolvedValueOnce({
        success: true,
        data: mockTip2
      });

    render(<InGameAssistant />);

    // First click
    const button = screen.getByText('Get Exploration Tip');
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Go to: Ancient Ruins')).toBeInTheDocument();
    });

    // Second click - should clear first tip while loading
    fireEvent.click(button);

    // Tip should be cleared during loading
    expect(screen.queryByText('Go to: Ancient Ruins')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Go to: Mountain Peak')).toBeInTheDocument();
    });
  });
});