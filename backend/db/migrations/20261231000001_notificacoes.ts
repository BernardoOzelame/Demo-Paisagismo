import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('notificacoes', t => {
    t.increments('id')
    t.string('tipo', 60).notNullable()
    t.enu('severidade', ['info', 'alerta', 'critico']).notNullable().defaultTo('info')
    t.string('titulo', 180).notNullable()
    t.string('mensagem', 500).nullable()
    t.string('entidade', 60).nullable()
    t.integer('idEntidade').unsigned().nullable()
    t.string('link', 255).nullable()
    t.string('chave', 190).notNullable()
    t.enu('status', ['ativa', 'resolvida']).notNullable().defaultTo('ativa')
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now())
    t.dateTime('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'))
    t.dateTime('resolvida_em').nullable()
    t.index(['status', 'created_at'], 'idx_notificacoes_status_criacao')
    t.index(['entidade', 'idEntidade'], 'idx_notificacoes_entidade')
    t.index(['chave'], 'idx_notificacoes_chave')
  })
  await knex.raw(`
    ALTER TABLE notificacoes
      ADD COLUMN chaveAtiva VARCHAR(190)
        GENERATED ALWAYS AS (CASE WHEN status = 'ativa' THEN chave ELSE NULL END) STORED AFTER chave,
      ADD UNIQUE INDEX uq_notificacoes_chave_ativa (chaveAtiva),
      ADD CONSTRAINT chk_notificacoes_resolvida CHECK ((status = 'ativa') = (resolvida_em IS NULL))`)

  await knex.schema.createTable('notificacoesLeituras', t => {
    t.integer('idNotificacao').unsigned().notNullable()
      .references('id').inTable('notificacoes').onDelete('CASCADE')
    t.integer('idUsuario').unsigned().notNullable()
      .references('id').inTable('usuarios').onDelete('CASCADE')
    t.dateTime('lida_em').notNullable().defaultTo(knex.fn.now())
    t.primary(['idNotificacao', 'idUsuario'])
    t.index(['idUsuario'], 'idx_notif_leituras_usuario')
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('notificacoesLeituras')
  await knex.schema.dropTableIfExists('notificacoes')
}
