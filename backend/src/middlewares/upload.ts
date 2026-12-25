import multer from 'multer'
import { env } from '../config/env'
import { AppError } from '../utils/AppError'

export const MIME_PERMITIDOS = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
]

export const uploadArquivo = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8',
  limits: { fileSize: env().MAX_FILE_SIZE_MB * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    if (MIME_PERMITIDOS.includes(file.mimetype)) return cb(null, true)
    cb(new AppError('Tipo de arquivo não permitido. Aceitos: imagens, PDF e planilhas.', 400))
  },
}).single('arquivo')
