'use client';

import { useState } from 'react';
import { usePixellab } from '../../hooks/usePixellab';

export default function PixellabDemoPage() {
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  
  const {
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
  } = usePixellab({ apiKey });

  const handleQuickTest = async () => {
    if (!apiKey) {
      alert('Por favor, insira sua chave da API Pixellab');
      return;
    }

    const balance = await checkBalance();
    if (balance) {
      alert(`✅ API Conectada!\n💰 Créditos: ${balance.credits}\n🔄 Gerações: ${balance.generations}`);
    } else {
      alert('❌ Falha ao conectar com a API. Verifique sua chave.');
    }
  };

  const handleCreateKnight = async () => {
    await createCharacter({
      description: 'brave knight with shining armor and sword',
      name: 'Sir Gallant',
      n_directions: 8,
      size: 48,
      proportions: '{"type": "preset", "name": "heroic"}',
      outline: 'single color black outline',
      shading: 'basic shading',
      detail: 'medium detail',
      view: 'low top-down'
    });
  };

  const handleCreateOceanBeach = async () => {
    await createTileset({
      lower_description: 'deep ocean water with waves',
      upper_description: 'sandy beach with shells',
      transition_description: 'wet sand with foam',
      tile_size: { width: 16, height: 16 },
      view: 'high top-down',
      transition_size: 0.25
    });
  };

  const handleCreateStoneBlock = async () => {
    await createIsometricTile({
      description: 'stone block with moss',
      image_size: { width: 32, height: 32 },
      isometric_tile_shape: 'block',
      detail: 'medium detail'
    });
  };

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <h1 className="text-3xl font-bold mb-6">🚀 Demonstração API Pixellab v2</h1>
      
      {/* Configuração da API */}
      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">🔑 Configuração</h2>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">
              Chave da API Pixellab
            </label>
            <div className="flex gap-2">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Insira sua chave da API..."
                className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                onClick={() => setShowKey(!showKey)}
                className="px-4 py-2 bg-gray-200 rounded-md hover:bg-gray-300"
              >
                {showKey ? '👁️' : '👁️‍🗨️'}
              </button>
            </div>
            <p className="text-sm text-gray-600 mt-1">
              Obtenha sua chave em: <a href="https://pixellab.ai/account" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">pixellab.ai/account</a>
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleQuickTest}
              disabled={!apiKey}
              className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              🧪 Teste Rápido
            </button>
            
            <button
              onClick={resetJobs}
              className="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700"
            >
              🔄 Resetar
            </button>
          </div>
        </div>
      </div>

      {/* Status da API */}
      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">📊 Status da API</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className={`p-4 rounded-lg ${initialized ? 'bg-green-100 border border-green-300' : 'bg-gray-100 border border-gray-300'}`}>
            <div className="font-medium">Cliente</div>
            <div className={initialized ? 'text-green-600' : 'text-gray-600'}>
              {initialized ? '✅ Conectado' : '❌ Desconectado'}
            </div>
          </div>
          
          <div className={`p-4 rounded-lg ${characterJob.loading ? 'bg-yellow-100 border border-yellow-300' : characterJob.data ? 'bg-green-100 border border-green-300' : 'bg-gray-100 border border-gray-300'}`}>
            <div className="font-medium">Personagem</div>
            <div className={characterJob.loading ? 'text-yellow-600' : characterJob.data ? 'text-green-600' : 'text-gray-600'}>
              {characterJob.loading ? '🔄 Processando...' : characterJob.data ? '✅ Pronto' : '⏳ Aguardando'}
            </div>
          </div>
          
          <div className={`p-4 rounded-lg ${tilesetJob.loading ? 'bg-yellow-100 border border-yellow-300' : tilesetJob.data ? 'bg-green-100 border border-green-300' : 'bg-gray-100 border border-gray-300'}`}>
            <div className="font-medium">Tileset</div>
            <div className={tilesetJob.loading ? 'text-yellow-600' : tilesetJob.data ? 'text-green-600' : 'text-gray-600'}>
              {tilesetJob.loading ? '🔄 Processando...' : tilesetJob.data ? '✅ Pronto' : '⏳ Aguardando'}
            </div>
          </div>
        </div>
      </div>

      {/* Ações de Criação */}
      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">🎨 Criar Assets</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Personagem */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="font-medium mb-3">👤 Personagem</h3>
            <p className="text-sm text-gray-600 mb-3">Cavaleiro heróico com 8 direções</p>
            <button
              onClick={handleCreateKnight}
              disabled={!initialized || characterJob.loading}
              className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {characterJob.loading ? '🔄 Criando...' : '⚔️ Criar Cavaleiro'}
            </button>
            
            {characterJob.data?.download_url && (
              <div className="mt-3">
                <a 
                  href={characterJob.data.download_url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="block w-full px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 text-center"
                >
                  📥 Baixar Personagem
                </a>
              </div>
            )}
          </div>

          {/* Tileset */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="font-medium mb-3">🌊 Tileset</h3>
            <p className="text-sm text-gray-600 mb-3">Oceano → Praia com transição</p>
            <button
              onClick={handleCreateOceanBeach}
              disabled={!initialized || tilesetJob.loading}
              className="w-full px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {tilesetJob.loading ? '🔄 Criando...' : '🏖️ Criar Tileset'}
            </button>
            
            {tilesetJob.data?.download_url && (
              <div className="mt-3">
                <a 
                  href={tilesetJob.data.download_url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="block w-full px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 text-center"
                >
                  📥 Baixar Tileset
                </a>
              </div>
            )}
          </div>

          {/* Tile Isométrico */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="font-medium mb-3">🧱 Tile Isométrico</h3>
            <p className="text-sm text-gray-600 mb-3">Bloco de pedra com musgo</p>
            <button
              onClick={handleCreateStoneBlock}
              disabled={!initialized || isometricTileJob.loading}
              className="w-full px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {isometricTileJob.loading ? '🔄 Criando...' : '🏗️ Criar Tile'}
            </button>
            
            {isometricTileJob.data?.download_url && (
              <div className="mt-3">
                <a 
                  href={isometricTileJob.data.download_url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="block w-full px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 text-center"
                >
                  📥 Baixar Tile
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Informações */}
      <div className="bg-blue-50 rounded-lg shadow-md p-6">
        <h2 className="text-xl font-semibold mb-4">ℹ️ Informações</h2>
        
        <div className="space-y-3">
          <div>
            <strong>📝 Como usar:</strong>
            <ol className="list-decimal list-inside ml-4 mt-1 text-sm">
              <li>Obtenha uma chave da API em pixellab.ai/account</li>
              <li>Insira a chave no campo acima</li>
              <li>Clique em "Teste Rápido" para verificar a conexão</li>
              <li>Use os botões para criar diferentes tipos de assets</li>
              <li>Aguarde o processamento (2-5 minutos)</li>
              <li>Baixe o resultado quando estiver pronto</li>
            </ol>
          </div>
          
          <div>
            <strong>💡 Dicas:</strong>
            <ul className="list-disc list-inside ml-4 mt-1 text-sm">
              <li>Personagens levam 2-3 minutos para 4 direções, 3-5 para 8 direções</li>
              <li>Tilesets criam 16 tiles conectados automaticamente</li>
              <li>Assets são processados em background - você pode fechar a página</li>
              <li>Use a mesma chave da API para acessar seus assets no site da Pixellab</li>
            </ul>
          </div>
          
          <div>
            <strong>🔗 Links úteis:</strong>
            <ul className="list-disc list-inside ml-4 mt-1 text-sm">
              <li><a href="https://api.pixellab.ai/v2/llms.txt" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Documentação da API</a></li>
              <li><a href="https://pixellab.ai/account" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Obter chave da API</a></li>
              <li><a href="https://discord.gg/pBeyTBF8T7" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Discord da Pixellab</a></li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}