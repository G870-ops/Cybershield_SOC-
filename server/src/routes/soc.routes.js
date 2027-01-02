import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import {
  assignSocAlertAnalyst,
  blockAttackerIp,
  getSocDashboardData,
  ingestLiveSocAlert,
  unblockAttackerIp,
  updateSocAlertStatus,
} from '../services/socService.js';

const router = Router();

router.use(requireAuth);

router.get('/dashboard', async (req, res) => {
  const data = await getSocDashboardData({
    severity: req.query.severity,
    status: req.query.status,
    q: req.query.q,
  });
  res.json({ success: true, data });
});

router.post('/alerts/ingest', async (req, res) => {
  const alert = await ingestLiveSocAlert({ user: req.user });
  res.status(201).json({ success: true, data: { alert } });
});

router.patch('/alerts/:alertId/status', async (req, res) => {
  const alert = await updateSocAlertStatus({
    alertId: req.params.alertId,
    status: req.body?.status,
    user: req.user,
  });
  res.json({ success: true, data: { alert } });
});

router.patch('/alerts/:alertId/assign', async (req, res) => {
  const alert = await assignSocAlertAnalyst({
    alertId: req.params.alertId,
    assignedTo: req.body?.assignedTo,
    user: req.user,
  });
  res.json({ success: true, data: { alert } });
});

router.post('/block-ip', async (req, res) => {
  const result = await blockAttackerIp({
    ip: req.body?.ip,
    reason: req.body?.reason,
    alertId: req.body?.alertId,
    user: req.user,
  });
  res.status(201).json({ success: true, data: result });
});

router.delete('/block-ip/:ip', async (req, res) => {
  const result = await unblockAttackerIp({
    ip: decodeURIComponent(req.params.ip),
    user: req.user,
  });
  res.json({ success: true, data: result });
});

export default router;
