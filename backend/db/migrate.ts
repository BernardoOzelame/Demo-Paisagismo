/**
 * CLI mínima de banco: `latest`, `rollback` ou `seed`.
 * Usa a API programática do Knex para funcionar igual com tsx (dev) e com o
 * JavaScript compilado (produção/Docker), sem depender de ts-node.
 */
import { criarKnex } from './knex'

async function main() {
  const comando = process.argv[2] ?? 'latest'
  const db = criarKnex()
  try {
    if (comando === 'latest') {
      const [lote, arquivos] = await db.migrate.latest()
      console.log(arquivos.length ? `Lote ${lote}: ${arquivos.join(', ')}` : 'Banco já está atualizado.')
    } else if (comando === 'rollback') {
      const [lote, arquivos] = await db.migrate.rollback()
      console.log(arquivos.length ? `Revertido lote ${lote}: ${arquivos.join(', ')}` : 'Nada para reverter.')
    } else if (comando === 'seed') {
      const [arquivos] = await db.seed.run()
      console.log(`Seeds executados: ${arquivos.join(', ')}`)
    } else {
      throw new Error(`Comando desconhecido: ${comando}. Use latest, rollback ou seed.`)
    }
  } finally {
    await db.destroy()
  }
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
