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
  // Notificações não têm FK para as tabelas de negócio; o scanner recria as
  // que valem quando a API sobe.
  await knex('notificacoesLeituras').del()
  await knex('notificacoes').del()
  // Ordem inversa das FKs
  await knex('clientesProjetos').del()
  await knex('contasReceberRecebimentos').del()
  await knex('contasReceber').del() // referencia projetos (idProjeto)
  await knex('anexos').del() // referencia projetos (idProjeto)
  await knex('projetos').del()
  await knex('movimentacoesEstoque').del()
  await knex('produtos').whereNotNull('idProdutoMaster').del()
  await knex('produtos').del()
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

  // Produtos: [nome, código, categoria, unidade, custo, venda, saldo, mínimo, nome científico]
  type LinhaProduto = [string, string, string, string, number, number, number, number, string | null]
  const produtos: LinhaProduto[] = [
    ['Ipê-amarelo (muda 1,5 m)', 'MUD-001', 'Ornamentais', 'UN', 38, 79.9, 24, 10, 'Handroanthus albus'],
    ['Palmeira-ráfis', 'MUD-002', 'Ornamentais', 'UN', 45, 99, 6, 8, 'Rhapis excelsa'],
    ['Lavanda', 'MUD-003', 'Ornamentais', 'UN', 9.5, 22, 40, 15, 'Lavandula angustifolia'],
    ['Buxinho', 'MUD-004', 'Ornamentais', 'UN', 12, 29.9, 0, 10, 'Buxus sempervirens'],
    ['Jabuticabeira (muda enxertada)', 'FRU-001', 'Frutíferas', 'UN', 60, 139, 5, 3, 'Plinia cauliflora'],
    ['Limoeiro-taiti', 'FRU-002', 'Frutíferas', 'UN', 35, 74.9, 12, 4, 'Citrus latifolia'],
    ['Grama-esmeralda', 'GRA-001', 'Gramas', 'M2', 7.8, 16.5, 320.5, 100, 'Zoysia japonica'],
    ['Grama-são-carlos', 'GRA-002', 'Gramas', 'M2', 8.5, 18, 45, 80, 'Axonopus compressus'],
    ['Echeveria (vaso 9 cm)', 'SUC-001', 'Suculentas', 'UN', 4.5, 12.9, 60, 20, 'Echeveria elegans'],
    ['Húmus de minhoca', 'INS-001', 'Adubos e fertilizantes', 'KG', 1.9, 4.5, 180, 50, null],
    ['NPK 10-10-10', 'INS-002', 'Adubos e fertilizantes', 'KG', 6.2, 13.9, 12.5, 25, null],
    ['Substrato para vasos (saco 25 kg)', 'INS-003', 'Substratos', 'Saco', 18, 34.9, 30, 10, null],
    ['Casca de pinus média', 'INS-004', 'Substratos', 'Saco', 15, 29, 14, 5, null],
    ['Óleo de neem (500 ml)', 'INS-005', 'Defensivos', 'UN', 22, 44.9, 9, 4, null],
  ]
  const idsProduto: Record<string, number> = {}
  const idUsuarioSeed = (await knex('usuarios').where({ email: USUARIO_DEMO.email }).first('id')).id as number
  for (const [nome, codigo, categoria, unidadeMedida, precoCusto, precoVenda, saldo, quantidadeMin, nomeCientifico] of produtos) {
    // Histórico: entrada inicial maior e uma saída, terminando no saldo atual
    const inicial = saldo + Math.max(2, Math.round(saldo * 0.25))
    const saida = inicial - saldo
    const [id] = await knex('produtos').insert({
      nome, codigo, idCategoria: idsCategoria[categoria], unidadeMedida, precoCusto, precoVenda,
      quantidade: saldo, quantidadeMin, nomeCientifico,
    })
    idsProduto[codigo] = id as number
    await knex('movimentacoesEstoque').insert([
      { idProduto: id, tipo: 'entrada', quantidade: inicial, saldoAnterior: 0, saldoApos: inicial, motivo: 'Estoque inicial', idUsuario: idUsuarioSeed, created_at: `${dataRelativa(-30)} 09:00:00` },
      { idProduto: id, tipo: 'saida', quantidade: -saida, saldoAnterior: inicial, saldoApos: saldo, motivo: 'Uso em obra', idUsuario: idUsuarioSeed, created_at: `${dataRelativa(-7)} 15:30:00` },
    ])
  }
  // Produto com variações: o pai não tem saldo próprio
  const [idVaso] = await knex('produtos').insert({
    nome: 'Vaso de cerâmica esmaltada', codigo: 'VAS-001', idCategoria: idsCategoria['Vasos e acessórios'],
    unidadeMedida: 'UN', precoCusto: 0, precoVenda: 0, quantidade: 0, descricao: 'Disponível em três tamanhos.',
  })
  for (const [tam, custo, venda, saldo] of [['P', 28, 59.9, 15], ['M', 45, 94.9, 8], ['G', 72, 149.9, 2]] as const) {
    const [id] = await knex('produtos').insert({
      nome: `Vaso de cerâmica esmaltada ${tam}`, codigo: `VAS-001-${tam}`, idProdutoMaster: idVaso,
      idCategoria: idsCategoria['Vasos e acessórios'], unidadeMedida: 'UN', precoCusto: custo, precoVenda: venda,
      quantidade: saldo, quantidadeMin: 3,
    })
    await knex('movimentacoesEstoque').insert({
      idProduto: id, tipo: 'entrada', quantidade: saldo, saldoAnterior: 0, saldoApos: saldo,
      motivo: 'Estoque inicial', idUsuario: idUsuarioSeed, created_at: `${dataRelativa(-20)} 10:00:00`,
    })
  }
  // Produto que não controla estoque (serviço vendido como item)
  await knex('produtos').insert({
    nome: 'Mão de obra: plantio (hora)', codigo: 'SRV-001', idCategoria: idsCategoria['Manutenção de jardins'],
    unidadeMedida: 'UN', precoCusto: 0, precoVenda: 85, controlaEstoque: false,
  })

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

  // Projetos: vinculados a clientes do seed e a contas a receber, para o card
  // financeiro mostrar recebido, a receber e atrasado de verdade.
  const projetos: {
    projeto: Record<string, unknown>
    clientes: number[]
    contas: string[]
  }[] = [
    {
      projeto: {
        nome: 'Jardim vertical do salão', status: 'emAndamento', orcamento: 7000,
        descricao: 'Parede verde com irrigação por gotejamento no salão principal.',
        dataInicio: dataRelativa(-20), dataPrevistaFim: dataRelativa(30),
        cep: '00000-000', logradouro: 'Alameda das Palmeiras', numero: '175', bairro: 'Bairro Demonstração', cidade: 'Cidade Exemplo', uf: 'SP',
      },
      clientes: [idsCliente[3]!],
      contas: ['Projeto do jardim vertical — entrada', 'Projeto do jardim vertical — saldo final'],
    },
    {
      projeto: {
        nome: 'Canteiros e irrigação da residência', status: 'emAndamento', orcamento: 6800,
        descricao: 'Plantio de canteiros frontais e instalação de irrigação automática.',
        dataInicio: dataRelativa(-10), dataPrevistaFim: dataRelativa(15),
        cep: '00000-000', logradouro: 'Rua das Acácias', numero: '100', complemento: 'Casa', bairro: 'Bairro Demonstração', cidade: 'Cidade Exemplo', uf: 'SP',
      },
      clientes: [idsCliente[0]!, idsCliente[4]!],
      contas: ['Plantio de canteiros — parcela única', 'Instalação de irrigação automática'],
    },
    {
      projeto: {
        nome: 'Revitalização das áreas comuns', status: 'aFazer', orcamento: 12500,
        descricao: 'Troca da grama, novos canteiros e iluminação de jardim.',
        dataInicio: dataRelativa(14), dataPrevistaFim: dataRelativa(60),
        cep: '00000-000', logradouro: 'Rua das Bromélias', numero: '150', bairro: 'Bairro Demonstração', cidade: 'Cidade Exemplo', uf: 'SP',
      },
      clientes: [idsCliente[2]!],
      contas: [],
    },
    {
      projeto: {
        nome: 'Poda e paisagismo do quintal', status: 'concluido', orcamento: 650,
        dataInicio: dataRelativa(-12), dataPrevistaFim: dataRelativa(-7), dataFim: dataRelativa(-6),
      },
      clientes: [idsCliente[1]!],
      contas: ['Poda de árvores e limpeza'],
    },
  ]
  for (const { projeto: dados, clientes: ids, contas } of projetos) {
    const [idProjeto] = await knex('projetos').insert(dados)
    await knex('clientesProjetos').insert(ids.map(idCliente => ({ idCliente, idProjeto })))
    if (contas.length) await knex('contasReceber').whereIn('descricao', contas).update({ idProjeto })
  }
}
