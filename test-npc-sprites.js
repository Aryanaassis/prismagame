/**
 * Script de teste para verificar sprites de NPCs
 * Execute este script no console do navegador para testar
 */

// Função para testar sprites de NPCs
function testNPCSprites() {
  console.log('=== Teste de Sprites de NPCs ===');
  
  // IDs de sprite disponíveis no catálogo
  const availableSprites = [
    'character-merchant',
    'character-warrior', 
    'character-mage',
    'character-player'
  ];
  
  console.log('Sprites disponíveis no catálogo:');
  availableSprites.forEach(spriteId => {
    const spriteDef = getSprite(spriteId);
    if (spriteDef) {
      console.log(`✅ ${spriteId}: ${spriteDef.path}`);
    } else {
      console.log(`❌ ${spriteId}: NÃO ENCONTRADO`);
    }
  });
  
  // Testar mapeamento de profissões para sprites
  console.log('\n=== Mapeamento de Profissões ===');
  const testNPCs = [
    { profession: 'Merchant', expected: 'character-merchant' },
    { profession: 'Guard', expected: 'character-warrior' },
    { profession: 'Blacksmith', expected: 'character-warrior' },
    { profession: 'Herbalist', expected: 'character-mage' },
    { profession: 'Mystic', expected: 'character-mage' }
  ];
  
  testNPCs.forEach(npc => {
    let spriteId = '';
    switch (npc.profession) {
      case 'Merchant': spriteId = 'character-merchant'; break;
      case 'Guard': spriteId = 'character-warrior'; break;
      case 'Blacksmith': spriteId = 'character-warrior'; break;
      case 'Herbalist': spriteId = 'character-mage'; break;
      case 'Mystic': spriteId = 'character-mage'; break;
      default: spriteId = 'character-player';
    }
    
    const spriteDef = getSprite(spriteId);
    if (spriteDef) {
      console.log(`✅ ${npc.profession} → ${spriteId}: ${spriteDef.path}`);
    } else {
      console.log(`❌ ${npc.profession} → ${spriteId}: SPRITE NÃO ENCONTRADO`);
    }
  });
  
  // Verificar sprites locais
  console.log('\n=== Sprites Locais Carregados ===');
  const localSprites = getLocalSprites();
  if (localSprites.length > 0) {
    console.log(`✅ ${localSprites.length} sprites locais encontrados:`);
    localSprites.forEach(sprite => {
      console.log(`   - ${sprite.id}: ${sprite.path.substring(0, 50)}...`);
    });
  } else {
    console.log('ℹ️  Nenhum sprite local encontrado');
  }
  
  console.log('\n=== Instruções de Teste ===');
  console.log('1. Acesse /admin para fazer upload de sprites de NPCs');
  console.log('2. Use a categoria "NPCs" para fazer upload específico');
  console.log('3. IDs de sprite para NPCs: npc-merchant, npc-guard, npc-blacksmith, npc-herbalist, npc-mystic');
  console.log('4. Após upload, os NPCs devem usar os sprites carregados automaticamente');
}

// Executar teste se estiver no navegador
if (typeof window !== 'undefined') {
  // Aguardar carregamento da página
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', testNPCSprites);
  } else {
    testNPCSprites();
  }
} else {
  console.log('Execute este script no console do navegador');
}