import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Package, Search, X } from 'lucide-react'
import { useImagemAnexo } from '@/hooks/useImagemAnexo'

export function ProdutoCellImagem({ idAnexoImagem }) {
  const { src, loading } = useImagemAnexo(idAnexoImagem)
  const [hover, setHover] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)

  return (
    <td className="px-2 py-2">
      <div
        className="w-9 h-9 rounded-lg overflow-hidden border border-border bg-secondary shrink-0 flex items-center justify-center relative"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
      >
        {loading ? (
          <div className="w-full h-full animate-pulse bg-muted" />
        ) : src ? (
          <>
            <img src={src} alt="" className="w-full h-full object-cover" />

            {/* overlay da lupa */}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setFullscreen(true) }}
              className={`absolute inset-0 flex items-center justify-center transition-opacity ${hover ? 'opacity-100' : 'opacity-0'}`}
              aria-label="Visualizar imagem"
            >
              <div className="w-9 h-9 rounded bg-black/40 flex items-center justify-center">
                <Search className="h-4 w-4 text-white" />
              </div>
            </button>

            {fullscreen && createPortal(
              <div
                className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm"
                onClick={(e) => { e.stopPropagation(); e.preventDefault(); setFullscreen(false); setHover(false); }}
                onMouseDown={(e) => { /* também previne click-through em alguns navegadores */ e.stopPropagation(); e.preventDefault(); setHover(false); }}
              >
                <button
                  className="absolute top-4 right-4 text-white/80 hover:text-white"
                  onClick={(e) => { e.stopPropagation(); setFullscreen(false); setHover(false); }}
                  aria-label="Fechar"
                >
                  <X className="h-6 w-6" />
                </button>

                <img
                  src={src}
                  alt=""
                  className="max-h-[90vh] max-w-[90vw] rounded-lg shadow-2xl object-contain"
                  onClick={e => e.stopPropagation()}
                />
              </div>,
              document.body
            )}
          </>
        ) : (
          <Package className="h-4 w-4 text-muted-foreground/40" />
        )}
      </div>
    </td>
  )
}
