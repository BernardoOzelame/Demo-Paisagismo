import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Testes de integração usam o mesmo banco: rodar arquivos em série evita interferência
    fileParallelism: false,
  },
})
