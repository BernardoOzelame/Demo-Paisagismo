import type { Knex } from 'knex'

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
