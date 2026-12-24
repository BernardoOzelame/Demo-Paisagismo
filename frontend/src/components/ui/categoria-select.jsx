import { useEffect, useState } from 'react'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import api from '@/services/api'

// O Radix Select não aceita item com valor vazio; usamos um marcador para "sem categoria".
const SEM_CATEGORIA = 'sem-categoria'

/** Seletor de categoria. `value` é o id (number) ou null. */
export function CategoriaSelect({ value, onChange }) {
  const [categorias, setCategorias] = useState([])

  useEffect(() => {
    api.get('/categorias')
      .then(({ data }) => setCategorias(Array.isArray(data) ? data : []))
      .catch(() => setCategorias([]))
  }, [])

  return (
    <Select
      value={value ? String(value) : SEM_CATEGORIA}
      onValueChange={v => onChange(v === SEM_CATEGORIA ? null : Number(v))}
    >
      <SelectTrigger>
        <SelectValue placeholder="Sem categoria" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={SEM_CATEGORIA}>Sem categoria</SelectItem>
        {categorias.map(c => (
          <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
