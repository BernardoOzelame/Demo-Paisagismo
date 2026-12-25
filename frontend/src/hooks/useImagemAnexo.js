import { useState, useEffect } from 'react'
import api from '@/services/api'

// <img src> não manda o Authorization: Bearer que a rota exige; por isso blob + cache.
const cache = new Map()
const emVoo = new Map()
const LIMITE_CACHE = 120

function guardar(id, url) {
  if (cache.size >= LIMITE_CACHE) {
    const maisAntigo = cache.keys().next().value
    URL.revokeObjectURL(cache.get(maisAntigo))
    cache.delete(maisAntigo)
  }
  cache.set(id, url)
}

export function useImagemAnexo(idAnexo) {
  const [src, setSrc] = useState(() => (idAnexo ? cache.get(idAnexo) ?? null : null))
  const [loading, setLoading] = useState(Boolean(idAnexo) && !cache.has(idAnexo))

  useEffect(() => {
    if (!idAnexo) { setSrc(null); setLoading(false); return }

    const cacheado = cache.get(idAnexo)
    if (cacheado) { setSrc(cacheado); setLoading(false); return }

    let ativo = true
    setLoading(true)

    let promessa = emVoo.get(idAnexo)
    if (!promessa) {
      promessa = api.get(`/anexos/${idAnexo}/imagem`, { responseType: 'blob' })
        .then(res => {
          const url = URL.createObjectURL(res.data)
          guardar(idAnexo, url)
          return url
        })
        .finally(() => emVoo.delete(idAnexo))
      emVoo.set(idAnexo, promessa)
    }

    promessa
      .then(url => { if (ativo) setSrc(url) })
      .catch(() => { if (ativo) setSrc(null) })
      .finally(() => { if (ativo) setLoading(false) })

    return () => { ativo = false }
  }, [idAnexo])

  return { src, loading }
}
