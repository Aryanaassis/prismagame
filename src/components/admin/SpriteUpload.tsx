'use client';

import React, { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { spriteStorage, StoredSprite } from '@/lib/sprite-storage';
import { Upload, FileImage, Tag, X, CheckCircle } from 'lucide-react';

interface SpriteUploadProps {
  onSpriteUploaded?: (sprite: StoredSprite) => void;
  onSuccess?: (spriteData: any) => void;
  onCancel?: () => void;
  elementName?: string;
  elementType?: string;
}

export default function SpriteUpload({
  onSpriteUploaded,
  onSuccess,
  onCancel,
  elementName,
  elementType
}: SpriteUploadProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [uploadData, setUploadData] = useState({
    name: elementName || '',
    description: elementName ? `Sprite para ${elementName}` : '',
    type: (elementType as 'tile' | 'hexatile' | 'item' | 'character') || 'tile',
    tags: elementType ? [elementType] : [] as string[],
  });
  
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [newTag, setNewTag] = useState('');

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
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

    setSelectedFile(file);
    
    // Criar preview
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);

    // Preencher nome automaticamente se estiver vazio
    if (!uploadData.name) {
      const fileName = file.name.replace(/\.[^/.]+$/, ""); // Remove extensão
      setUploadData(prev => ({ ...prev, name: fileName }));
    }
  };

  const handleAddTag = () => {
    if (newTag.trim() && !uploadData.tags.includes(newTag.trim())) {
      setUploadData(prev => ({
        ...prev,
        tags: [...prev.tags, newTag.trim()]
      }));
      setNewTag('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setUploadData(prev => ({
      ...prev,
      tags: prev.tags.filter(tag => tag !== tagToRemove)
    }));
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      toast({
        title: 'Nenhum arquivo selecionado',
        description: 'Por favor, selecione um arquivo de imagem.',
        variant: 'destructive'
      });
      return;
    }

    if (!uploadData.name.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Por favor, informe um nome para o sprite.',
        variant: 'destructive'
      });
      return;
    }

    setIsUploading(true);

    try {
      // Converter arquivo para base64
      const imageData = await fileToBase64(selectedFile);

      // Salvar no armazenamento local
      const spriteData = {
        name: uploadData.name,
        description: uploadData.description || `Sprite ${uploadData.name}`,
        type: uploadData.type,
        size: 32, // Tamanho padrão
        style: 'uploaded sprite',
        imageData,
        tags: uploadData.tags,
        filePath: `/sprites/${uploadData.type}s/${uploadData.name}.${selectedFile.name.split('.').pop()}`
      };

      const savedSprite = await spriteStorage.saveSprite(spriteData);

      toast({
        title: '🎉 Sprite carregado com sucesso!',
        description: 'O sprite foi adicionado ao armazenamento local.',
        variant: 'default'
      });

      // Limpar formulário
      setUploadData({
        name: '',
        description: '',
        type: 'tile',
        tags: [],
      });
      setSelectedFile(null);
      setPreviewUrl(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Chamar callbacks
      if (onSpriteUploaded) {
        onSpriteUploaded(savedSprite);
      }
      if (onSuccess) {
        onSuccess(savedSprite);
      }

    } catch (error) {
      console.error('Erro ao fazer upload:', error);
      toast({
        title: 'Erro no upload',
        description: 'Não foi possível processar o arquivo.',
        variant: 'destructive'
      });
    } finally {
      setIsUploading(false);
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const handleClearSelection = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Upload className="w-5 h-5" />
          Upload de Sprite
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Seletor de Arquivo */}
        <div className="space-y-2">
          <Label htmlFor="sprite-file">Arquivo de Imagem</Label>
          <div className="flex gap-2">
            <Input
              ref={fileInputRef}
              id="sprite-file"
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/gif,image/svg+xml"
              onChange={handleFileSelect}
              className="flex-1"
            />
            {selectedFile && (
              <Button variant="outline" onClick={handleClearSelection}>
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>
          <p className="text-xs text-gray-500">
            Formatos suportados: PNG, JPEG, GIF, SVG (máx. 5MB)
          </p>
        </div>

        {/* Preview da Imagem */}
        {previewUrl && (
          <div className="border rounded-lg p-4">
            <h4 className="font-medium text-sm mb-2">Preview</h4>
            <div className="flex items-center gap-4">
              <div className="w-32 h-32 bg-gray-100 border rounded flex items-center justify-center">
                <img
                  src={previewUrl}
                  alt="Preview"
                  className="max-w-full max-h-full object-contain"
                />
              </div>
              <div className="flex-1">
                <p className="text-sm text-gray-600">
                  <strong>Arquivo:</strong> {selectedFile?.name}
                </p>
                <p className="text-sm text-gray-600">
                  <strong>Tamanho:</strong> {formatFileSize(selectedFile?.size || 0)}
                </p>
                <p className="text-sm text-gray-600">
                  <strong>Tipo:</strong> {selectedFile?.type}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Informações do Sprite */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="sprite-name">Nome do Sprite *</Label>
            <Input
              id="sprite-name"
              value={uploadData.name}
              onChange={(e) => setUploadData(prev => ({ ...prev, name: e.target.value }))}
              placeholder="Ex: Grama Verde, Espada de Ferro"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="sprite-type">Tipo *</Label>
            <Select
              value={uploadData.type}
              onValueChange={(value: 'tile' | 'hexatile' | 'item' | 'character') =>
                setUploadData(prev => ({ ...prev, type: value }))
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
          <Label htmlFor="sprite-description">Descrição (opcional)</Label>
          <Textarea
            id="sprite-description"
            value={uploadData.description}
            onChange={(e) => setUploadData(prev => ({ ...prev, description: e.target.value }))}
            placeholder="Descreva o sprite para facilitar a busca..."
            rows={2}
          />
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
          {uploadData.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {uploadData.tags.map((tag, index) => (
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

        <div className="flex gap-2">
          {onCancel && (
            <Button
              variant="outline"
              onClick={onCancel}
              disabled={isUploading}
              className="flex-1"
            >
              Cancelar
            </Button>
          )}
          <Button
            onClick={handleUpload}
            disabled={isUploading || !selectedFile || !uploadData.name.trim()}
            className={onCancel ? "flex-1" : "w-full"}
          >
            {isUploading ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                Carregando...
              </>
            ) : (
              <>
                <CheckCircle className="w-4 h-4 mr-2" />
                Adicionar Sprite
              </>
            )}
          </Button>
        </div>

        {!selectedFile && (
          <div className="text-center p-6 border-2 border-dashed border-gray-300 rounded-lg">
            <FileImage className="w-12 h-12 mx-auto text-gray-400 mb-2" />
            <p className="text-sm text-gray-500">
              Selecione um arquivo de imagem para começar
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Função auxiliar para formatar tamanho de arquivo
function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}