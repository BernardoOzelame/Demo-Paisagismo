import { Router } from 'express'
import * as DashboardService from './dashboard.service'

export const dashboardRoutes = Router()

dashboardRoutes.get('/', async (_req, res) => {
  res.json(await DashboardService.resumo())
})
