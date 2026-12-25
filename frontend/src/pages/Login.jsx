import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Leaf, ArrowRight, Loader2 } from 'lucide-react'
import { useToast } from '@/components/ui/toast'
import api from '@/services/api'

export default function Login() {
  const navigate = useNavigate()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [erros, setErros] = useState({ email: false, senha: false })

  const emailRef = useRef(null)
  const senhaRef = useRef(null)

  async function handleSubmit(e) {
    e.preventDefault()
    e.stopPropagation()

    const novosErros = { email: !email, senha: !senha }
    setErros(novosErros)

    if (novosErros.email) { emailRef.current?.focus(); return }
    if (novosErros.senha) { senhaRef.current?.focus(); return }

    setLoading(true)
    try {
      const { data } = await api.post('/auth/login', { email, senha })
      localStorage.setItem('token', data.token)
      localStorage.setItem('nomeUsuario', data.usuario.nome)
      navigate('/dashboard')
    } catch (err) {
      setErros({ email: true, senha: true })
      toast({
        title: 'Acesso negado',
        description: err.response?.data?.erro || 'E-mail ou senha incorretos.',
        variant: 'destructive',
      })
      emailRef.current?.focus()
    } finally {
      setLoading(false)
    }
  }

  function clearErro(campo) {
    setErros(prev => ({ ...prev, [campo]: false }))
  }

  return (
    <>
      <style>{`
        .lg-root {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2rem;
          background: hsl(var(--background));
          font-family: var(--font-sans, 'DM Sans', sans-serif);
        }
        .lg-wrap {
          width: 100%;
          max-width: 420px;
          animation: lg-fade 0.35s ease both;
          background: hsl(var(--card));
          padding: 2.5rem;
          border-radius: 14px;
          border: 1px solid hsl(var(--border));
        }
        @keyframes lg-fade {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .lg-brand {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 2rem;
        }
        .lg-icon {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          background: #16a34a;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #fff;
          flex-shrink: 0;
        }
        .lg-brand-name {
          font-size: 14px;
          font-weight: 500;
          color: hsl(var(--muted-foreground));
        }
        .lg-heading { margin: 0 0 6px; font-size: 1.375rem; font-weight: 500; color: hsl(var(--foreground)); }
        .lg-sub     { margin: 0; font-size: 0.875rem; color: hsl(var(--muted-foreground)); }
        .lg-header  { margin-bottom: 2rem; }
        .lg-form    { display: flex; flex-direction: column; gap: 1rem; }
        .lg-field   { display: flex; flex-direction: column; gap: 6px; }
        .lg-label   { font-size: 0.8125rem; font-weight: 500; color: hsl(var(--muted-foreground)); }
        .lg-label-error { color: #dc2626; }
        .lg-input {
          height: 40px;
          width: 100%;
          padding: 0 0.75rem;
          border-radius: calc(var(--radius) - 2px);
          border: 1px solid hsl(var(--border));
          background: hsl(var(--background));
          color: hsl(var(--foreground));
          font-size: 0.875rem;
          outline: none;
          box-sizing: border-box;
          transition: border-color 0.15s, box-shadow 0.15s;
        }
        .lg-input::placeholder { color: hsl(var(--muted-foreground)); opacity: 0.5; }
        .lg-input:focus {
          border-color: #16a34a;
          box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.1);
        }
        .lg-input-error {
          border-color: #dc2626 !important;
          background: #fff5f5;
          box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.08) !important;
        }
        .lg-input-error:focus {
          border-color: #dc2626 !important;
          box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.12) !important;
        }
        .lg-hint-error {
          font-size: 0.75rem;
          color: #dc2626;
          margin: 0;
        }
        .lg-input-padded { padding-right: 2.5rem; }
        .lg-input-wrap  { position: relative; }
        .lg-eye {
          position: absolute;
          right: 10px;
          top: 50%;
          transform: translateY(-50%);
          background: none;
          border: none;
          cursor: pointer;
          color: hsl(var(--muted-foreground));
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 4px;
          border-radius: 4px;
          transition: color 0.15s;
        }
        .lg-eye:hover { color: hsl(var(--foreground)); }
        .lg-btn {
          height: 40px;
          width: 100%;
          margin-top: 4px;
          border-radius: calc(var(--radius) - 2px);
          background: #16a34a;
          border: none;
          cursor: pointer;
          font-size: 0.875rem;
          font-weight: 500;
          color: #fff;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          transition: background 0.15s, transform 0.1s;
        }
        .lg-btn:hover:not(:disabled) { background: #15803d; }
        .lg-btn:active:not(:disabled) { transform: scale(0.98); }
        .lg-btn:disabled { opacity: 0.6; cursor: not-allowed; }
        .lg-spinner { animation: lg-spin 0.8s linear infinite; }
        @keyframes lg-spin { to { transform: rotate(360deg); } }
        .lg-demo {
          margin-top: 1.25rem;
          padding: 0.6rem 0.75rem;
          border-radius: 8px;
          background: hsl(var(--muted));
          font-size: 0.78rem;
          text-align: center;
          color: hsl(var(--muted-foreground));
        }
        .lg-footer {
          text-align: center;
          font-size: 0.72rem;
          color: hsl(var(--muted-foreground));
          opacity: 0.55;
          margin-top: 2rem;
        }
      `}</style>

      <div className="lg-root">
        <div className="lg-wrap">

          <div className="lg-brand">
            <div className="lg-icon">
              <Leaf size={16} strokeWidth={2} />
            </div>
            <span className="lg-brand-name">Paisagismo Demo</span>
          </div>

          <div className="lg-header">
            <h1 className="lg-heading">Bem-vindo de volta</h1>
            <p className="lg-sub">Entre com suas credenciais para continuar.</p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="lg-form"
            noValidate
          >
            <div className="lg-field">
              <label className={`lg-label`}>E-mail</label>
              <input
                ref={emailRef}
                type="email"
                autoComplete="email"
                placeholder="seu@email.com"
                value={email}
                onChange={e => { setEmail(e.target.value); clearErro('email') }}
                className={`lg-input ${erros.email ? 'lg-input-error' : ''}`}
              />
              {erros.email && <p className="lg-hint-error">Informe seu e-mail.</p>}
            </div>

            <div className="lg-field">
              <label className={`lg-label`}>Senha</label>
              <div className="lg-input-wrap">
                <input
                  ref={senhaRef}
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={senha}
                  onChange={e => { setSenha(e.target.value); clearErro('senha') }}
                  className={`lg-input lg-input-padded ${erros.senha ? 'lg-input-error' : ''}`}
                />
                <button type="button" onClick={() => setShow(v => !v)} className="lg-eye" tabIndex={-1}>
                  {show
                    ? <EyeOff size={15} strokeWidth={1.75} />
                    : <Eye size={15} strokeWidth={1.75} />
                  }
                </button>
              </div>
              {erros.senha && <p className="lg-hint-error">Informe sua senha.</p>}
            </div>

            <button
              type="button"
              disabled={loading}
              className="lg-btn"
              onClick={handleSubmit}
            >
              {loading
                ? <Loader2 size={16} className="lg-spinner" />
                : <><span>Entrar</span><ArrowRight size={15} strokeWidth={2} /></>
              }
            </button>
          </form>

          <p className="lg-demo">
            Acesso de demonstração: <strong>demo@paisagismo.dev</strong> / <strong>demo1234</strong>
          </p>

          <p className="lg-footer">Paisagismo Demo · Projeto de portfólio</p>
        </div>
      </div>
    </>
  )
}