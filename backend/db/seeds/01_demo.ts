import type { Knex } from 'knex'
import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { type RegraRecorrencia, vencimentosDevidos } from '../../src/modules/recorrencias/calendario'
import { hojeNoFuso } from '../../src/utils/datas'

/**
 * Dados 100% fictícios para demonstração.
 * - E-mails usam example.com (domínio reservado pela RFC 2606).
 * - Telefones usam o prefixo 0000, que não existe.
 * - Documentos são números de exemplo amplamente usados em documentação.
 *
 * As datas são relativas ao dia em que o seed roda, para a demo sempre ter
 * contas vencidas, a vencer e pagas.
 *
 * Das recorrências, o seed só cria o histórico já pago (ciclos com mais de 10
 * dias), usando o mesmo calendário do motor. Os ciclos recentes ficam para o
 * próprio motor gerar quando a API sobe, como aconteceria em produção.
 */

export const USUARIO_DEMO = { email: 'demo@paisagismo.dev', senha: 'demo1234' }

function dataRelativa(dias: number): string {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function primeiroDiaDoMes(mesesAtras: number): string {
  const d = new Date()
  return new Date(Date.UTC(d.getFullYear(), d.getMonth() - mesesAtras, 1)).toISOString().slice(0, 10)
}

export async function seed(knex: Knex): Promise<void> {
  // Ordem inversa das FKs
  await knex('contasReceberRecebimentos').del()
  await knex('contasReceber').del()
  await knex('anexos').del()
  await knex('contasPagar').del()
  await knex('contasPagarRecorrencias').del()
  await knex('categorias').whereNotNull('idPai').del() // filhas antes das raízes (FK idPai)
  await knex('categorias').del()
  await knex('enderecos').del()
  await knex('clientes').del()
  await knex('usuarios').del()

  await knex('usuarios').insert([
    { nome: 'Usuário Demo', email: USUARIO_DEMO.email, senha: await bcrypt.hash(USUARIO_DEMO.senha, 10) },
    // Senha aleatória: este usuário existe só para popular a listagem
    { nome: 'Marina Exemplo', email: 'marina@example.com', senha: await bcrypt.hash(crypto.randomUUID(), 10), status: 'inativo' },
  ])

  // Árvore de 2 níveis: raiz -> subcategorias
  const arvoreCategorias: Record<string, string[]> = {
    'Despesas fixas': ['Aluguel', 'Energia elétrica', 'Água', 'Internet e telefone', 'Impostos e taxas'],
    'Despesas operacionais': ['Combustível', 'Fornecedores', 'Manutenção de equipamentos', 'Serviços terceirizados'],
    Plantas: ['Ornamentais', 'Frutíferas', 'Gramas', 'Suculentas'],
    Insumos: ['Adubos e fertilizantes', 'Substratos', 'Defensivos'],
    'Vasos e acessórios': [],
    Serviços: ['Projeto paisagístico', 'Manutenção de jardins'],
  }
  for (const [raiz, filhas] of Object.entries(arvoreCategorias)) {
    const [idPai] = await knex('categorias').insert({ nome: raiz })
    if (filhas.length) await knex('categorias').insert(filhas.map(nome => ({ nome, idPai })))
  }
  const idsCategoria = Object.fromEntries(
    (await knex('categorias').select('id', 'nome')).map((c: { id: number; nome: string }) => [c.nome, c.id]),
  ) as Record<string, number>

  const clientes = [
    { tipo: 'fisica', nome: 'Ana Exemplo da Silva', cpfcnpj: '111.444.777-35', telefone: '(11) 0000-0001', whatsapp: '(11) 90000-0001', email: 'ana.exemplo@example.com', observacao: 'Prefere contato pela manhã.' },
    { tipo: 'fisica', nome: 'Bruno Fictício Souza', cpfcnpj: null, telefone: null, whatsapp: '(21) 90000-0002', email: 'bruno.ficticio@example.com', observacao: null },
    { tipo: 'juridica', nome: 'Condomínio Jardim das Demos', cpfcnpj: '11.222.333/0001-81', telefone: '(31) 0000-0003', whatsapp: null, email: 'sindico@example.com', observacao: 'Manutenção mensal das áreas verdes.' },
    { tipo: 'juridica', nome: 'Restaurante Folha Verde Demo', cpfcnpj: null, telefone: '(41) 0000-0004', whatsapp: '(41) 90000-0004', email: 'contato@example.com', observacao: null },
    { tipo: 'fisica', nome: 'Carla Teste Oliveira', cpfcnpj: null, telefone: null, whatsapp: '(51) 90000-0005', email: null, observacao: null },
    { tipo: 'fisica', nome: 'Diego Amostra Lima', cpfcnpj: null, telefone: '(61) 0000-0006', whatsapp: null, email: 'diego.amostra@example.com', observacao: 'Cliente inativo desde a mudança.' },
  ]
  const idsCliente: number[] = []
  for (const [i, cliente] of clientes.entries()) {
    const [idCliente] = await knex('clientes').insert({ ...cliente, status: i === 5 ? 'inativo' : 'ativo' })
    idsCliente.push(idCliente as number)
    await knex('enderecos').insert({
      idCliente,
      cep: '00000-000',
      logradouro: ['Rua das Acácias', 'Avenida dos Ipês', 'Rua das Bromélias', 'Alameda das Palmeiras', 'Rua dos Girassóis', 'Travessa das Orquídeas'][i],
      numero: String(100 + i * 25),
      complemento: i % 2 === 0 ? 'Casa' : null,
      bairro: 'Bairro Demonstração',
      cidade: 'Cidade Exemplo',
      uf: 'SP',
      principal: true,
    })
  }

  // Contas avulsas (sem recorrência)
  await knex('contasPagar').insert([
    { descricao: 'Mudas de grama esmeralda (fornecedor demo)', valor: 1250.0, dataVencimento: dataRelativa(-12), status: 'pago', dataPagamento: dataRelativa(-13), idCategoria: idsCategoria['Fornecedores'] },
    { descricao: 'Substrato e adubo orgânico', valor: 480.9, dataVencimento: dataRelativa(-5), status: 'pendente', idCategoria: idsCategoria['Fornecedores'], observacao: 'Conta em atraso para demonstrar o status calculado.' },
    { descricao: 'Revisão da roçadeira e soprador', valor: 320.0, dataVencimento: dataRelativa(3), status: 'pendente', idCategoria: idsCategoria['Manutenção de equipamentos'] },
    { descricao: 'Abastecimento da caminhonete', valor: 410.35, dataVencimento: dataRelativa(7), status: 'pendente', idCategoria: idsCategoria['Combustível'] },
    { descricao: 'Taxa de alvará municipal', valor: 189.0, dataVencimento: dataRelativa(20), status: 'pendente', idCategoria: idsCategoria['Impostos e taxas'] },
    { descricao: 'Compra de vasos cancelada', valor: 600.0, dataVencimento: dataRelativa(-2), status: 'cancelado', idCategoria: idsCategoria['Fornecedores'] },
  ])

  await knex('contasPagarRecorrencias').insert([
    { descricao: 'Aluguel do galpão', valor: 2800.0, frequencia: 'mensal', diaVencimento: 10, diasAntecedencia: 5, dataInicio: primeiroDiaDoMes(3), idCategoria: idsCategoria['Aluguel'] },
    { descricao: 'Internet do escritório', valor: 129.9, frequencia: 'mensal', diaVencimento: 31, diasAntecedencia: 0, dataInicio: primeiroDiaDoMes(2), idCategoria: idsCategoria['Internet e telefone'], observacao: 'Vence no último dia de cada mês (dia 31 ajustado).' },
    { descricao: 'Jardineiro auxiliar (diária semanal)', valor: 180.0, frequencia: 'semanal', diaVencimento: 5, diasAntecedencia: 0, dataInicio: primeiroDiaDoMes(1), idCategoria: idsCategoria['Serviços terceirizados'] },
    { descricao: 'Licenciamento do veículo', valor: 165.0, frequencia: 'anual', diaVencimento: 15, mesVencimento: 3, diasAntecedencia: 30, dataInicio: primeiroDiaDoMes(12), idCategoria: idsCategoria['Impostos e taxas'] },
  ])

  // Histórico pago das recorrências
  const hoje = hojeNoFuso(process.env.APP_TIMEZONE ?? 'America/Sao_Paulo')
  const limitePago = dataRelativa(-10)
  const recorrencias = (await knex('contasPagarRecorrencias').select('*')) as (RegraRecorrencia & {
    id: number
    descricao: string
    valor: number
    idCategoria: number | null
  })[]
  for (const rec of recorrencias) {
    const regra: RegraRecorrencia = {
      frequencia: rec.frequencia,
      diaVencimento: rec.diaVencimento,
      mesVencimento: rec.mesVencimento,
      diasAntecedencia: rec.diasAntecedencia,
      dataInicio: rec.dataInicio,
      dataFim: rec.dataFim,
    }
    const { datas } = vencimentosDevidos(regra, { ultimoVencimento: null, hoje })
    const pagas = datas.filter(d => d <= limitePago)
    if (pagas.length) {
      await knex('contasPagar').insert(
        pagas.map(dataVencimento => ({
          idRecorrencia: rec.id,
          idCategoria: rec.idCategoria,
          descricao: rec.descricao,
          valor: rec.valor,
          dataVencimento,
          status: 'pago',
          dataPagamento: dataVencimento,
        })),
      )
    }
  }

  // Contas a receber: cobrem todos os status, inclusive recebimento parcial
  const [idUsuarioDemo] = (await knex('usuarios').where({ email: USUARIO_DEMO.email }).pluck('id')) as number[]
  const servico = idsCategoria['Manutenção de jardins']
  const projeto = idsCategoria['Projeto paisagístico']
  const receber = async (
    conta: Record<string, unknown>,
    recebimentos: { valor: number; dias: number; forma: string; observacao?: string }[] = [],
  ) => {
    const valorRecebido = recebimentos.reduce((s, r) => s + Math.round(r.valor * 100), 0) / 100
    const quitada = Math.round(valorRecebido * 100) === Math.round(Number(conta.valor) * 100)
    const [id] = await knex('contasReceber').insert({
      ...conta,
      valorRecebido,
      status: conta.status ?? (quitada ? 'recebido' : valorRecebido > 0 ? 'parcial' : 'pendente'),
      dataRecebimento: quitada ? dataRelativa(Math.max(...recebimentos.map(r => r.dias))) : null,
    })
    for (const r of recebimentos) {
      await knex('contasReceberRecebimentos').insert({
        idContaReceber: id, valor: r.valor, dataRecebimento: dataRelativa(r.dias),
        forma: r.forma, observacao: r.observacao ?? null, idUsuario: idUsuarioDemo,
      })
    }
  }
  await receber(
    { descricao: 'Manutenção mensal das áreas verdes', valor: 1800, dataVencimento: dataRelativa(-20), idCliente: idsCliente[2], idCategoria: servico },
    [{ valor: 1800, dias: -19, forma: 'boleto' }],
  )
  await receber(
    { descricao: 'Projeto do jardim vertical — entrada', valor: 3500, dataVencimento: dataRelativa(-15), idCliente: idsCliente[3], idCategoria: projeto },
    [{ valor: 2000, dias: -15, forma: 'pix', observacao: 'Primeira transferência' }, { valor: 1500, dias: -8, forma: 'pix', observacao: 'Restante' }],
  )
  await receber(
    { descricao: 'Plantio de canteiros — parcela única', valor: 2400, dataVencimento: dataRelativa(10), idCliente: idsCliente[0], idCategoria: servico, observacao: 'Cliente pagou parte adiantado.' },
    [{ valor: 800, dias: -3, forma: 'dinheiro' }],
  )
  await receber(
    { descricao: 'Poda de árvores e limpeza', valor: 650, dataVencimento: dataRelativa(-6), idCliente: idsCliente[1], idCategoria: servico },
    [{ valor: 300, dias: -6, forma: 'pix' }],
  )
  await receber({ descricao: 'Instalação de irrigação automática', valor: 4200, dataVencimento: dataRelativa(-4), idCliente: idsCliente[4], idCategoria: projeto })
  await receber({ descricao: 'Manutenção mensal das áreas verdes', valor: 1800, dataVencimento: dataRelativa(10), idCliente: idsCliente[2], idCategoria: servico })
  await receber({ descricao: 'Projeto do jardim vertical — saldo final', valor: 3500, dataVencimento: dataRelativa(25), idCliente: idsCliente[3], idCategoria: projeto })
  await receber({ descricao: 'Venda avulsa de mudas no balcão', valor: 145.5, dataVencimento: dataRelativa(2), idCategoria: idsCategoria['Ornamentais'] })
  await receber({ descricao: 'Orçamento recusado pelo cliente', valor: 900, dataVencimento: dataRelativa(-1), idCliente: idsCliente[5], idCategoria: servico, status: 'cancelado' })

}
