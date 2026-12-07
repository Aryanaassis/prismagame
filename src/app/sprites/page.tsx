'use client';

import React, { useState, useEffect } from 'react';
import SpriteDemo from '@/components/game/SpriteDemo';
import SpriteUpload from '@/components/admin/SpriteUpload';
import { spriteStorage, StoredSprite } from '@/lib/sprite-storage';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Upload, Download, Trash2, RefreshCw, Image, FolderOpen } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export default function SpritesPage() {
  const { toast } = useToast();
  const [activeCategory, setActiveCategory] = useState<'map' | 'items' | 'characters' | 'ui'>('map');
  const [showUpload, setShowUpload] = useState(false);
  const [uploadedSprites, setUploadedSprites] = useState<StoredSprite[]>([]);
  const [storageStats, setStorageStats] = useState({
    totalSprites: 0,
    byType: { tile: 0, hexatile: 0, item: 0, character: 0 },
    totalSize: 0
  });

  // Carregar sprites do armazenamento local
  useEffect(() => {
    loadUploadedSprites();
  }, []);

  const loadUploadedSprites = () => {
    const sprites = spriteStorage.getStoredSprites();
    setUploadedSprites(sprites);
    setStorageStats(spriteStorage.getStorageStats());
  };

  const handleSpriteUploaded = (sprite: StoredSprite) => {
    setUploadedSprites(prev => [sprite, ...prev]);
    setStorageStats(spriteStorage.getStorageStats());
    setShowUpload(false);
  };

  const handleDeleteSprite = (spriteId: string) => {
    const success = spriteStorage.deleteSprite(spriteId);
    if (success) {
      setUploadedSprites(prev => prev.filter(s => s.id !== spriteId));
      setStorageStats(spriteStorage.getStorageStats());
      toast({
        title: 'Sprite removido',
        description: 'O sprite foi removido do armazenamento local.',
        variant: 'default'
      });
    }
  };

  const handleDownloadSprite = async (sprite: StoredSprite) => {
    const link = document.createElement('a');
    link.href = sprite.imageData;
    link.download = `${sprite.name}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleClearAllSprites = () => {
    spriteStorage.clearAllSprites();
    setUploadedSprites([]);
    setStorageStats(spriteStorage.getStorageStats());
    toast({
      title: 'Todos os sprites removidos',
      description: 'O armazenamento local foi limpo.',
      variant: 'default'
    });
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-green-50 py-8">
      <div className="container mx-auto px-4 max-w-6xl">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">
            Sistema de Sprites
          </h1>
          <p className="text-lg text-gray-600 mb-4">
            Visualização, upload e gerenciamento dos sprites do Prismma Game 2
          </p>
          <div className="w-24 h-1 bg-blue-500 mx-auto rounded-full"></div>
        </div>

        {/* Navigation e Controles */}
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-8">
          <div className="flex justify-center">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-2 flex space-x-1">
              {(['map', 'items', 'characters', 'ui'] as const).map((category) => (
                <button
                  key={category}
                  onClick={() => setActiveCategory(category)}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                    activeCategory === category
                      ? 'bg-blue-500 text-white shadow-sm'
                      : 'text-gray-600 hover:text-gray-800 hover:bg-gray-100'
                  }`}
                >
                  {category.charAt(0).toUpperCase() + category.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              onClick={() => setShowUpload(!showUpload)}
              variant={showUpload ? "default" : "outline"}
              className="flex items-center gap-2"
            >
              <Upload className="w-4 h-4" />
              {showUpload ? 'Fechar Upload' : 'Upload de Sprite'}
            </Button>
            {uploadedSprites.length > 0 && (
              <Button
                onClick={handleClearAllSprites}
                variant="outline"
                className="flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                Limpar Tudo
              </Button>
            )}
          </div>
        </div>

        {/* Upload de Sprite */}
        {showUpload && (
          <div className="mb-8">
            <SpriteUpload onSpriteUploaded={handleSpriteUploaded} />
          </div>
        )}

        {/* Sprite Demo */}
        <div className="mb-8">
          <SpriteDemo category={activeCategory} />
        </div>

        {/* Sprites Carregados */}
        {uploadedSprites.length > 0 && (
          <Card className="mb-8">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Image className="w-5 h-5" />
                Sprites Carregados ({uploadedSprites.length})
              </CardTitle>
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <FolderOpen className="w-4 h-4" />
                {formatFileSize(storageStats.totalSize)}
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {uploadedSprites.map((sprite) => (
                  <div key={sprite.id} className="border rounded-lg p-4 space-y-3">
                    {/* Preview do Sprite */}
                    <div className="aspect-square bg-gray-100 rounded border flex items-center justify-center">
                      <img
                        src={sprite.imageData}
                        alt={sprite.name}
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>

                    {/* Informações */}
                    <div className="space-y-2">
                      <div className="flex items-start justify-between">
                        <h4 className="font-medium text-sm">{sprite.name}</h4>
                        <Badge variant="outline" className="text-xs">
                          {sprite.type}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-600">{sprite.size}px • {new Date(sprite.createdAt).toLocaleDateString()}</p>
                      <p className="text-xs text-gray-500 line-clamp-2">{sprite.description}</p>
                      {sprite.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {sprite.tags.map((tag, index) => (
                            <Badge key={index} variant="secondary" className="text-xs">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Ações */}
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDownloadSprite(sprite)}
                        className="flex-1"
                      >
                        <Download className="w-3 h-3 mr-1" />
                        Baixar
                      </Button>
                      
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDeleteSprite(sprite.id)}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>

                    {sprite.filePath && (
                      <div className="text-xs text-green-600 flex items-center gap-1">
                        <FolderOpen className="w-3 h-3" />
                        Salvo em: {sprite.filePath}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Information Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center mb-3">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center mr-3">
                <span className="text-blue-600 text-sm font-bold">32</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-800">Resolução</h3>
            </div>
            <p className="text-gray-600 text-sm">
              Todos os sprites usam resolução base de 32x32 pixels para consistência visual e performance.
            </p>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center mb-3">
              <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center mr-3">
                <span className="text-green-600 text-sm font-bold">SVG</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-800">Formato</h3>
            </div>
            <p className="text-gray-600 text-sm">
              Sprites em SVG para desenvolvimento, com suporte para PNG/Pixel Art em produção.
            </p>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center mb-3">
              <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center mr-3">
                <span className="text-purple-600 text-sm font-bold">{uploadedSprites.length}</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-800">Sprites Locais</h3>
            </div>
            <p className="text-gray-600 text-sm">
              {uploadedSprites.length > 0
                ? `${uploadedSprites.length} sprites carregados no armazenamento local.`
                : 'Faça upload de sprites para usar no jogo.'
              }
            </p>
          </div>
        </div>

        {/* Integration Info */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-blue-800 mb-3">
            Sistema de Sprites Prismma Game 2
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h4 className="font-medium text-blue-700 mb-2">Funcionalidades</h4>
              <ul className="text-blue-600 text-sm space-y-1">
                <li>• Upload de sprites do computador</li>
                <li>• Armazenamento local no navegador</li>
                <li>• Organização por categorias</li>
                <li>• Tags para busca e filtro</li>
                <li>• Download dos sprites carregados</li>
              </ul>
            </div>
            <div>
              <h4 className="font-medium text-blue-700 mb-2">Status do Sistema</h4>
              <div className="bg-green-100 border border-green-200 rounded px-3 py-2 mb-3">
                <p className="text-green-800 text-sm">
                  <strong>Sistema de Upload Ativo</strong> - Sprites carregados: {uploadedSprites.length}
                </p>
              </div>
              <p className="text-blue-600 text-sm">
                Os sprites carregados ficam disponíveis para uso no jogo e podem ser gerenciados facilmente.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center mt-8 pt-6 border-t border-gray-200">
          <p className="text-gray-500 text-sm">
            Prismma Game 2 - Sistema de Sprites | Desenvolvido com Next.js e TypeScript
          </p>
          <div className="flex justify-center space-x-4 mt-2">
            <a
              href="/"
              className="text-blue-500 hover:text-blue-700 text-sm transition-colors"
            >
              Voltar para Home
            </a>
            <a
              href="/game"
              className="text-green-500 hover:text-green-700 text-sm transition-colors"
            >
              Ir para o Jogo
            </a>
            <a
              href="/admin"
              className="text-purple-500 hover:text-purple-700 text-sm transition-colors"
            >
              Administração
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}