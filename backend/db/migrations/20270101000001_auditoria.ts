import type { Knex } from 'knex'

/**
 * Trilha de auditoria: quem fez o quê, em qual registro e quando.
 *
 * Diferenças em relação ao original:
 * - só mutações bem-sucedidas e eventos de login entram (o original gravava
 *   toda requisição, GETs inclusive, com o body cru, senhas incluídas);
 * - `detalhes` guarda apenas o diff antes/depois de campos permitidos por
 *   entidade, com strings truncadas e tamanho total limitado;
 * - idUsuario tem FK com SET NULL: remover um usuário preserva o histórico;
 * - entidade/idEntidade sem FK (o registro auditado pode ser apagado);
 * - índices para as consultas da tela e para o expurgo por data.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('auditoria', t => {
    t.bigIncrements('id')
    t.integer('idUsuario').unsigned().nullable()
      .references('id').inTable('usuarios').onDelete('SET NULL')
    t.string('acao', 40).notNullable()
    t.string('entidade', 40).notNullable()
    t.integer('idEntidade').unsigned().nullable()
    t.string('resumo', 255).nullable()
    t.json('detalhes').nullable()
    t.string('ip', 45).nullable()
    t.string('userAgent', 255).nullable()
    t.dateTime('criadoEm').notNullable().defaultTo(knex.fn.now())
    t.index(['entidade', 'idEntidade'], 'idx_auditoria_entidade')
    t.index(['criadoEm'], 'idx_auditoria_criado_em')
    t.index(['idUsuario'], 'idx_auditoria_usuario')
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('auditoria')
}
