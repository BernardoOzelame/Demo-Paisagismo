import { env } from './config/env'
import { criarApp } from './app'

const { PORT } = env()

criarApp().listen(PORT, () => {
  console.log(`API do Paisagismo Demo em http://localhost:${PORT}`)
})
