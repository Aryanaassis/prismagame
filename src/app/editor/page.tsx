'use client';
/**
 * Editores do mundo (Manifesto Cap. V; spec 001 T-406): Cartográfico, de Itens e trilha de auditoria,
 * sobre a API de admin do servidor autoritativo. Substitui, para o mundo da Alfa, o /admin do protótipo local.
 */
import { useMemo } from 'react';
import { EditorScreen } from '@/components/editor/EditorScreen';
import { useEditor } from '@/hooks/useEditor';
import { createEditorApi } from '@/lib/game-client/api';

export default function EditorPage() {
  const api = useMemo(() => createEditorApi(), []);
  return <EditorScreen editor={useEditor(api)} />;
}
