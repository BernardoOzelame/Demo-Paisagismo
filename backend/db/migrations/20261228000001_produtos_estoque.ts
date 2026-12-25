import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('produtos', t => {
    t.increments('id')
    t.integer('idProdutoMaster').unsigned().nullable()
      .references('id').inTable('produtos').onDelete('RESTRICT')
    t.integer('idCategoria').unsigned().nullable()
      .references('id').inTable('categorias').onDelete('RESTRICT')
    t.string('nome', 255).notNullable()
    t.string('codigo', 100).nullable()
    t.text('descricao').nullable()
    t.string('nomeCientifico', 255).nullable()
    t.enu('unidadeMedida', ['UN', 'KG', 'CX', 'L', 'M', 'M2', 'Saco']).notNullable().defaultTo('UN')
    t.decimal('precoCusto', 12, 2).notNullable().defaultTo(0)
    t.decimal('precoVenda', 12, 2).notNullable().defaultTo(0)
    t.boolean('controlaEstoque').notNullable().defaultTo(true)
    t.decimal('quantidade', 12, 3).notNullable().defaultTo(0)
    t.decimal('quantidadeMin', 12, 3).notNullable().defaultTo(0)
    t.decimal('quantidadeMax', 12, 3).nullable()
    t.enu('status', ['ativo', 'inativo', 'excluido']).notNullable().defaultTo('ativo')
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now())
    t.dateTime('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'))
    t.index(['status', 'nome'], 'idx_produtos_status_nome')
    t.index(['codigo'], 'idx_produtos_codigo')
  })
  await knex.raw(`
    ALTER TABLE produtos
      ADD CONSTRAINT chk_produtos_quantidade CHECK (quantidade >= 0),
      ADD CONSTRAINT chk_produtos_precos CHECK (precoCusto >= 0 AND precoVenda >= 0),
      ADD CONSTRAINT chk_produtos_min_max CHECK (quantidadeMin >= 0 AND (quantidadeMax IS NULL OR quantidadeMax >= quantidadeMin))`)

  await knex.schema.createTable('movimentacoesEstoque', t => {
    t.increments('id')
    t.integer('idProduto').unsigned().notNullable()
      .references('id').inTable('produtos').onDelete('CASCADE')
    t.enu('tipo', ['entrada', 'saida', 'ajuste']).notNullable()
    t.decimal('quantidade', 12, 3).notNullable()
    t.decimal('saldoAnterior', 12, 3).notNullable()
    t.decimal('saldoApos', 12, 3).notNullable()
    t.string('motivo', 150).nullable()
    t.integer('idUsuario').unsigned().nullable()
      .references('id').inTable('usuarios').onDelete('SET NULL')
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now())
    t.index(['idProduto', 'id'], 'idx_mov_estoque_produto')
  })

  await knex.raw('ALTER TABLE anexos MODIFY idContaPagar INT UNSIGNED NULL')
  await knex.schema.alterTable('anexos', t => {
    t.integer('idProduto').unsigned().nullable().after('idContaPagar')
      .references('id').inTable('produtos').onDelete('CASCADE')
    t.index(['idProduto', 'created_at'], 'idx_anexos_produto')
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex('anexos').whereNotNull('idProduto').del()
  await knex.schema.alterTable('anexos', t => {
    t.dropForeign(['idProduto'])
    t.dropIndex(['idProduto', 'created_at'], 'idx_anexos_produto')
    t.dropColumn('idProduto')
  })
  await knex.raw('ALTER TABLE anexos MODIFY idContaPagar INT UNSIGNED NOT NULL')
  await knex.schema.dropTableIfExists('movimentacoesEstoque')
  await knex.schema.dropTableIfExists('produtos')
}
