import type { Knex } from 'knex'

/**
 * Orçamentos e pedidos.
 *
 * Diferenças em relação ao original:
 * - os itens guardam um retrato do produto (descrição, unidade, preço) além
 *   da FK: o documento impresso não muda quando o cadastro muda;
 * - `pedidos.idOrcamento` é UNIQUE: um orçamento vira no máximo um pedido,
 *   garantido pelo banco (o original marcava o status antes de criar o
 *   pedido, e dois cliques simultâneos podiam gerar dois pedidos);
 * - não existe tabela `pagamentos` nem o marcador `__parcela_pendente__`: as
 *   parcelas do pedido SÃO contas a receber (`contasReceber.idPedido`), e os
 *   pagamentos são os recebimentos dessas contas;
 * - a baixa de estoque é uma movimentação comum com `idPedido` (o original
 *   usava triggers que mexiam no saldo sem passar pelas regras da aplicação);
 * - CHECKs garantem totais coerentes (total = subtotal - desconto, sem
 *   desconto maior que o subtotal).
 */
const FORMAS = ['dinheiro', 'pix', 'cartao', 'boleto', 'transferencia', 'cheque']

function colunasDeValores(t: Knex.CreateTableBuilder) {
  t.decimal('subtotal', 12, 2).notNullable().defaultTo(0)
  t.enu('descontoTipo', ['valor', 'percentual']).notNullable().defaultTo('valor')
  t.decimal('descontoValor', 12, 2).notNullable().defaultTo(0) // R$ ou %, como digitado
  t.decimal('desconto', 12, 2).notNullable().defaultTo(0) // valor em R$ calculado
  t.decimal('total', 12, 2).notNullable().defaultTo(0)
}

function colunasDeItem(t: Knex.CreateTableBuilder) {
  t.integer('idProduto').unsigned().notNullable()
    .references('id').inTable('produtos').onDelete('RESTRICT')
  t.string('descricao', 255).notNullable()
  t.string('unidade', 10).notNullable()
  t.decimal('quantidade', 12, 3).notNullable()
  t.decimal('precoUnitario', 12, 2).notNullable()
  t.decimal('subtotal', 12, 2).notNullable()
  t.string('observacao', 500).nullable()
}

const checksValores = (tabela: string, totalMinimo: string) => `
  ALTER TABLE ${tabela}
    ADD CONSTRAINT chk_${tabela}_valores CHECK (
      subtotal >= 0 AND desconto >= 0 AND desconto <= subtotal
      AND total = subtotal - desconto AND total ${totalMinimo}
      AND descontoValor >= 0 AND (descontoTipo = 'valor' OR descontoValor <= 100))`

const checksItem = (tabela: string) => `
  ALTER TABLE ${tabela}
    ADD CONSTRAINT chk_${tabela}_valores CHECK (quantidade > 0 AND precoUnitario >= 0 AND subtotal >= 0)`

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('orcamentos', t => {
    t.increments('id')
    t.integer('idCliente').unsigned().notNullable()
      .references('id').inTable('clientes').onDelete('RESTRICT')
    t.date('data').notNullable()
    t.date('validade').nullable()
    t.enu('status', ['rascunho', 'enviado', 'aprovado', 'convertido', 'cancelado']).notNullable().defaultTo('rascunho')
    colunasDeValores(t)
    // Intenção de pagamento (só informativa; vira parcelas na conversão)
    t.enu('formaPagamento', FORMAS).nullable()
    t.tinyint('numeroParcelas').unsigned().nullable()
    t.text('observacao').nullable()
    t.integer('idUsuario').unsigned().nullable()
      .references('id').inTable('usuarios').onDelete('SET NULL')
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now())
    t.dateTime('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'))
    t.index(['status', 'data'], 'idx_orcamentos_status_data')
    t.index(['idCliente'], 'idx_orcamentos_cliente')
  })
  await knex.raw(checksValores('orcamentos', '>= 0'))

  await knex.schema.createTable('itensOrcamento', t => {
    t.increments('id')
    t.integer('idOrcamento').unsigned().notNullable()
      .references('id').inTable('orcamentos').onDelete('CASCADE')
    colunasDeItem(t)
    t.index(['idOrcamento'], 'idx_itens_orcamento')
  })
  await knex.raw(checksItem('itensOrcamento'))

  await knex.schema.createTable('pedidos', t => {
    t.increments('id')
    t.integer('idCliente').unsigned().notNullable()
      .references('id').inTable('clientes').onDelete('RESTRICT')
    t.integer('idOrcamento').unsigned().nullable().unique('uq_pedidos_orcamento')
      .references('id').inTable('orcamentos').onDelete('RESTRICT')
    t.date('data').notNullable()
    t.enu('status', ['emAberto', 'aguardandoPagamento', 'atendido', 'cancelado']).notNullable().defaultTo('aguardandoPagamento')
    colunasDeValores(t)
    t.enu('formaPagamento', FORMAS).nullable()
    t.text('observacao').nullable()
    t.dateTime('dataCancelamento').nullable()
    t.integer('idUsuario').unsigned().nullable()
      .references('id').inTable('usuarios').onDelete('SET NULL')
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now())
    t.dateTime('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'))
    t.index(['status', 'data'], 'idx_pedidos_status_data')
    t.index(['idCliente'], 'idx_pedidos_cliente')
  })
  await knex.raw(checksValores('pedidos', '> 0'))

  await knex.schema.createTable('itensPedido', t => {
    t.increments('id')
    t.integer('idPedido').unsigned().notNullable()
      .references('id').inTable('pedidos').onDelete('CASCADE')
    colunasDeItem(t)
    t.index(['idPedido'], 'idx_itens_pedido')
  })
  await knex.raw(checksItem('itensPedido'))

  await knex.schema.alterTable('movimentacoesEstoque', t => {
    t.integer('idPedido').unsigned().nullable().after('idUsuario')
      .references('id').inTable('pedidos').onDelete('RESTRICT')
    t.index(['idPedido'], 'idx_mov_estoque_pedido')
  })
  await knex.schema.alterTable('contasReceber', t => {
    t.integer('idPedido').unsigned().nullable().after('idCategoria')
      .references('id').inTable('pedidos').onDelete('RESTRICT')
    t.index(['idPedido'], 'idx_contas_receber_pedido')
  })
}

export async function down(knex: Knex): Promise<void> {
  // Contas e movimentações geradas por pedidos continuam existindo (o saldo
  // do estoque continua batendo com a soma); só perdem o vínculo.
  await knex.schema.alterTable('contasReceber', t => {
    t.dropForeign(['idPedido'])
    t.dropIndex(['idPedido'], 'idx_contas_receber_pedido')
    t.dropColumn('idPedido')
  })
  await knex.schema.alterTable('movimentacoesEstoque', t => {
    t.dropForeign(['idPedido'])
    t.dropIndex(['idPedido'], 'idx_mov_estoque_pedido')
    t.dropColumn('idPedido')
  })
  await knex.schema.dropTableIfExists('itensPedido')
  await knex.schema.dropTableIfExists('pedidos')
  await knex.schema.dropTableIfExists('itensOrcamento')
  await knex.schema.dropTableIfExists('orcamentos')
}
