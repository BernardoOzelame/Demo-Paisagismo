import type { Knex } from 'knex'

/**
 * Contas a receber com recebimentos parciais.
 *
 * Cada entrada de dinheiro é uma linha em `contasReceberRecebimentos`; a conta
 * guarda `valorRecebido` (a soma) para a listagem não precisar agregar. A soma
 * só muda dentro de uma transação que trava a linha da conta, e o CHECK impede
 * receber mais que o valor mesmo se algum caminho esquecer a regra.
 *
 * "atrasado" não é gravado: é pendente/parcial com vencimento passado,
 * calculado na consulta (como em contas a pagar).
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('contasReceber', t => {
    t.increments('id')
    t.string('descricao', 250).notNullable()
    t.decimal('valor', 12, 2).notNullable()
    t.decimal('valorRecebido', 12, 2).notNullable().defaultTo(0)
    t.date('dataVencimento').notNullable()
    t.date('dataRecebimento').nullable() // data em que ficou totalmente recebida
    t.enu('status', ['pendente', 'parcial', 'recebido', 'cancelado']).notNullable().defaultTo('pendente')
    t.integer('idCliente').unsigned().nullable()
      .references('id').inTable('clientes').onDelete('RESTRICT')
    t.integer('idCategoria').unsigned().nullable()
      .references('id').inTable('categorias').onDelete('RESTRICT')
    t.text('observacao').nullable()
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now())
    t.dateTime('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'))
    t.index(['status', 'dataVencimento'], 'idx_contas_receber_status_venc')
    t.index(['idCliente'], 'idx_contas_receber_cliente')
  })
  await knex.raw(`
    ALTER TABLE contasReceber
      ADD CONSTRAINT chk_contas_receber_valor CHECK (valor > 0),
      ADD CONSTRAINT chk_contas_receber_recebido CHECK (valorRecebido >= 0 AND valorRecebido <= valor)`)

  await knex.schema.createTable('contasReceberRecebimentos', t => {
    t.increments('id')
    t.integer('idContaReceber').unsigned().notNullable()
      .references('id').inTable('contasReceber').onDelete('CASCADE')
    t.decimal('valor', 12, 2).notNullable()
    t.date('dataRecebimento').notNullable()
    t.enu('forma', ['dinheiro', 'pix', 'cartao', 'boleto', 'transferencia', 'cheque']).notNullable()
    t.string('observacao', 500).nullable()
    t.integer('idUsuario').unsigned().nullable()
      .references('id').inTable('usuarios').onDelete('SET NULL')
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now())
    t.index(['idContaReceber', 'dataRecebimento'], 'idx_recebimentos_conta')
  })
  await knex.raw(`
    ALTER TABLE contasReceberRecebimentos
      ADD CONSTRAINT chk_recebimentos_valor CHECK (valor > 0)`)
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('contasReceberRecebimentos')
  await knex.schema.dropTableIfExists('contasReceber')
}
