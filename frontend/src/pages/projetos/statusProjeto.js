// Status de projeto — compartilhado entre listagem, detalhe e a ficha do cliente.
export const STATUS_PROJETO = {
    aFazer: { label: 'A fazer', variant: 'secondary' },
    emAndamento: { label: 'Em andamento', variant: 'warning' },
    concluido: { label: 'Concluído', variant: 'success' },
    cancelado: { label: 'Cancelado', variant: 'destructive' },
}

export function statusProjeto(status) {
    return STATUS_PROJETO[status] ?? STATUS_PROJETO.aFazer
}
