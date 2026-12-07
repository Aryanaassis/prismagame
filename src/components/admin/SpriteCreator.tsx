'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { spriteStorage, StoredSprite } from '@/lib/sprite-storage';
import GameElementSelector, { GameElement } from './GameElementSelector';
import { Save, Trash2, RefreshCw, Download, Palette, Tag, FolderOpen, Upload, Trees, Mountain, Waves, Leaf, Sun, ShieldCheck, Store, UserSquare, Swords, User, Axe, Pickaxe, Hand, Shield, Shirt, Bot, Gem, Package } from 'lucide-react';

interface SpriteDefinition {
  id: string;
  name: string;
  description: string;
  type: 'tile' | 'hexatile' | 'item' | 'character';
  size: number;
  style: string;
  generatedUrl?: string;
  savedPath?: string;
  createdAt: Date;
  tags: string[];
}

export default function SpriteCreator() {
  const { toast } = useToast();

  const [selectedElement, setSelectedElement] = useState<GameElement | null>(null);
  const [spriteDef, setSpriteDef] = useState<SpriteDefinition>({
    id: '',
    name: '',
    description: '',
    type: 'tile',
    size: 32,
    style: 'pixel art, game asset, clean lines',
    createdAt: new Date(),
    tags: []
  });

  const [generatedSprites, setGeneratedSprites] = useState<StoredSprite[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [newTag, setNewTag] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [lastGeneratedSprite, setLastGeneratedSprite] = useState<StoredSprite | null>(null);

  // Carregar sprites salvos do armazenamento
  useEffect(() => {
    const sprites = spriteStorage.getStoredSprites();
    setGeneratedSprites(sprites);
  }, []);

  // Atualizar formulário quando um elemento é selecionado
  useEffect(() => {
    if (selectedElement) {
      setSpriteDef({
        ...spriteDef,
        name: selectedElement.name,
        description: selectedElement.visualDescription,
        type: selectedElement.type,
        size: selectedElement.size,
        style: selectedElement.style,
        tags: selectedElement.tags
      });
    }
  }, [selectedElement]);

  // Filtrar sprites baseado na busca
  const filteredSprites = searchQuery
    ? spriteStorage.searchSprites(searchQuery)
    : generatedSprites;

  const handleElementSelect = (element: GameElement) => {
    setSelectedElement(element);
  };

  const handleUploadSprite = async () => {
    if (!selectedElement) {
      toast({
        title: 'Nenhum elemento selecionado',
        description: 'Selecione um elemento do jogo primeiro.',
        variant: 'destructive'
      });
      return;
    }

    // Criar input de arquivo dinamicamente
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/png,image/jpeg,image/jpg,image/gif,image/svg+xml';
    
    fileInput.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      // Validar tipo de arquivo
      const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/svg+xml'];
      if (!validTypes.includes(file.type)) {
        toast({
          title: 'Tipo de arquivo inválido',
          description: 'Por favor, selecione uma imagem PNG, JPEG, GIF ou SVG.',
          variant: 'destructive'
        });
        return;
      }

      // Validar tamanho (máximo 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast({
          title: 'Arquivo muito grande',
          description: 'O arquivo deve ter no máximo 5MB.',
          variant: 'destructive'
        });
        return;
      }

      setIsGenerating(true);

      try {
        // Converter arquivo para base64
        const imageData = await fileToBase64(file);

        // Salvar no armazenamento local
        const spriteData = {
          name: selectedElement.name,
          description: selectedElement.visualDescription,
          type: selectedElement.type,
          size: selectedElement.size,
          style: 'uploaded sprite',
          imageData,
          tags: selectedElement.tags || [],
          filePath: `/sprites/${selectedElement.type}s/${selectedElement.name}.${file.name.split('.').pop()}`
        };

        const savedSprite = await spriteStorage.saveSprite(spriteData);
        setGeneratedSprites(prev => [savedSprite, ...prev]);
        setLastGeneratedSprite(savedSprite);

        toast({
          title: '🎉 Sprite carregado com sucesso!',
          description: `O sprite foi adicionado para ${selectedElement.name}.`,
          variant: 'default'
        });

      } catch (error) {
        console.error('Erro ao fazer upload:', error);
        toast({
          title: 'Erro no upload',
          description: 'Não foi possível processar o arquivo.',
          variant: 'destructive'
        });
      } finally {
        setIsGenerating(false);
      }
    };

    fileInput.click();
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };


  // Função para renderizar a representação atual do elemento
  const renderCurrentRepresentation = (element: GameElement) => {
    switch (element.type) {
      case 'tile':
        switch (element.id) {
          case 'plains-tile':
            return <Leaf size={32} className="text-green-500" />;
          case 'forest-tile':
            return <Trees size={32} className="text-green-700" />;
          case 'mountain-tile':
            return <Mountain size={32} className="text-gray-500" />;
          case 'water-tile':
            return <Waves size={32} className="text-blue-500" />;
          default:
            return <Leaf size={32} className="text-green-500" />;
        }
      
      case 'hexatile':
        switch (element.id) {
          case 'desert-hexatile':
            return <Sun size={32} className="text-yellow-500" />;
          case 'tundra-hexatile':
            return <ShieldCheck size={32} className="text-blue-300" />;
          case 'jungle-hexatile':
            return <Trees size={32} className="text-green-800" />;
          default:
            return <Sun size={32} className="text-yellow-500" />;
        }
      
      case 'item':
        switch (element.id) {
          case 'healing-potion':
            return <Bot size={32} className="text-red-500" />;
          case 'iron-sword':
            return <Swords size={32} className="text-gray-600" />;
          case 'wooden-shield':
            return <Shield size={32} className="text-amber-700" />;
          case 'gold-coin':
            return <Gem size={32} className="text-yellow-500" />;
          default:
            return <Package size={32} className="text-gray-500" />;
        }
      
      case 'character':
        switch (element.id) {
          case 'hero-character':
            return <User size={32} className="text-blue-500" />;
          case 'goblin-character':
            return <UserSquare size={32} className="text-green-600" />;
          case 'merchant-character':
            return <Store size={32} className="text-yellow-600" />;
          default:
            return <User size={32} className="text-blue-500" />;
        }
      
      default:
        return <Leaf size={32} className="text-green-500" />;
    }
  };

  const handleSaveSprite = async (sprite: StoredSprite) => {
    try {
      const link = document.createElement('a');
      link.href = sprite.imageData;
      link.download = `${sprite.name}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      toast({
        title: 'Sprite baixado!',
        description: 'O sprite foi baixado para seu dispositivo.',
        variant: 'default'
      });
    } catch (error) {
      toast({
        title: 'Erro ao baixar',
        description: 'Não foi possível baixar o sprite.',
        variant: 'destructive'
      });
    }
  };

  const handleDeleteSprite = (spriteId: string) => {
    const success = spriteStorage.deleteSprite(spriteId);
    
    if (success) {
      setGeneratedSprites(prev => prev.filter(s => s.id !== spriteId));
      toast({
        title: 'Sprite deletado',
        description: 'O sprite foi removido com sucesso.',
        variant: 'default'
      });
    }
  };

  const handleRegenerateSprite = (sprite: StoredSprite) => {
    setSpriteDef({
      ...spriteDef,
      name: sprite.name,
      description: sprite.description,
      type: sprite.type,
      size: sprite.size,
      style: sprite.style,
      tags: sprite.tags
    });
    
    // Focar no formulário de geração
    setTimeout(() => {
      document.getElementById('sprite-form')?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handleDownloadSprite = async (sprite: StoredSprite) => {
    const link = document.createElement('a');
    link.href = sprite.imageData;
    link.download = `${sprite.name}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleAddTag = () => {
    if (newTag.trim() && !spriteDef.tags?.includes(newTag.trim())) {
      setSpriteDef({
        ...spriteDef,
        tags: [...(spriteDef.tags || []), newTag.trim()]
      });
      setNewTag('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setSpriteDef({
      ...spriteDef,
      tags: spriteDef.tags?.filter(tag => tag !== tagToRemove) || []
    });
  };

  const handleClearAllSprites = () => {
    spriteStorage.clearAllSprites();
    setGeneratedSprites([]);
    toast({
      title: 'Todos os sprites removidos',
      description: 'O armazenamento local foi limpo.',
      variant: 'default'
    });
  };


  return (
    <div className="space-y-6">

      {/* Sprite Recém-Gerado */}
      {lastGeneratedSprite && (
        <Card className="border-green-200 bg-green-50">
          <CardHeader>
            <CardTitle className="text-green-800 flex items-center gap-2">
              <Upload className="w-5 h-5" />
              Sprite Carregado com Sucesso!
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col md:flex-row gap-4 items-center">
              <div className="w-32 h-32 bg-white border border-green-300 rounded-lg flex items-center justify-center">
                <img
                  src={lastGeneratedSprite.imageData}
                  alt={lastGeneratedSprite.name}
                  className="max-w-full max-h-full object-contain"
                />
              </div>
              <div className="flex-1">
                <h4 className="font-medium text-green-900">{lastGeneratedSprite.name}</h4>
                <p className="text-sm text-green-700">{lastGeneratedSprite.description}</p>
                <div className="flex gap-2 mt-2">
                  <Badge variant="outline" className="text-xs">
                    {lastGeneratedSprite.type}
                  </Badge>
                  <Badge variant="outline" className="text-xs">
                    {lastGeneratedSprite.size}px
                  </Badge>
                </div>
                <div className="flex gap-2 mt-3">
                  <Button
                    size="sm"
                    onClick={() => handleDownloadSprite(lastGeneratedSprite)}
                    className="bg-green-600 hover:bg-green-700"
                  >
                    <Download className="w-3 h-3 mr-1" />
                    Baixar Sprite
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setLastGeneratedSprite(null)}
                  >
                    Fechar
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Seletor de Elementos do Jogo */}
      <GameElementSelector
        onElementSelect={handleElementSelect}
        selectedElement={selectedElement || undefined}
      />

      {/* Formulário de Criação */}
      {selectedElement && (
        <Card id="sprite-form">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="w-5 h-5" />
              Upload de Sprite para: {selectedElement.name}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Informações do Elemento Selecionado */}
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <h4 className="font-medium text-blue-900 mb-2">Elemento Selecionado</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div className="flex flex-col items-center justify-center p-4 bg-white border border-blue-200 rounded-lg">
                  <div className="text-lg font-medium text-blue-800 mb-2">Representação Atual</div>
                  <div className="w-16 h-16 flex items-center justify-center bg-blue-100 rounded-lg border border-blue-300">
                    {renderCurrentRepresentation(selectedElement)}
                  </div>
                  <div className="text-xs text-blue-600 mt-2 text-center">
                    Como aparece no jogo
                  </div>
                </div>
                <div className="space-y-2">
                  <div>
                    <strong>Tipo:</strong> {selectedElement.type}
                  </div>
                  <div>
                    <strong>Categoria:</strong> {selectedElement.category}
                  </div>
                  <div>
                    <strong>Renderizado como:</strong> {selectedElement.currentRepresentation}
                  </div>
                  <div>
                    <strong>Tamanho:</strong> {selectedElement.size}px
                  </div>
                </div>
                <div className="space-y-2">
                  <div>
                    <strong>Estilo:</strong> {selectedElement.style}
                  </div>
                  <div>
                    <strong>Tags:</strong> {selectedElement.tags?.join(', ') || 'Nenhuma'}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="sprite-name">Nome do Sprite</Label>
                <Input
                  id="sprite-name"
                  value={spriteDef.name}
                  onChange={(e) => setSpriteDef({ ...spriteDef, name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="sprite-type">Tipo</Label>
                <Select
                  value={spriteDef.type}
                  onValueChange={(value: 'tile' | 'hexatile' | 'item' | 'character') =>
                    setSpriteDef({ ...spriteDef, type: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tile">Tile Quadrado</SelectItem>
                    <SelectItem value="hexatile">Tile Hexagonal</SelectItem>
                    <SelectItem value="item">Item</SelectItem>
                    <SelectItem value="character">Personagem</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sprite-description">Descrição para Geração</Label>
              <Textarea
                id="sprite-description"
                value={spriteDef.description}
                onChange={(e) => setSpriteDef({ ...spriteDef, description: e.target.value })}
                rows={3}
              />
              <p className="text-xs text-gray-500">
                Esta descrição será enviada para a IA gerar o sprite. Ajuste conforme necessário.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sprite-tags">Tags (opcional)</Label>
              <div className="flex gap-2">
                <Input
                  id="sprite-tags"
                  placeholder="Adicionar tag"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleAddTag()}
                />
                <Button type="button" onClick={handleAddTag} variant="outline">
                  <Tag className="w-4 h-4" />
                </Button>
              </div>
              {spriteDef.tags && spriteDef.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {spriteDef.tags.map((tag, index) => (
                    <Badge key={index} variant="secondary" className="flex items-center gap-1">
                      {tag}
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        className="text-xs hover:text-red-500"
                      >
                        ×
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="sprite-size">Tamanho (px)</Label>
                <Select
                  value={spriteDef.size.toString()}
                  onValueChange={(value) =>
                    setSpriteDef({ ...spriteDef, size: parseInt(value) })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="16">16x16</SelectItem>
                    <SelectItem value="32">32x32</SelectItem>
                    <SelectItem value="64">64x64</SelectItem>
                    <SelectItem value="128">128x128</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="sprite-style">Estilo</Label>
                <Input
                  id="sprite-style"
                  value={spriteDef.style}
                  onChange={(e) => setSpriteDef({ ...spriteDef, style: e.target.value })}
                />
              </div>
            </div>

            <Button
              onClick={handleUploadSprite}
              disabled={isGenerating || !selectedElement}
              className="w-full"
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  Carregando Sprite...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 mr-2" />
                  Upload de Sprite para {selectedElement.name}
                </>
              )}
            </Button>

          </CardContent>
        </Card>
      )}

      {!selectedElement && (
        <Card>
          <CardContent className="p-8 text-center">
            <Palette className="w-12 h-12 mx-auto text-gray-400 mb-4" />
            <h3 className="text-lg font-medium mb-2">Selecione um Elemento do Jogo</h3>
            <p className="text-gray-500">
              Escolha um elemento acima para começar a gerar sprites correspondentes.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Sprites Gerados */}
      {generatedSprites.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Sprites Gerados ({filteredSprites.length})</CardTitle>
            <div className="flex gap-2">
              <Input
                placeholder="Buscar sprites..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-48"
              />
              <Button variant="outline" onClick={handleClearAllSprites}>
                <Trash2 className="w-4 h-4 mr-2" />
                Limpar Tudo
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSprites.map((sprite) => (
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
                      onClick={() => handleSaveSprite(sprite)}
                    >
                      <Save className="w-3 h-3" />
                    </Button>
                    
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleRegenerateSprite(sprite)}
                    >
                      <RefreshCw className="w-3 h-3" />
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
    </div>
  );
}