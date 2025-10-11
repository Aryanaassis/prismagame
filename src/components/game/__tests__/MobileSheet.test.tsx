import React from 'react';
import { render, screen } from '@testing-library/react';
import MobileSheet from '../MobileSheet';

// Mock lucide-react icon
jest.mock('lucide-react', () => ({
  ChevronUp: () => <div data-testid="chevron-up-icon">ChevronUp</div>,
}));

// Mock the sheet components
jest.mock('@/components/ui/sheet', () => ({
  Sheet: ({ children }: { children: React.ReactNode }) => <div data-testid="sheet">{children}</div>,
  SheetContent: ({ children, side, className }: { children: React.ReactNode; side: string; className: string }) => (
    <div data-testid="sheet-content" data-side={side} className={className}>
      {children}
    </div>
  ),
  SheetHeader: ({ children }: { children: React.ReactNode }) => <div data-testid="sheet-header">{children}</div>,
  SheetTitle: ({ children, className }: { children: React.ReactNode; className: string }) => (
    <div data-testid="sheet-title" className={className}>
      {children}
    </div>
  ),
  SheetTrigger: ({ children, asChild }: { children: React.ReactNode; asChild: boolean }) => (
    <div data-testid="sheet-trigger" data-as-child={asChild}>
      {children}
    </div>
  ),
}));

// Mock button component
jest.mock('@/components/ui/button', () => ({
  Button: ({ children, variant, className }: { children: React.ReactNode; variant: string; className: string }) => (
    <button data-testid="button" data-variant={variant} className={className}>
      {children}
    </button>
  ),
}));

describe('MobileSheet', () => {
  it('should render the sheet trigger with button', () => {
    render(
      <MobileSheet>
        <div>Test Content</div>
      </MobileSheet>
    );

    expect(screen.getByTestId('sheet-trigger')).toBeInTheDocument();
    expect(screen.getByTestId('button')).toBeInTheDocument();
    expect(screen.getByText('Open Panel')).toBeInTheDocument();
    expect(screen.getByTestId('chevron-up-icon')).toBeInTheDocument();
  });

  it('should render the sheet content with children', () => {
    render(
      <MobileSheet>
        <div data-testid="test-content">Test Content</div>
      </MobileSheet>
    );

    expect(screen.getByTestId('sheet-content')).toBeInTheDocument();
    expect(screen.getByTestId('sheet-header')).toBeInTheDocument();
    expect(screen.getByTestId('sheet-title')).toBeInTheDocument();
    expect(screen.getByText('Game Panel')).toBeInTheDocument();
    expect(screen.getByTestId('test-content')).toBeInTheDocument();
  });

  it('should have correct styling classes', () => {
    render(
      <MobileSheet>
        <div>Test Content</div>
      </MobileSheet>
    );

    const sheetContent = screen.getByTestId('sheet-content');
    expect(sheetContent).toHaveAttribute('data-side', 'bottom');
    expect(sheetContent).toHaveClass('h-[60%]', 'flex', 'flex-col', 'pt-4');

    const sheetTitle = screen.getByTestId('sheet-title');
    expect(sheetTitle).toHaveClass('sr-only');
  });

  it('should render the drag handle indicator', () => {
    render(
      <MobileSheet>
        <div>Test Content</div>
      </MobileSheet>
    );

    // The drag handle is a div with specific styling, not a role="presentation"
    const dragHandle = screen.getByText((content, element) => {
      return element?.tagName.toLowerCase() === 'div' &&
             element?.className?.includes('absolute') &&
             element?.className?.includes('top-3') &&
             element?.className?.includes('left-1/2');
    });
    expect(dragHandle).toBeInTheDocument();
  });
});