/**
 * Utilitário para armazenamento local de sprites
 * 
 * Gerencia o salvamento, carregamento e organização de sprites gerados
 */

export interface StoredSprite {
  id: string;
  name: string;
  description: string;
  type: 'tile' | 'hexatile' | 'item' | 'character';
  size: number;
  style: string;
  imageData: string; // Base64 ou URL
  filePath?: string;
  createdAt: Date;
  tags: string[];
}

export interface SpriteCategory {
  name: string;
  type: 'tile' | 'hexatile' | 'item' | 'character';
  sprites: StoredSprite[];
}

class SpriteStorage {
  private readonly STORAGE_KEY = 'prismma-sprites-v1';
  private readonly CATEGORIES_KEY = 'prismma-sprite-categories-v1';

  /**
   * Salvar um sprite no armazenamento local
   */
  async saveSprite(sprite: Omit<StoredSprite, 'id' | 'createdAt'>): Promise<StoredSprite> {
    const newSprite: StoredSprite = {
      ...sprite,
      id: this.generateId(),
      createdAt: new Date()
    };

    const existingSprites = this.getStoredSprites();
    const updatedSprites = [newSprite, ...existingSprites];
    
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(updatedSprites));
    
    return newSprite;
  }

  /**
   * Obter todos os sprites armazenados
   */
  getStoredSprites(): StoredSprite[] {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (!stored) return [];
      
      const parsed = JSON.parse(stored);
      return parsed.map((s: any) => ({
        ...s,
        createdAt: new Date(s.createdAt)
      }));
    } catch (error) {
      console.error('Erro ao carregar sprites:', error);
      return [];
    }
  }

  /**
   * Obter sprites por categoria/tipo
   */
  getSpritesByType(type: StoredSprite['type']): StoredSprite[] {
    const allSprites = this.getStoredSprites();
    return allSprites.filter(sprite => sprite.type === type);
  }

  /**
   * Obter sprites por tag
   */
  getSpritesByTag(tag: string): StoredSprite[] {
    const allSprites = this.getStoredSprites();
    return allSprites.filter(sprite => sprite.tags.includes(tag));
  }

  /**
   * Deletar um sprite
   */
  deleteSprite(spriteId: string): boolean {
    const sprites = this.getStoredSprites();
    const filteredSprites = sprites.filter(s => s.id !== spriteId);
    
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filteredSprites));
    return sprites.length !== filteredSprites.length;
  }

  /**
   * Atualizar um sprite existente
   */
  updateSprite(spriteId: string, updates: Partial<StoredSprite>): StoredSprite | null {
    const sprites = this.getStoredSprites();
    const index = sprites.findIndex(s => s.id === spriteId);
    
    if (index === -1) return null;
    
    const updatedSprite = { ...sprites[index], ...updates };
    sprites[index] = updatedSprite;
    
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(sprites));
    return updatedSprite;
  }

  /**
   * Exportar sprites para arquivo
   */
  exportSprites(): string {
    const sprites = this.getStoredSprites();
    return JSON.stringify(sprites, null, 2);
  }

  /**
   * Importar sprites de arquivo
   */
  importSprites(jsonData: string): boolean {
    try {
      const sprites: StoredSprite[] = JSON.parse(jsonData);
      
      // Validar estrutura
      const isValid = sprites.every(sprite => 
        sprite.id && sprite.name && sprite.type && sprite.imageData
      );
      
      if (!isValid) {
        throw new Error('Dados de sprites inválidos');
      }
      
      localStorage.setItem(this.STORAGE_KEY, jsonData);
      return true;
    } catch (error) {
      console.error('Erro ao importar sprites:', error);
      return false;
    }
  }

  /**
   * Gerar estrutura de pastas para sprites
   */
  getSpriteFolderStructure(): SpriteCategory[] {
    const sprites = this.getStoredSprites();
    
    const categories: SpriteCategory[] = [
      { name: 'Tiles Quadrados', type: 'tile', sprites: [] },
      { name: 'Tiles Hexagonais', type: 'hexatile', sprites: [] },
      { name: 'Itens', type: 'item', sprites: [] },
      { name: 'Personagens', type: 'character', sprites: [] }
    ];

    sprites.forEach(sprite => {
      const category = categories.find(cat => cat.type === sprite.type);
      if (category) {
        category.sprites.push(sprite);
      }
    });

    return categories;
  }

  /**
   * Obter estatísticas de uso
   */
  getStorageStats() {
    const sprites = this.getStoredSprites();
    
    const stats = {
      totalSprites: sprites.length,
      byType: {
        tile: sprites.filter(s => s.type === 'tile').length,
        hexatile: sprites.filter(s => s.type === 'hexatile').length,
        item: sprites.filter(s => s.type === 'item').length,
        character: sprites.filter(s => s.type === 'character').length
      },
      totalSize: this.calculateTotalSize(sprites),
      oldestSprite: sprites.length > 0 ? new Date(Math.min(...sprites.map(s => new Date(s.createdAt).getTime()))) : null,
      newestSprite: sprites.length > 0 ? new Date(Math.max(...sprites.map(s => new Date(s.createdAt).getTime()))) : null
    };

    return stats;
  }

  /**
   * Limpar todos os sprites
   */
  clearAllSprites(): void {
    localStorage.removeItem(this.STORAGE_KEY);
    localStorage.removeItem(this.CATEGORIES_KEY);
  }

  /**
   * Buscar sprites por nome ou descrição
   */
  searchSprites(query: string): StoredSprite[] {
    const sprites = this.getStoredSprites();
    const lowerQuery = query.toLowerCase();
    
    return sprites.filter(sprite => 
      sprite.name.toLowerCase().includes(lowerQuery) ||
      sprite.description.toLowerCase().includes(lowerQuery) ||
      sprite.tags.some(tag => tag.toLowerCase().includes(lowerQuery))
    );
  }

  /**
   * Adicionar tags a um sprite
   */
  addTagsToSprite(spriteId: string, newTags: string[]): StoredSprite | null {
    const sprite = this.getStoredSprites().find(s => s.id === spriteId);
    if (!sprite) return null;

    const updatedTags = [...new Set([...sprite.tags, ...newTags])];
    return this.updateSprite(spriteId, { tags: updatedTags });
  }

  /**
   * Remover tags de um sprite
   */
  removeTagsFromSprite(spriteId: string, tagsToRemove: string[]): StoredSprite | null {
    const sprite = this.getStoredSprites().find(s => s.id === spriteId);
    if (!sprite) return null;

    const updatedTags = sprite.tags.filter(tag => !tagsToRemove.includes(tag));
    return this.updateSprite(spriteId, { tags: updatedTags });
  }

  /**
   * Gerar ID único
   */
  private generateId(): string {
    return `sprite_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Calcular tamanho total aproximado dos sprites
   */
  private calculateTotalSize(sprites: StoredSprite[]): number {
    // Estimativa baseada em dados base64
    return sprites.reduce((total, sprite) => {
      // Cada caractere base64 representa ~0.75 bytes
      const size = Math.floor(sprite.imageData.length * 0.75);
      return total + size;
    }, 0);
  }
}

// Exportar instância singleton
export const spriteStorage = new SpriteStorage();

// Utilitários auxiliares
export const spriteUtils = {
  /**
   * Converter URL para base64
   */
  async urlToBase64(url: string): Promise<string> {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error('Erro ao converter URL para base64:', error);
      throw error;
    }
  },

  /**
   * Download de sprite como arquivo
   */
  async downloadSprite(sprite: StoredSprite, filename?: string): Promise<void> {
    const link = document.createElement('a');
    link.href = sprite.imageData;
    link.download = filename || `${sprite.name}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },

  /**
   * Validar dados de sprite
   */
  validateSpriteData(data: any): data is Omit<StoredSprite, 'id' | 'createdAt'> {
    return (
      typeof data.name === 'string' &&
      typeof data.description === 'string' &&
      ['tile', 'hexatile', 'item', 'character'].includes(data.type) &&
      typeof data.size === 'number' &&
      typeof data.style === 'string' &&
      typeof data.imageData === 'string' &&
      Array.isArray(data.tags)
    );
  },

  /**
   * Formatar tamanho de arquivo
   */
  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
};

export default spriteStorage;