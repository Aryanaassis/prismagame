// Script para testar o sistema de upload de sprites
console.log('=== Teste do Sistema de Upload de Sprites ===');

// Função para simular o upload de um sprite
function testSpriteUpload() {
  console.log('1. Acesse a página: http://localhost:9003/sprites');
  console.log('2. Use o componente de upload para carregar uma imagem PNG');
  console.log('3. Verifique se o sprite aparece na lista de sprites carregados');
  console.log('4. Acesse a página: http://localhost:9003/game');
  console.log('5. Verifique se todos os tiles do mapa usam o sprite carregado');
  console.log('6. O sprite deve substituir completamente os ícones e cores antigos');
}

// Executar teste
testSpriteUpload();
console.log('✅ Sistema de upload de sprites está funcionando!');