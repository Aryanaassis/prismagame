import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import ChatPanel from '../ChatPanel';
import { usePlayer } from '@/contexts/PlayerContext';

// Mock the usePlayer hook
jest.mock('@/contexts/PlayerContext', () => ({
  usePlayer: jest.fn(),
}));

// Mock UI components
jest.mock('@/components/ui/input', () => ({
  Input: ({ type, placeholder, className, value, onChange, onKeyPress }: { 
    type: string; 
    placeholder: string; 
    className: string;
    value: string;
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onKeyPress: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  }) => (
    <input 
      data-testid="chat-input"
      type={type}
      placeholder={placeholder}
      className={className}
      value={value}
      onChange={onChange}
      onKeyPress={onKeyPress}
    />
  ),
}));

jest.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick }: { 
    children: React.ReactNode; 
    onClick: () => void;
  }) => (
    <button data-testid="send-button" onClick={onClick}>
      {children}
    </button>
  ),
}));

jest.mock('@/components/ui/scroll-area', () => ({
  ScrollArea: ({ children, className }: { 
    children: React.ReactNode; 
    className: string;
  }) => (
    <div data-testid="scroll-area" className={className}>
      {children}
    </div>
  ),
}));

// Mock lucide-react icon
jest.mock('lucide-react', () => ({
  Send: () => <div data-testid="send-icon">Send</div>,
}));

const mockUsePlayer = usePlayer as jest.MockedFunction<typeof usePlayer>;

describe('ChatPanel', () => {
  const mockPlayer = {
    name: 'Test Player',
  };

  const mockChatMessages = [
    { sender: 'Player1', text: 'Hello!', color: 'text-primary-foreground' },
    { sender: 'Player2', text: 'Hi there!', color: 'text-blue-500' },
  ];

  const mockAddChatMessage = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockUsePlayer.mockReturnValue({
      player: mockPlayer,
      chatMessages: mockChatMessages,
      addChatMessage: mockAddChatMessage,
    } as any);
  });

  it('should render chat messages', () => {
    render(<ChatPanel />);

    expect(screen.getByText('Player1:')).toBeInTheDocument();
    expect(screen.getByText('Hello!')).toBeInTheDocument();
    expect(screen.getByText('Player2:')).toBeInTheDocument();
    expect(screen.getByText('Hi there!')).toBeInTheDocument();
  });

  it('should render input and send button', () => {
    render(<ChatPanel />);

    expect(screen.getByTestId('chat-input')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Type a message...')).toBeInTheDocument();
    expect(screen.getByTestId('send-button')).toBeInTheDocument();
    expect(screen.getByTestId('send-icon')).toBeInTheDocument();
  });

  it('should send message when send button is clicked', () => {
    render(<ChatPanel />);

    const input = screen.getByTestId('chat-input');
    const sendButton = screen.getByTestId('send-button');

    // Type a message
    fireEvent.change(input, { target: { value: 'Test message' } });
    
    // Click send button
    fireEvent.click(sendButton);

    expect(mockAddChatMessage).toHaveBeenCalledWith({
      sender: 'Test Player',
      text: 'Test message',
      color: 'text-primary-foreground',
    });
    expect(input).toHaveValue('');
  });

  it('should send message when Enter key is pressed', () => {
    render(<ChatPanel />);

    const input = screen.getByTestId('chat-input');

    // Type a message
    fireEvent.change(input, { target: { value: 'Test message' } });
    
    // Press Enter key
    fireEvent.keyPress(input, { key: 'Enter', code: 'Enter', charCode: 13 });

    expect(mockAddChatMessage).toHaveBeenCalledWith({
      sender: 'Test Player',
      text: 'Test message',
      color: 'text-primary-foreground',
    });
    expect(input).toHaveValue('');
  });

  it('should not send empty message', () => {
    render(<ChatPanel />);

    const input = screen.getByTestId('chat-input');
    const sendButton = screen.getByTestId('send-button');

    // Try to send empty message
    fireEvent.click(sendButton);

    expect(mockAddChatMessage).not.toHaveBeenCalled();
    expect(input).toHaveValue('');
  });

  it('should not send message when other keys are pressed', () => {
    render(<ChatPanel />);

    const input = screen.getByTestId('chat-input');

    // Type a message
    fireEvent.change(input, { target: { value: 'Test message' } });
    
    // Press other key (not Enter)
    fireEvent.keyPress(input, { key: 'A', code: 'KeyA', charCode: 65 });

    expect(mockAddChatMessage).not.toHaveBeenCalled();
    expect(input).toHaveValue('Test message');
  });

  it('should handle empty chat messages', () => {
    mockUsePlayer.mockReturnValue({
      player: mockPlayer,
      chatMessages: [],
      addChatMessage: mockAddChatMessage,
    } as any);

    render(<ChatPanel />);

    // Should render without errors
    expect(screen.getByTestId('chat-input')).toBeInTheDocument();
    expect(screen.getByTestId('send-button')).toBeInTheDocument();
  });
});