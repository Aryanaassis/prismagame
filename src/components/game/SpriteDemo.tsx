'use client';

import React, { useEffect, useState } from 'react';
import { SpriteManager, getSpritesByCategoryWithLocal, type SpriteDefinition } from '@/lib/sprites';

interface SpriteDemoProps {
  category?: 'map' | 'items' | 'characters' | 'ui';
}

export const SpriteDemo: React.FC<SpriteDemoProps> = ({ category }) => {
  const [loadedSprites, setLoadedSprites] = useState<Map<string, HTMLImageElement>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const spritesToShow = category
    ? getSpritesByCategoryWithLocal(category)
    : getSpritesByCategoryWithLocal('map'); // Default to map sprites

  useEffect(() => {
    const loadSprites = async () => {
      try {
        setLoading(true);
        const spriteManager = SpriteManager.getInstance();
        const spriteIds = spritesToShow.map(sprite => sprite.id);
        const loaded = await spriteManager.loadSprites(spriteIds);
        setLoadedSprites(loaded);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar sprites');
      } finally {
        setLoading(false);
      }
    };

    loadSprites();
  }, [spritesToShow]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-2"></div>
          <p className="text-sm text-gray-600">Carregando sprites...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-800 text-sm">Erro: {error}</p>
        <p className="text-red-600 text-xs mt-2">
          Usando sprites placeholder SVG para desenvolvimento.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <h3 className="text-lg font-semibold mb-4 text-gray-800">
        {category ? `Sprites - ${category.charAt(0).toUpperCase() + category.slice(1)}` : 'Sprites do Mapa'}
      </h3>
      
      <div className="grid grid-cols-4 gap-4">
        {spritesToShow.map((sprite, index) => {
          const loadedSprite = loadedSprites.get(sprite.id);
          
          return (
            <div key={sprite.id} className="text-center">
              <div className="bg-gray-100 border border-gray-300 rounded p-2 mb-2 flex items-center justify-center">
                {loadedSprite ? (
                  <img
                    src={loadedSprite.src}
                    alt={sprite.description}
                    className="w-8 h-8 object-contain"
                    style={{
                      imageRendering: 'pixelated'
                    }}
                  />
                ) : (
                  <div className="w-8 h-8 bg-gray-300 rounded flex items-center justify-center">
                    <span className="text-xs text-gray-500">?</span>
                  </div>
                )}
              </div>
              <p className="text-xs text-gray-600 font-medium truncate">
                {sprite.id.replace('tile-', '').replace('item-', '').replace('character-', '')}
              </p>
              <p className="text-xs text-gray-500 truncate" title={sprite.description}>
                {sprite.description}
              </p>
            </div>
          );
        })}
      </div>

      <div className="mt-6 pt-4 border-t border-gray-200">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => window.location.reload()}
            className="px-3 py-1 bg-blue-500 text-white text-sm rounded hover:bg-blue-600 transition-colors"
          >
            Map Sprites
          </button>
          <button
            onClick={() => window.location.href = '?category=items'}
            className="px-3 py-1 bg-green-500 text-white text-sm rounded hover:bg-green-600 transition-colors"
          >
            Item Sprites
          </button>
          <button
            onClick={() => window.location.href = '?category=characters'}
            className="px-3 py-1 bg-purple-500 text-white text-sm rounded hover:bg-purple-600 transition-colors"
          >
            Character Sprites
          </button>
        </div>
      </div>

      <div className="mt-4 text-xs text-gray-500">
        <p>
          <strong>Sistema de Sprites Prismma Game 2</strong> - {spritesToShow.length} sprites carregados
        </p>
        <p className="mt-1">
          Resolução: 32x32px | Formato: SVG (placeholder) | Categoria: {category || 'map'}
        </p>
      </div>
    </div>
  );
};

export default SpriteDemo;