import { describe, expect, it } from 'vitest'
import { baixarImagem, nomeArquivo, urlDeImagemPermitida } from '../../src/modules/produtos/wikipedia'

describe('urlDeImagemPermitida (proteção contra SSRF)', () => {
  it('aceita imagens do upload.wikimedia.org por https', () => {
    expect(urlDeImagemPermitida('https://upload.wikimedia.org/wikipedia/commons/a/ab/Ipe.jpg')).toBe(true)
  })

  it.each([
    ['http (sem TLS)', 'http://upload.wikimedia.org/x.jpg'],
    ['outro host', 'https://example.com/x.jpg'],
    ['subdomínio parecido', 'https://upload.wikimedia.org.evil.example/x.jpg'],
    ['IP interno', 'https://169.254.169.254/latest/meta-data'],
    ['localhost', 'https://localhost:3001/api/usuarios'],
    ['credenciais embutidas', 'https://user:pass@upload.wikimedia.org/x.jpg'],
    ['porta explícita', 'https://upload.wikimedia.org:8443/x.jpg'],
    ['outro protocolo', 'file:///etc/passwd'],
    ['lixo', 'não é url'],
  ])('recusa %s', (_caso, url) => {
    expect(urlDeImagemPermitida(url)).toBe(false)
  })

  it('baixarImagem recusa host não permitido antes de qualquer requisição', async () => {
    await expect(baixarImagem('https://10.0.0.1/segredo')).rejects.toThrow(/upload.wikimedia.org/)
  })
})

describe('nomeArquivo', () => {
  it('troca espaços e símbolos por _ e usa a extensão do tipo', () => {
    expect(nomeArquivo('Handroanthus albus', 'image/png')).toBe('Handroanthus_albus.png')
    expect(nomeArquivo('../../etc/passwd', 'image/jpeg')).toBe('_etc_passwd.jpg')
  })
})
