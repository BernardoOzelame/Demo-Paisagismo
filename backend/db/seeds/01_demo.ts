import type { Knex } from 'knex'
import bcrypt from 'bcryptjs'

/**
 * Dados 100% fictícios para demonstração.
 * - E-mails usam example.com (domínio reservado pela RFC 2606).
 * - Telefones usam o prefixo 0000, que não existe.
 * - Documentos são números de exemplo amplamente usados em documentação.
 *
 * As datas são relativas ao dia em que o seed roda, para a demo sempre ter
 * contas vencidas, a vencer e pagas.
 *
 * As contas das recorrências NÃO são inseridas aqui: o próprio motor de
 * geração cria esses lançamentos quando a API sobe.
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
  await knex('anexos').del()
  await knex('contasPagar').del()
  await knex('contasPagarRecorrencias').del()
  await knex('categorias').del()
  await knex('enderecos').del()
  await knex('clientes').del()
  await knex('usuarios').del()

  await knex('usuarios').insert({
    nome: 'Usuário Demo',
    email: USUARIO_DEMO.email,
    senha: await bcrypt.hash(USUARIO_DEMO.senha, 10),
  })

  const categorias = [
    'Aluguel', 'Energia elétrica', 'Água', 'Internet e telefone', 'Combustível',
    'Fornecedores', 'Impostos e taxas', 'Manutenção de equipamentos', 'Serviços terceirizados',
  ]
  await knex('categorias').insert(categorias.map(nome => ({ nome })))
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
  for (const [i, cliente] of clientes.entries()) {
    const [idCliente] = await knex('clientes').insert({ ...cliente, status: i === 5 ? 'inativo' : 'ativo' })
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
}
