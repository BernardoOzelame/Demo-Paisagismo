import { Button } from '@/components/ui/button'

export function Pagination({ page, totalPages, total, onChange, labelRegistros = 'registros' }) {
  if (totalPages <= 1) return null

  const inicio = Math.max(1, Math.min(page - 2, totalPages - 4))
  const paginas = Array.from({ length: Math.min(5, totalPages) }, (_, i) => inicio + i)

  return (
    <div className="flex items-center justify-between px-6 py-3 border-t border-border">
      <p className="text-xs text-muted-foreground">
        Página {page} de {totalPages} · {total} {labelRegistros}
      </p>
      <div className="flex items-center gap-1.5">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Anterior
        </Button>
        {paginas.map(p => (
          <Button key={p} variant={p === page ? 'default' : 'outline'} size="sm" onClick={() => onChange(p)}>
            {p}
          </Button>
        ))}
        <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
          Próxima
        </Button>
      </div>
    </div>
  )
}
