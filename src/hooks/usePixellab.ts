/**
 * Hook React para integração com a API Pixellab
 * 
 * Fornece uma interface React-friendly para gerar assets de pixel art
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { 
  PixellabClient, 
  CharacterCreationParams, 
  TilesetCreationParams,
  IsometricTileParams,
  CharacterStatus,
  TilesetStatus,
  IsometricTileStatus
} from '../lib/pixellab-client';

interface UsePixellabOptions {
  apiKey: string;
  baseUrl?: string;
  timeout?: number;
}

interface JobState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  progress?: number;
}

interface UsePixellabReturn {
  // Estado do cliente
  client: PixellabClient | null;
  initialized: boolean;
  
  // Estados dos jobs
  characterJob: JobState<CharacterStatus>;
  tilesetJob: JobState<TilesetStatus>;
  isometricTileJob: JobState<IsometricTileStatus>;
  
  // Funções de criação
  createCharacter: (params: CharacterCreationParams) => Promise<void>;
  createTileset: (params: TilesetCreationParams) => Promise<void>;
  createIsometricTile: (params: IsometricTileParams) => Promise<void>;
  
  // Funções utilitárias
  checkBalance: () => Promise<{
    credits: number;
    generations: number;
  } | null>;
  resetJobs: () => void;
}

/**
 * Hook para usar a API Pixellab em componentes React
 */
