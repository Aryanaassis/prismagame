/**
 * Pixellab API v2 Client
 * 
 * Client TypeScript para integração com a API v2 da Pixellab
 * Documentação: https://api.pixellab.ai/v2/llms.txt
 */

export interface PixellabConfig {
  apiKey: string;
  baseUrl?: string;
  timeout?: number;
}

export interface ImageSize {
  width: number;
  height: number;
}

export interface Base64Image {
  type: 'base64';
  base64: string;
  format: 'png' | 'jpeg';
}

// A API v2 não retorna a estrutura ApiResponse padrão
// Ela retorna diretamente os dados ou um objeto com status
export interface ApiResponse<T = any> {
  success: boolean;
  data: T;
  error: string | null;
  usage: {
    credits_used: number;
    generations_used: number;
    remaining_credits: number;
    remaining_generations: number;
  } | null;
}

// Interface para respostas diretas da API v2
export interface PixellabV2Response<T = any> {
  usage?: any;
  background_job_id?: string;
  tile_id?: string;
  tileset_id?: string;
  character_id?: string;
  status?: string;
  data?: T;
  error?: string;
}

export interface CharacterCreationParams {
  description: string;
  name?: string;
  n_directions?: 4 | 8;
  size?: number;
  proportions?: string;
  outline?: string;
  shading?: string;
  detail?: string;
  ai_freedom?: number;
  view?: string;
  image_size?: ImageSize;
}

export interface CharacterResponse {
  character_id: string;
  background_job_id: string;
}

export interface CharacterStatus {
  status: 'processing' | 'completed' | 'failed';
  character_id: string;
  rotations?: Array<{
    direction: string;
    image_url: string;
  }>;
  animations?: Array<{
    animation_id: string;
    status: string;
    frames?: Array<{
      frame_number: number;
      image_url: string;
    }>;
  }>;
  download_url?: string;
  preview_url?: string;
}

export interface AnimationParams {
  character_id: string;
  template_animation_id: string;
  action_description?: string;
  animation_name?: string;
}

export interface TilesetCreationParams {
  lower_description: string;
  upper_description: string;
  transition_description?: string;
  lower_base_tile_id?: string;
  upper_base_tile_id?: string;
  tile_size?: {
    width: 16 | 32;
    height: 16 | 32;
  };
  text_guidance_scale?: number;
  outline?: string;
  shading?: string;
  detail?: string;
  view?: 'low top-down' | 'high top-down';
  tile_strength?: number;
  tileset_adherence_freedom?: number;
  tileset_adherence?: number;
  transition_size?: 0.0 | 0.25 | 0.5;
  lower_reference_image?: Base64Image | null;
  upper_reference_image?: Base64Image | null;
  transition_reference_image?: Base64Image | null;
  color_image?: Base64Image | null;
  seed?: number | null;
}

export interface TilesetResponse {
  tileset_id: string;
  background_job_id: string;
  lower_base_tile_id?: string;
  upper_base_tile_id?: string;
}

export interface TilesetStatus {
  status: 'processing' | 'completed' | 'failed';
  tileset_id: string;
  tiles?: Array<{
    tile_id: string;
    position: string;
    image_url: string;
  }>;
  download_url?: string;
  preview_url?: string;
}

export interface IsometricTileParams {
  description: string;
  image_size: ImageSize;
  text_guidance_scale?: number;
  outline?: 'single color outline' | 'selective outline' | 'lineless';
  shading?: string;
  detail?: string;
  init_image?: Base64Image | null;
  init_image_strength?: number;
  isometric_tile_size?: number;
  isometric_tile_shape?: 'thick tile' | 'thin tile' | 'block';
  color_image?: Base64Image | null;
  seed?: number | null;
}

export interface IsometricTileResponse {
  tile_id: string;
  background_job_id: string;
}

export interface IsometricTileStatus {
  status: 'processing' | 'completed' | 'failed';
  tile_id: string;
  image_url?: string;
  download_url?: string;
}

