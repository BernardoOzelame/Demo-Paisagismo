import { createContext } from 'react'

// Objeto de contexto isolado do Provider (NotificacoesContext.jsx) e do hook
// (hooks/useNotificacoes.js), para o react-refresh não reclamar de arquivo
// que exporta componente e não-componente juntos.
export const NotificacoesContext = createContext(null)