export function usePixellab(options: UsePixellabOptions): UsePixellabReturn {
  const [client, setClient] = useState<PixellabClient | null>(null);
  const [initialized, setInitialized] = useState(false);
  
  const [characterJob, setCharacterJob] = useState<JobState<CharacterStatus>>({
    data: null,
    loading: false,
    error: null
  });
  
  const [tilesetJob, setTilesetJob] = useState<JobState<TilesetStatus>>({
    data: null,
    loading: false,
    error: null
  });
  
  const [isometricTileJob, setIsometricTileJob] = useState<JobState<IsometricTileStatus>>({
    data: null,
    loading: false,
    error: null
  });
  
  const pollingIntervals = useRef<{
    character?: NodeJS.Timeout;
    tileset?: NodeJS.Timeout;
    isometric?: NodeJS.Timeout;
  }>({});

  // Inicializar cliente
  const initializeClient = useCallback(() => {
    try {
      console.log('🔄 Inicializando cliente Pixellab...');
      console.log('📝 Configuração:', {
        apiKey: options.apiKey ? `${options.apiKey.substring(0, 8)}...` : 'vazia',
        baseUrl: options.baseUrl,
        timeout: options.timeout
      });
      
      // Verificar se a chave da API está presente
      if (!options.apiKey) {
        console.error('❌ Chave da API não fornecida');
        setInitialized(false);
        return;
      }
      
      const newClient = new PixellabClient(options);
      setClient(newClient);
      setInitialized(true);
      console.log('✅ Cliente Pixellab inicializado com sucesso');
    } catch (error) {
      console.error('❌ Erro ao inicializar cliente Pixellab:', error);
      setInitialized(false);
    }
  }, [options.apiKey, options.baseUrl, options.timeout]);

  // Inicializar automaticamente quando o hook é montado
  useEffect(() => {
    initializeClient();
  }, [options.apiKey, options.baseUrl, options.timeout]);

  // Limpar polling intervals
  const clearPollingIntervals = useCallback(() => {
    Object.values(pollingIntervals.current).forEach(interval => {
      if (interval) clearInterval(interval);
    });
    pollingIntervals.current = {};
  }, []);

  // Função para verificar saldo
  const checkBalance = useCallback(async (): Promise<{
    credits: number;
    generations: number;
  } | null> => {
    if (!client) {
      throw new Error('Cliente Pixellab não inicializado');
    }

    try {
      const response = await client.getBalance();
      if (response.success) {
        return response.data;
      } else {
        throw new Error(response.error || 'Erro desconhecido ao verificar saldo');
      }
    } catch (error) {
      console.error('❌ Erro ao verificar saldo:', error);
      return null;
    }
  }, [client]);

  // Função para criar personagem
  const createCharacter = useCallback(async (params: CharacterCreationParams) => {
    if (!client) {
      throw new Error('Cliente Pixellab não inicializado');
    }

    setCharacterJob(prev => ({ ...prev, loading: true, error: null }));

    try {
      const response = await client.createCharacter(params);
      
      if (!response.success) {
        throw new Error(response.error || 'Erro desconhecido ao criar personagem');
      }

      const characterId = response.data.character_id;
      
      // Iniciar polling para verificar status
      const pollCharacterStatus = async () => {
        try {
          const statusResponse = await client.getCharacter(characterId);
          
          if (statusResponse.success) {
            setCharacterJob(prev => ({
              ...prev,
              data: statusResponse.data,
              loading: statusResponse.data.status === 'processing',
              progress: statusResponse.data.status === 'processing' ? 50 : 100
            }));

            // Se ainda está processando, continuar polling
            if (statusResponse.data.status === 'processing') {
              pollingIntervals.current.character = setTimeout(pollCharacterStatus, 5000);
            } else {
              // Processamento concluído
              clearTimeout(pollingIntervals.current.character);
              delete pollingIntervals.current.character;
            }
          } else {
            throw new Error(statusResponse.error || 'Erro ao verificar status do personagem');
          }
        } catch (error) {
          setCharacterJob(prev => ({
            ...prev,
            loading: false,
            error: error instanceof Error ? error.message : 'Erro desconhecido'
          }));
          clearTimeout(pollingIntervals.current.character);
          delete pollingIntervals.current.character;
        }
      };

      // Iniciar primeiro polling
      pollingIntervals.current.character = setTimeout(pollCharacterStatus, 2000);
      
    } catch (error) {
      setCharacterJob(prev => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      }));
    }
  }, [client]);

  // Função para criar tileset
  const createTileset = useCallback(async (params: TilesetCreationParams) => {
    if (!client) {
      throw new Error('Cliente Pixellab não inicializado');
    }

    setTilesetJob(prev => ({ ...prev, loading: true, error: null }));

    try {
      const response = await client.createTileset(params);
      
      if (!response.success) {
        throw new Error(response.error || 'Erro desconhecido ao criar tileset');
      }

      const tilesetId = response.data.tileset_id;
      
      // Iniciar polling para verificar status
      const pollTilesetStatus = async () => {
        try {
          const statusResponse = await client.getTileset(tilesetId);
          
          if (statusResponse.success) {
            setTilesetJob(prev => ({
              ...prev,
              data: statusResponse.data,
              loading: statusResponse.data.status === 'processing',
              progress: statusResponse.data.status === 'processing' ? 50 : 100
            }));

            // Se ainda está processando, continuar polling
            if (statusResponse.data.status === 'processing') {
              pollingIntervals.current.tileset = setTimeout(pollTilesetStatus, 5000);
            } else {
              // Processamento concluído
              clearTimeout(pollingIntervals.current.tileset);
              delete pollingIntervals.current.tileset;
            }
          } else {
            throw new Error(statusResponse.error || 'Erro ao verificar status do tileset');
          }
        } catch (error) {
          setTilesetJob(prev => ({
            ...prev,
            loading: false,
            error: error instanceof Error ? error.message : 'Erro desconhecido'
          }));
          clearTimeout(pollingIntervals.current.tileset);
          delete pollingIntervals.current.tileset;
        }
      };

      // Iniciar primeiro polling
      pollingIntervals.current.tileset = setTimeout(pollTilesetStatus, 2000);
      
    } catch (error) {
      setTilesetJob(prev => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      }));
    }
  }, [client]);

  // Função para criar tile isométrico
  const createIsometricTile = useCallback(async (params: IsometricTileParams) => {
    if (!client) {
      console.error('❌ Cliente Pixellab não inicializado');
      throw new Error('Cliente Pixellab não inicializado');
    }

    console.log('🔄 Iniciando criação de tile isométrico...', params);
    setIsometricTileJob(prev => ({ ...prev, loading: true, error: null }));

    try {
      const response = await client.createIsometricTile(params);
      console.log('✅ Resposta da criação de tile:', response);
      
      if (!response.success) {
        console.error('❌ Erro na resposta da API:', response.error);
        throw new Error(response.error || 'Erro desconhecido ao criar tile isométrico');
      }

      // A resposta da API v2 retorna diretamente o tile_id e background_job_id
      const tileId = response.data.tile_id;
      const backgroundJobId = response.data.background_job_id;
      console.log(`📝 Tile criado: ID=${tileId}, Job=${backgroundJobId}`);
      
      // Iniciar polling para verificar status
      const pollTileStatus = async () => {
        try {
          console.log(`🔄 Verificando status do tile ${tileId}...`);
          const statusResponse = await client.getIsometricTile(tileId);
          console.log(`📊 Status do tile ${tileId}:`, statusResponse);
          
          if (statusResponse.success) {
            setIsometricTileJob(prev => ({
              ...prev,
              data: statusResponse.data,
              loading: statusResponse.data.status === 'processing',
              progress: statusResponse.data.status === 'processing' ? 50 : 100
            }));

            // Se ainda está processando, continuar polling
            if (statusResponse.data.status === 'processing') {
              console.log(`⏳ Tile ${tileId} ainda processando, aguardando...`);
              pollingIntervals.current.isometric = setTimeout(pollTileStatus, 5000);
            } else {
              // Processamento concluído
              console.log(`✅ Tile ${tileId} processamento concluído`);
              clearTimeout(pollingIntervals.current.isometric);
              delete pollingIntervals.current.isometric;
            }
          } else {
            console.error(`❌ Erro no status do tile ${tileId}:`, statusResponse.error);
            throw new Error(statusResponse.error || 'Erro ao verificar status do tile');
          }
        } catch (error) {
          console.error(`❌ Erro ao verificar status do tile ${tileId}:`, error);
          setIsometricTileJob(prev => ({
            ...prev,
            loading: false,
            error: error instanceof Error ? error.message : 'Erro desconhecido'
          }));
          clearTimeout(pollingIntervals.current.isometric);
          delete pollingIntervals.current.isometric;
        }
      };

      // Iniciar primeiro polling
      console.log(`⏰ Iniciando polling para tile ${tileId} em 2 segundos...`);
      pollingIntervals.current.isometric = setTimeout(pollTileStatus, 2000);
      
    } catch (error) {
      console.error('❌ Erro ao criar tile isométrico:', error);
      setIsometricTileJob(prev => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      }));
    }
  }, [client]);

  // Função para resetar todos os jobs
  const resetJobs = useCallback(() => {
    setCharacterJob({ data: null, loading: false, error: null });
    setTilesetJob({ data: null, loading: false, error: null });
    setIsometricTileJob({ data: null, loading: false, error: null });
    clearPollingIntervals();
  }, [clearPollingIntervals]);

  // Limpar polling intervals quando o componente desmontar
  useEffect(() => {
    return () => {
      clearPollingIntervals();
    };
  }, [clearPollingIntervals]);

  return {
    client,
    initialized,
    characterJob,
    tilesetJob,
    isometricTileJob,
    createCharacter,
    createTileset,
    createIsometricTile,
    checkBalance,
    resetJobs
  };
}

/**
 * Hook simplificado para uso rápido
 */
export function usePixellabSimple(apiKey: string) {
  return usePixellab({ apiKey });
}

export default usePixellab;