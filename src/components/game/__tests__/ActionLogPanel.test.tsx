import React from 'react';
import { render, screen } from '@testing-library/react';
import ActionLogPanel from '../ActionLogPanel';
import { PlayerContext } from '@/contexts/PlayerContext';

const mockPlayerContext = {
  logs: [
    { time: '12:00:00', message: 'You harvested some wood' },
    { time: '12:01:00', message: 'You crafted a wooden sword' },
    { time: '12:02:00', message: 'You defeated a goblin' },
  ],
};

const MockPlayerProvider = ({ children, value = mockPlayerContext }: { children: React.ReactNode; value?: any }) => (
  <PlayerContext.Provider value={value}>
    {children}
  </PlayerContext.Provider>
);

describe('ActionLogPanel', () => {
  it('should render action log title', () => {
    render(
      <MockPlayerProvider>
        <ActionLogPanel />
      </MockPlayerProvider>
    );

    expect(screen.getByText('Action Log')).toBeInTheDocument();
  });

  it('should display all log messages', () => {
    render(
      <MockPlayerProvider>
        <ActionLogPanel />
      </MockPlayerProvider>
    );

    expect(screen.getByText('You harvested some wood')).toBeInTheDocument();
    expect(screen.getByText('You crafted a wooden sword')).toBeInTheDocument();
    expect(screen.getByText('You defeated a goblin')).toBeInTheDocument();
  });

  it('should display log times', () => {
    render(
      <MockPlayerProvider>
        <ActionLogPanel />
      </MockPlayerProvider>
    );

    expect(screen.getByText('[12:00:00]')).toBeInTheDocument();
    expect(screen.getByText('[12:01:00]')).toBeInTheDocument();
    expect(screen.getByText('[12:02:00]')).toBeInTheDocument();
  });

  it('should handle empty logs gracefully', () => {
    const contextWithEmptyLogs = {
      ...mockPlayerContext,
      logs: [],
    };

    render(
      <MockPlayerProvider value={contextWithEmptyLogs}>
        <ActionLogPanel />
      </MockPlayerProvider>
    );

    expect(screen.getByText('Action Log')).toBeInTheDocument();
    // Should not crash with empty logs
  });

  it('should handle HTML in log messages', () => {
    const contextWithHtmlLogs = {
      logs: [
        { time: '12:00:00', message: 'You found <strong>rare item</strong>' },
        { time: '12:01:00', message: 'You learned <em>new skill</em>' },
      ],
    };

    render(
      <MockPlayerProvider value={contextWithHtmlLogs}>
        <ActionLogPanel />
      </MockPlayerProvider>
    );

    // The HTML should be rendered, not displayed as text
    expect(screen.getByText('rare item')).toBeInTheDocument();
    expect(screen.getByText('new skill')).toBeInTheDocument();
  });
});