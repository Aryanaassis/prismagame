/**
 * Testes para o cliente Pixellab
 * 
 * Testes unitários para verificar a integração com a API Pixellab v2
 */

import { PixellabClient } from '../pixellab-client';

// Mock do fetch global
global.fetch = jest.fn();

describe('PixellabClient', () => {
  let client: PixellabClient;
  const mockApiKey = 'test-api-key';

  beforeEach(() => {
    client = new PixellabClient({
      apiKey: mockApiKey,
      baseUrl: 'https://api.pixellab.ai/v2'
    });
    
    // Reset do mock do fetch
    (fetch as jest.Mock).mockClear();
  });

  describe('Constructor', () => {
    it('deve criar uma instância com configurações padrão', () => {
      const customClient = new PixellabClient({
        apiKey: mockApiKey
      });

      expect(customClient).toBeInstanceOf(PixellabClient);
    });

    it('deve criar uma instância com configurações customizadas', () => {
      const customClient = new PixellabClient({
        apiKey: mockApiKey,
        baseUrl: 'http://localhost:8000/v2',
        timeout: 10000
      });

      expect(customClient).toBeInstanceOf(PixellabClient);
    });
  });

  describe('Public Methods', () => {
    // Testes para métodos públicos que usam makeRequest internamente
  });

  describe('getBalance', () => {
    it('deve retornar o saldo da conta', async () => {
      const mockBalanceData = {
        credits: 100,
        generations: 50
      };

      const mockResponse = {
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          data: mockBalanceData,
          error: null,
          usage: { credits_used: 0, generations_used: 0, remaining_credits: 100, remaining_generations: 50 }
        })
      };
      (fetch as jest.Mock).mockResolvedValue(mockResponse);

      const result = await client.getBalance();

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockBalanceData);
      expect(fetch).toHaveBeenCalledWith(
        'https://api.pixellab.ai/v2/balance',
        expect.objectContaining({
          method: 'GET'
        })
      );
    });
  });

  describe('createCharacter', () => {
    it('deve criar um personagem com parâmetros válidos', async () => {
      const mockCharacterData = {
        character_id: 'char-123',
        background_job_id: 'job-456'
      };

      const mockResponse = {
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          data: mockCharacterData,
          error: null,
          usage: { credits_used: 1, generations_used: 1, remaining_credits: 99, remaining_generations: 49 }
        })
      };
      (fetch as jest.Mock).mockResolvedValue(mockResponse);

      const params = {
        description: 'brave knight',
        n_directions: 8 as 8,
        size: 48
      };

      const result = await client.createCharacter(params);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockCharacterData);
      expect(fetch).toHaveBeenCalledWith(
        'https://api.pixellab.ai/v2/create-character-with-4-directions',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify(params)
        })
      );
    });
  });

  describe('createTileset', () => {
    it('deve criar um tileset com parâmetros válidos', async () => {
      const mockTilesetData = {
        tileset_id: 'tileset-123',
        background_job_id: 'job-456'
      };

      const mockResponse = {
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          data: mockTilesetData,
          error: null,
          usage: { credits_used: 1, generations_used: 1, remaining_credits: 99, remaining_generations: 49 }
        })
      };
      (fetch as jest.Mock).mockResolvedValue(mockResponse);

      const params = {
        lower_description: 'ocean water',
        upper_description: 'sandy beach',
        tile_size: { width: 16 as 16, height: 16 as 16 }
      };

      const result = await client.createTileset(params);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockTilesetData);
      expect(fetch).toHaveBeenCalledWith(
        'https://api.pixellab.ai/v2/create-tileset',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify(params)
        })
      );
    });
  });

  describe('createIsometricTile', () => {
    it('deve criar um tile isométrico com parâmetros válidos', async () => {
      const mockTileData = {
        tile_id: 'tile-123',
        background_job_id: 'job-456'
      };

      const mockResponse = {
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          data: mockTileData,
          error: null,
          usage: { credits_used: 1, generations_used: 1, remaining_credits: 99, remaining_generations: 49 }
        })
      };
      (fetch as jest.Mock).mockResolvedValue(mockResponse);

      const params = {
        description: 'stone block',
        image_size: { width: 32, height: 32 }
      };

      const result = await client.createIsometricTile(params);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockTileData);
      expect(fetch).toHaveBeenCalledWith(
        'https://api.pixellab.ai/v2/create-isometric-tile',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify(params)
        })
      );
    });
  });

  describe('Utility Methods', () => {
    describe('imageToBase64', () => {
      it('deve converter um arquivo para base64', async () => {
        // Mock de File
        const mockFile = new File(['test'], 'test.png', { type: 'image/png' });
        
        // Mock do FileReader
        const mockFileReader = {
          readAsDataURL: jest.fn(),
          result: 'data:image/png;base64,dGVzdA==',
          onload: null as any,
          onerror: null as any
        };
        
        global.FileReader = jest.fn(() => mockFileReader) as any;

        const promise = client.imageToBase64(mockFile);
        
        // Simular o evento onload
        mockFileReader.onload?.({} as any);
        
        const result = await promise;

        expect(result).toEqual({
          type: 'base64',
          base64: 'dGVzdA==',
          format: 'png'
        });
      });
    });

    describe('waitForJob', () => {
      it('deve aguardar até o job ser completado', async () => {
        const mockCheckFn = jest.fn()
          .mockResolvedValueOnce({
            success: true,
            data: { status: 'processing' },
            error: null,
            usage: { credits_used: 0, generations_used: 0, remaining_credits: 100, remaining_generations: 50 }
          })
          .mockResolvedValueOnce({
            success: true,
            data: { status: 'processing' },
            error: null,
            usage: { credits_used: 0, generations_used: 0, remaining_credits: 100, remaining_generations: 50 }
          })
          .mockResolvedValueOnce({
            success: true,
            data: { status: 'completed', result: 'success' },
            error: null,
            usage: { credits_used: 0, generations_used: 0, remaining_credits: 100, remaining_generations: 50 }
          });

        const result = await client.waitForJob(mockCheckFn, 'job-123', 100, 3);

        expect(result).toEqual({ status: 'completed', result: 'success' });
        expect(mockCheckFn).toHaveBeenCalledTimes(3);
      });

      it('deve lançar erro se o job falhar', async () => {
        const mockCheckFn = jest.fn().mockResolvedValue({
          success: true,
          data: { status: 'failed' },
          error: null,
          usage: { credits_used: 0, generations_used: 0, remaining_credits: 100, remaining_generations: 50 }
        });

        await expect(client.waitForJob(mockCheckFn, 'job-123', 100, 1))
          .rejects.toThrow('Job job-123 failed');
      });

      it('deve lançar erro se o job expirar', async () => {
        const mockCheckFn = jest.fn().mockResolvedValue({
          success: true,
          data: { status: 'processing' },
          error: null,
          usage: { credits_used: 0, generations_used: 0, remaining_credits: 100, remaining_generations: 50 }
        });

        await expect(client.waitForJob(mockCheckFn, 'job-123', 100, 1))
          .rejects.toThrow('Job job-123 timed out after 0.1 seconds');
      });
    });
  });
});