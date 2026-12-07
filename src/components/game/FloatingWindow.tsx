"use client";

import React, { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { X, Maximize2, Minimize2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FloatingWindowProps {
  id: string;
  title: string;
  initial: { x: number; y: number; w: number; h: number };
  onClose: (id: string) => void;
  children: React.ReactNode;
}

type ResizeDirection = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | null;

const FloatingWindow: React.FC<FloatingWindowProps> = ({ id, title, initial, onClose, children }) => {
  const [pos, setPos] = useState({ x: initial.x, y: initial.y });
  const [size, setSize] = useState({ w: initial.w, h: initial.h });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [resizing, setResizing] = useState<ResizeDirection>(null);
  const resizeStartRef = useRef<{ x: number; y: number; w: number; h: number; posX: number; posY: number }>({
    x: 0, y: 0, w: initial.w, h: initial.h, posX: initial.x, posY: initial.y
  });
  const [maximized, setMaximized] = useState(false);

  // Garantir que a janela não fique completamente fora da tela
  const clampPosition = (x: number, y: number, w: number, h: number) => {
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    // Permitir que a janela seja arrastada para fora da tela, mas garantir que pelo menos parte dela seja visível
    const minVisible = 50; // pixels mínimos que devem ficar visíveis
    
    const clampedX = Math.max(-w + minVisible, Math.min(x, viewportWidth - minVisible));
    const clampedY = Math.max(-h + minVisible, Math.min(y, viewportHeight - minVisible));
    
    return { x: clampedX, y: clampedY };
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (dragging) {
        const dx = e.clientX - dragStartRef.current.x;
        const dy = e.clientY - dragStartRef.current.y;
        const newPos = { x: pos.x + dx, y: pos.y + dy };
        const clampedPos = clampPosition(newPos.x, newPos.y, size.w, size.h);
        setPos(clampedPos);
        dragStartRef.current = { x: e.clientX, y: e.clientY };
      }
      if (resizing) {
        const dx = e.clientX - resizeStartRef.current.x;
        const dy = e.clientY - resizeStartRef.current.y;
        
        const MIN_WIDTH = 240;
        const MIN_HEIGHT = 180;
        
        let newWidth = size.w;
        let newHeight = size.h;
        let newX = pos.x;
        let newY = pos.y;

        switch (resizing) {
          case 'n':
            newHeight = Math.max(MIN_HEIGHT, resizeStartRef.current.h - dy);
            newY = resizeStartRef.current.posY + (resizeStartRef.current.h - newHeight);
            break;
          case 'ne':
            newWidth = Math.max(MIN_WIDTH, resizeStartRef.current.w + dx);
            newHeight = Math.max(MIN_HEIGHT, resizeStartRef.current.h - dy);
            newY = resizeStartRef.current.posY + (resizeStartRef.current.h - newHeight);
            break;
          case 'e':
            newWidth = Math.max(MIN_WIDTH, resizeStartRef.current.w + dx);
            break;
          case 'se':
            newWidth = Math.max(MIN_WIDTH, resizeStartRef.current.w + dx);
            newHeight = Math.max(MIN_HEIGHT, resizeStartRef.current.h + dy);
            break;
          case 's':
            newHeight = Math.max(MIN_HEIGHT, resizeStartRef.current.h + dy);
            break;
          case 'sw':
            newWidth = Math.max(MIN_WIDTH, resizeStartRef.current.w - dx);
            newHeight = Math.max(MIN_HEIGHT, resizeStartRef.current.h + dy);
            newX = resizeStartRef.current.posX + (resizeStartRef.current.w - newWidth);
            break;
          case 'w':
            newWidth = Math.max(MIN_WIDTH, resizeStartRef.current.w - dx);
            newX = resizeStartRef.current.posX + (resizeStartRef.current.w - newWidth);
            break;
          case 'nw':
            newWidth = Math.max(MIN_WIDTH, resizeStartRef.current.w - dx);
            newHeight = Math.max(MIN_HEIGHT, resizeStartRef.current.h - dy);
            newX = resizeStartRef.current.posX + (resizeStartRef.current.w - newWidth);
            newY = resizeStartRef.current.posY + (resizeStartRef.current.h - newHeight);
            break;
        }

        const clampedPos = clampPosition(newX, newY, newWidth, newHeight);
        setSize({ w: newWidth, h: newHeight });
        setPos(clampedPos);
      }
    };
    
    const onUp = () => {
      setDragging(false);
      setResizing(null);
    };
    
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragging, resizing, size.w, size.h, pos.x, pos.y]);

  const header = (
    <div className="flex items-center justify-between px-2 py-1 border-b bg-card/90">
      <span className="text-sm font-medium truncate">{title}</span>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" onClick={() => setMaximized((m) => !m)}>
          {maximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </Button>
        <Button variant="ghost" size="icon" onClick={() => onClose(id)}>
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );

  // Função para criar handles de redimensionamento
  const createResizeHandle = (direction: ResizeDirection, className: string, cursor: string) => (
    <div
      className={`absolute ${className} ${cursor} bg-primary/20 hover:bg-primary/40 transition-colors rounded-sm`}
      onMouseDown={(e) => {
        e.stopPropagation();
        setResizing(direction);
        resizeStartRef.current = {
          x: e.clientX,
          y: e.clientY,
          w: size.w,
          h: size.h,
          posX: pos.x,
          posY: pos.y
        };
      }}
    />
  );

  return (
    <div
      className={cn("absolute shadow-lg border rounded-md bg-card overflow-hidden", maximized && "inset-4")}
      style={!maximized ? { left: pos.x, top: pos.y, width: size.w, height: size.h } : undefined}
    >
      <div
        className="cursor-move select-none"
        onMouseDown={(e) => {
          setDragging(true);
          dragStartRef.current = { x: e.clientX, y: e.clientY };
        }}
      >
        {header}
      </div>
      <div className="p-3 h-full overflow-auto bg-background/60">
        {children}
      </div>
      
      {/* Handles de redimensionamento - apenas quando não maximizado */}
      {!maximized && (
        <>
          {/* Cantos - maiores e mais visíveis */}
          {createResizeHandle('nw', 'left-0 top-0 w-4 h-4', 'cursor-nw-resize')}
          {createResizeHandle('ne', 'right-0 top-0 w-4 h-4', 'cursor-ne-resize')}
          {createResizeHandle('sw', 'left-0 bottom-0 w-4 h-4', 'cursor-sw-resize')}
          {createResizeHandle('se', 'right-0 bottom-0 w-4 h-4', 'cursor-se-resize')}
          
          {/* Bordas - mais largas e visíveis */}
          {createResizeHandle('n', 'left-0 top-0 right-0 h-2', 'cursor-n-resize')}
          {createResizeHandle('s', 'left-0 bottom-0 right-0 h-2', 'cursor-s-resize')}
          {createResizeHandle('e', 'right-0 top-0 bottom-0 w-2', 'cursor-e-resize')}
          {createResizeHandle('w', 'left-0 top-0 bottom-0 w-2', 'cursor-w-resize')}
        </>
      )}
    </div>
  );
};

export default FloatingWindow;