import { useState, useEffect } from 'react'
import api from '@/services/api'

// A rota /anexos/:id/imagem exige Authorization: Bearer, então <img src="...">
// não serve: o navegador não manda o header. Buscamos como blob e guardamos o
// objectURL num cache de módulo — a mesma imagem não é baixada de novo a cada
// tecla digitada na busca nem a cada remontagem da lista.
const cache = new Map()   // idAnexo -> objectURL
const emVoo = new Map()   // idAnexo -> Promise<objectURL>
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

    // Deduplicação: se duas linhas pedirem o mesmo anexo ao mesmo tempo,
    // sai uma requisição só.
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
