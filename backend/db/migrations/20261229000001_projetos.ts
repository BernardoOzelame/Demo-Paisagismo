import type { Knex } from 'knex'

/**
 * Projetos (obras), com vários clientes, contas a receber e anexos.
 *
 * Diferenças em relação ao original:
 * - o endereço da obra fica em colunas do próprio projeto (o original
 *   reaproveitava a tabela `enderecos` com idProjeto e um texto livre
 *   `enderecoObra` que podia divergir dela);
 * - `clientesProjetos` tem FKs reais e PK composta (sem vínculo duplicado);
 * - contasReceber.idProjeto e anexos.idProjeto são FKs de verdade;
 * - CHECK garante previsão de término >= início também fora do serviço.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('projetos', t => {
    t.increments('id')
    t.string('nome', 255).notNullable()
    t.text('descricao').nullable()
    t.decimal('orcamento', 12, 2).nullable()
    t.enu('status', ['aFazer', 'emAndamento', 'concluido', 'cancelado', 'excluido']).notNullable().defaultTo('aFazer')
    t.date('dataInicio').nullable()
    t.date('dataPrevistaFim').nullable()
    t.date('dataFim').nullable()
    t.string('cep', 10).nullable()
    t.string('logradouro', 255).nullable()
    t.string('numero', 20).nullable()
    t.string('complemento', 255).nullable()
    t.string('bairro', 150).nullable()
    t.string('cidade', 150).nullable()
    t.string('uf', 2).nullable()
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now())
    t.dateTime('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'))
    t.index(['status', 'created_at'], 'idx_projetos_status')
  })
  await knex.raw(`
    ALTER TABLE projetos
      ADD CONSTRAINT chk_projetos_orcamento CHECK (orcamento IS NULL OR orcamento >= 0),
      ADD CONSTRAINT chk_projetos_datas CHECK (dataPrevistaFim IS NULL OR dataInicio IS NULL OR dataPrevistaFim >= dataInicio)`)

  await knex.schema.createTable('clientesProjetos', t => {
    t.integer('idCliente').unsigned().notNullable()
      .references('id').inTable('clientes').onDelete('CASCADE')
    t.integer('idProjeto').unsigned().notNullable()
      .references('id').inTable('projetos').onDelete('CASCADE')
    t.primary(['idCliente', 'idProjeto'])
    t.index(['idProjeto'], 'idx_clientes_projetos_projeto')
  })

  await knex.schema.alterTable('contasReceber', t => {
    t.integer('idProjeto').unsigned().nullable().after('idCategoria')
      .references('id').inTable('projetos').onDelete('RESTRICT')
    t.index(['idProjeto'], 'idx_contas_receber_projeto')
  })

  await knex.schema.alterTable('anexos', t => {
    t.integer('idProjeto').unsigned().nullable().after('idProduto')
      .references('id').inTable('projetos').onDelete('CASCADE')
    t.index(['idProjeto', 'created_at'], 'idx_anexos_projeto')
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex('anexos').whereNotNull('idProjeto').del()
  await knex.schema.alterTable('anexos', t => {
    t.dropForeign(['idProjeto'])
    t.dropIndex(['idProjeto', 'created_at'], 'idx_anexos_projeto')
    t.dropColumn('idProjeto')
  })
  await knex.schema.alterTable('contasReceber', t => {
    t.dropForeign(['idProjeto'])
    t.dropIndex(['idProjeto'], 'idx_contas_receber_projeto')
    t.dropColumn('idProjeto')
  })
  await knex.schema.dropTableIfExists('clientesProjetos')
  await knex.schema.dropTableIfExists('projetos')
}
