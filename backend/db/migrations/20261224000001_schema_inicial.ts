import type { Knex } from 'knex'

/**
 * Schema inicial do Paisagismo Demo.
 *
 * Diferenças em relação ao sistema original (intencionais):
 * - chaves estrangeiras reais (o original não tinha FKs na maioria das tabelas);
 * - contasPagar.status não guarda mais 'atrasado': o atraso é calculado na
 *   leitura a partir de dataVencimento, então nunca fica desatualizado;
 * - anexos apontam para a conta via FK (idContaPagar) em vez de um par
 *   polimórfico tipoReferencia/idReferencia sem integridade.
 */

function timestamps(knex: Knex, t: Knex.CreateTableBuilder) {
  t.dateTime('created_at').notNullable().defaultTo(knex.fn.now())
  t.dateTime('updated_at')
    .notNullable()
    .defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'))
}

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('usuarios', t => {
    t.increments('id')
    t.string('nome', 150).notNullable()
    t.string('email', 255).notNullable().unique('uq_usuarios_email')
    t.string('senha', 255).notNullable()
    t.enu('status', ['ativo', 'inativo']).notNullable().defaultTo('ativo')
    timestamps(knex, t)
  })

  await knex.schema.createTable('clientes', t => {
    t.increments('id')
    t.enu('tipo', ['fisica', 'juridica']).notNullable().defaultTo('fisica')
    t.string('nome', 255).notNullable()
    t.string('cpfcnpj', 20).nullable()
    t.string('telefone', 20).nullable()
    t.string('whatsapp', 20).nullable()
    t.string('email', 255).nullable()
    t.text('observacao').nullable()
    t.enu('status', ['ativo', 'inativo', 'excluido']).notNullable().defaultTo('ativo')
    timestamps(knex, t)
    t.index(['status', 'nome'], 'idx_clientes_status_nome')
  })

  await knex.schema.createTable('enderecos', t => {
    t.increments('id')
    t.integer('idCliente').unsigned().notNullable()
      .references('id').inTable('clientes').onDelete('CASCADE')
    t.string('cep', 10).notNullable()
    t.string('logradouro', 255).notNullable()
    t.string('numero', 20).notNullable()
    t.string('complemento', 255).nullable()
    t.string('bairro', 150).notNullable()
    t.string('cidade', 150).notNullable()
    t.string('uf', 2).notNullable()
    t.string('referencia', 255).nullable()
    t.boolean('principal').notNullable().defaultTo(true)
    t.enu('status', ['ativo', 'excluido']).notNullable().defaultTo('ativo')
    timestamps(knex, t)
  })

  await knex.schema.createTable('categorias', t => {
    t.increments('id')
    t.string('nome', 100).notNullable().unique('uq_categorias_nome')
    t.enu('status', ['ativo', 'inativo']).notNullable().defaultTo('ativo')
    timestamps(knex, t)
  })

  await knex.schema.createTable('contasPagarRecorrencias', t => {
    t.increments('id')
    t.integer('idCategoria').unsigned().nullable()
      .references('id').inTable('categorias').onDelete('SET NULL')
    t.string('descricao', 250).notNullable()
    t.decimal('valor', 10, 2).notNullable()
    t.enu('frequencia', ['semanal', 'mensal', 'anual']).notNullable().defaultTo('mensal')
    // semanal: 0 (domingo) a 6 (sábado); mensal/anual: 1 a 31
    t.tinyint('diaVencimento').notNullable()
    t.tinyint('mesVencimento').nullable()
    t.integer('diasAntecedencia').notNullable().defaultTo(0)
    t.date('dataInicio').notNullable()
    t.date('dataFim').nullable()
    t.text('observacao').nullable()
    t.enu('status', ['ativo', 'inativo']).notNullable().defaultTo('ativo')
    timestamps(knex, t)
    t.index(['status'], 'idx_recorrencias_status')
  })

  await knex.schema.createTable('contasPagar', t => {
    t.increments('id')
    t.integer('idCategoria').unsigned().nullable()
      .references('id').inTable('categorias').onDelete('SET NULL')
    t.integer('idRecorrencia').unsigned().nullable()
      .references('id').inTable('contasPagarRecorrencias').onDelete('SET NULL')
    t.string('descricao', 250).notNullable()
    t.decimal('valor', 10, 2).notNullable()
    t.date('dataVencimento').notNullable()
    t.date('dataPagamento').nullable()
    t.enu('status', ['pendente', 'pago', 'cancelado']).notNullable().defaultTo('pendente')
    t.text('observacao').nullable()
    timestamps(knex, t)
    // Garante no banco que uma recorrência gera no máximo uma conta por vencimento.
    // É isso que torna a geração idempotente mesmo com execuções concorrentes.
    t.unique(['idRecorrencia', 'dataVencimento'], { indexName: 'uq_contasPagar_recorrencia_vencimento' })
    t.index(['dataVencimento'], 'idx_contasPagar_vencimento')
    t.index(['status', 'dataVencimento'], 'idx_contasPagar_status_vencimento')
  })

  await knex.schema.createTable('anexos', t => {
    t.increments('id')
    t.integer('idContaPagar').unsigned().notNullable()
      .references('id').inTable('contasPagar').onDelete('CASCADE')
    t.string('nomeOriginal', 255).notNullable()
    t.string('mimeType', 100).notNullable()
    t.integer('tamanho').unsigned().notNullable()
    t.specificType('dados', 'LONGBLOB').notNullable()
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now())
    t.index(['idContaPagar', 'created_at'], 'idx_anexos_conta')
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('anexos')
  await knex.schema.dropTableIfExists('contasPagar')
  await knex.schema.dropTableIfExists('contasPagarRecorrencias')
  await knex.schema.dropTableIfExists('categorias')
  await knex.schema.dropTableIfExists('enderecos')
  await knex.schema.dropTableIfExists('clientes')
  await knex.schema.dropTableIfExists('usuarios')
}
