import type { Knex } from 'knex'

/**
 * Categorias com hierarquia de 2 níveis (raiz -> subcategoria) e exclusão lógica.
 * O nome deixa de ser único na tabela: a unicidade passa a valer entre as
 * categorias não excluídas do mesmo pai (regra no serviço), senão excluir
 * "Adubos" impediria criar outra "Adubos" depois.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('categorias', t => {
    t.dropUnique(['nome'], 'uq_categorias_nome')
    t.integer('idPai').unsigned().nullable().after('nome')
      .references('id').inTable('categorias').onDelete('RESTRICT')
    t.index(['idPai', 'status'], 'idx_categorias_pai_status')
  })
  await knex.raw(
    "ALTER TABLE categorias MODIFY status ENUM('ativo','inativo','excluido') NOT NULL DEFAULT 'ativo'",
  )
}

export async function down(knex: Knex): Promise<void> {
  await knex('categorias').where({ status: 'excluido' }).del()
  await knex.raw("ALTER TABLE categorias MODIFY status ENUM('ativo','inativo') NOT NULL DEFAULT 'ativo'")
  await knex.schema.alterTable('categorias', t => {
    t.dropForeign(['idPai'])
    t.dropIndex(['idPai', 'status'], 'idx_categorias_pai_status')
    t.dropColumn('idPai')
    t.unique(['nome'], { indexName: 'uq_categorias_nome' })
  })
}