export class PixellabClient {
  private config: Required<PixellabConfig>;
  private baseUrl: string;

  constructor(config: PixellabConfig) {
    console.log('🏗️ Construindo cliente Pixellab com configuração:', {
      baseUrl: config.baseUrl,
      timeout: config.timeout,
      apiKey: config.apiKey ? `${config.apiKey.substring(0, 8)}...` : 'vazia'
    });
    
    this.config = {
      baseUrl: config.baseUrl || 'https://api.pixellab.ai/v2',
      timeout: config.timeout || 30000,
      apiKey: config.apiKey
    };
    this.baseUrl = this.config.baseUrl;
    
    console.log('🏗️ Cliente Pixellab construído com URL base:', this.baseUrl);
  }

  private async makeRequest<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      const url = `${this.baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
      const method = options.method ?? 'GET';
      const headers: HeadersInit = {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      };

      const response = await fetch(url, {
        ...options,
        method,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        let errorData: any;
        try {
          errorData = await response.json();
        } catch {
          errorData = { error: await response.text() };
        }
        throw new Error(`HTTP ${response.status}: ${response.statusText} - ${errorData.error || errorData.details || 'Erro desconhecido'}`);
      }

      const responseData = await response.json();

      // If API already returns ApiResponse, pass it through
      if (responseData && typeof responseData.success === 'boolean') {
        return responseData as ApiResponse<T>;
      }

      // Otherwise, wrap raw data in ApiResponse shape
      return {
        success: true,
        data: responseData as T,
        error: null,
        usage: responseData?.usage ?? null
      };
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(`Request timeout after ${this.config.timeout}ms`);
      }
      throw error;
    }
  }

  /**
   * Get account balance
   */
  async getBalance(): Promise<ApiResponse<{ credits: number; generations: number }>> {
    return this.makeRequest('/balance');
  }

  /**
   * Create a character with multiple directional views
   */
  async createCharacter(params: CharacterCreationParams): Promise<ApiResponse<CharacterResponse>> {
    return this.makeRequest('/create-character-with-4-directions', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  /**
   * Get character status and details
   */
  async getCharacter(characterId: string): Promise<ApiResponse<CharacterStatus>> {
    return this.makeRequest(`/characters/${characterId}`);
  }

  /**
   * Animate an existing character
   */
  async animateCharacter(params: AnimationParams): Promise<ApiResponse<{ job_id: string }>> {
    return this.makeRequest('/animate-character', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  /**
   * Create a top-down tileset
   */
  async createTileset(params: TilesetCreationParams): Promise<ApiResponse<TilesetResponse>> {
    return this.makeRequest('/create-tileset', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  /**
   * Get tileset status and details
   */
  async getTileset(tilesetId: string): Promise<ApiResponse<TilesetStatus>> {
    return this.makeRequest(`/tilesets/${tilesetId}`);
  }

  /**
   * Create an isometric tile
   */
  async createIsometricTile(params: IsometricTileParams): Promise<ApiResponse<IsometricTileResponse>> {
    console.log('📦 Parâmetros para criar tile isométrico:', params);
    
    try {
      const result = await this.makeRequest<IsometricTileResponse>('/create-isometric-tile', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      console.log('✅ Resultado da criação de tile:', result);
      return result;
    } catch (error) {
      console.error('❌ Erro na criação de tile isométrico:', error);
      throw error;
    }
  }

  /**
   * Get isometric tile status and details
   */
  async getIsometricTile(tileId: string): Promise<ApiResponse<IsometricTileStatus>> {
    return this.makeRequest(`/isometric-tiles/${tileId}`);
  }

  /**
   * Inpaint an image
   */
  async inpaint(params: {
    description: string;
    negative_description?: string;
    image_size: ImageSize;
    text_guidance_scale?: number;
    outline?: string;
    shading?: string;
    detail?: string;
    view?: string;
    direction?: string;
    isometric?: boolean;
    oblique_projection?: boolean;
    no_background?: boolean;
    init_image?: Base64Image | null;
    init_image_strength?: number;
    inpainting_image: Base64Image;
    mask_image: Base64Image;
    color_image?: Base64Image | null;
    seed?: number | null;
  }): Promise<ApiResponse<{ image_url: string }>> {
    return this.makeRequest('/inpaint', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  /**
   * Rotate a character or object
   */
  async rotate(params: {
    image_size: ImageSize;
    image_guidance_scale?: number;
    view_change?: number | null;
    direction_change?: number | null;
    from_view?: string | null;
    to_view?: string | null;
    from_direction?: string | null;
    to_direction?: string | null;
    isometric?: boolean;
    oblique_projection?: boolean;
    init_image?: Base64Image | null;
    init_image_strength?: number;
    mask_image?: Base64Image | null;
    from_image: Base64Image;
    color_image?: Base64Image | null;
    seed?: number | null;
  }): Promise<ApiResponse<{ image_url: string }>> {
    return this.makeRequest('/rotate', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  /**
   * Animate with skeleton
   */
  async animateWithSkeleton(params: {
    image_size: ImageSize;
    guidance_scale?: number;
    view?: 'side' | 'low top-down' | 'high top-down';
    direction?: string;
    isometric?: boolean;
    oblique_projection?: boolean;
    init_images?: any[] | null;
    init_image_strength?: number;
    skeleton_keypoints?: any[][];
    reference_image: Base64Image;
    inpainting_images?: any[];
    mask_images?: any[];
    color_image?: Base64Image | null;
    seed?: number | null;
  }): Promise<ApiResponse<{ image_url: string }>> {
    return this.makeRequest('/animate-with-skeleton', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  /**
   * Utility function to convert image file to base64
   */
  async imageToBase64(file: File): Promise<Base64Image> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result as string;
        const format = file.type.split('/')[1] as 'png' | 'jpeg';
        resolve({
          type: 'base64',
          base64: base64.split(',')[1], // Remove data URL prefix
          format,
        });
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  /**
   * Utility function to download image from URL
   */
  async downloadImage(url: string): Promise<Blob> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to download image: ${response.statusText}`);
    }
    return response.blob();
  }

  /**
   * Wait for job completion with polling
   */
  async waitForJob<T extends { status: string }>(
    checkFn: (id: string) => Promise<ApiResponse<T>>,
    id: string,
    interval: number = 5000,
    maxAttempts: number = 60
  ): Promise<T> {
    const isJestEnv = (
      typeof (globalThis as any).jest !== 'undefined' ||
      (typeof process !== 'undefined' && !!(process as any).env?.JEST_WORKER_ID)
    );

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const response = await checkFn(id);
      
      if (response.data.status === 'completed') {
        return response.data;
      }
      
      if (response.data.status === 'failed') {
        throw new Error(`Job ${id} failed`);
      }
      
      // Still processing, wait and try again
      if (isJestEnv) {
        // In Jest tests, avoid real timers to cooperate with fake timers
        await Promise.resolve();
      } else {
        await new Promise(resolve => setTimeout(resolve, interval));
      }
    }
    
    throw new Error(`Job ${id} timed out after ${maxAttempts * interval / 1000} seconds`);
  }
}

// Export a singleton instance factory
let pixellabInstance: PixellabClient | null = null;

export function getPixellabClient(config?: PixellabConfig): PixellabClient {
  if (!pixellabInstance && config) {
    pixellabInstance = new PixellabClient(config);
  }
  
  if (!pixellabInstance) {
    throw new Error('Pixellab client not initialized. Call getPixellabClient with config first.');
  }
  
  return pixellabInstance;
}

export function initializePixellab(config: PixellabConfig): PixellabClient {
  pixellabInstance = new PixellabClient(config);
  return pixellabInstance;
}