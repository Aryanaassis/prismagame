import { renderHook } from '@testing-library/react';
import { useToast } from '../use-toast';

describe('useToast', () => {
  beforeEach(() => {
    // Clear any existing state
    jest.clearAllMocks();
  });

  it('should return initial state with empty toasts', () => {
    const { result } = renderHook(() => useToast());
    
    expect(result.current).toEqual({
      toasts: [],
      toast: expect.any(Function),
      dismiss: expect.any(Function),
    });
  });

  it('should provide toast function', () => {
    const { result } = renderHook(() => useToast());
    
    // The toast function should be available
    expect(typeof result.current.toast).toBe('function');
  });

  it('should provide dismiss function', () => {
    const { result } = renderHook(() => useToast());
    
    // The dismiss function should be available
    expect(typeof result.current.dismiss).toBe('function');
  });
});