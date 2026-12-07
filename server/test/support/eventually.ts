/**
 * Espera uma condição ficar verdadeira (polling curto), com prazo. Substitui esperas fixas de relógio,
 * que falham sob carga (CI, cobertura) sem que o código esteja errado. Não é retry: estourou o prazo, falha.
 */
export async function eventually(condition: () => boolean, { timeoutMs = 3_000, everyMs = 5 } = {}): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`condição não satisfeita em ${timeoutMs} ms`);
    await new Promise((r) => setTimeout(r, everyMs));
  }
}
