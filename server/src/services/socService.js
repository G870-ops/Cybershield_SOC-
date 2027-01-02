import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { isMongoConnected } from '../config/database.js';
import { env } from '../config/env.js';
import { AppError } from '../middleware/error.middleware.js';
import AuditLog from '../models/AuditLog.js';
import BlockedIp from '../models/BlockedIp.js';
import SocAlert from '../models/SocAlert.js';

const SOC_ANALYST_ROSTER = [
  'Unassigned',
  'Goutam Gupta (Lead)',
  'Aarav-SOC',
  'Neha-IR',
  'Vikram-ThreatHunt',
  'Demo Analyst',
];

const SEVERITIES = ['Critical', 'High', 'Medium', 'Low'];
const STATUSES = ['Open', 'Investigating', 'Resolved'];

const LIVE_ALERT_TEMPLATES = [
  {
    sourceIp: '185.220.101.47',
    targetUser: 'svc_payments',
    targetAsset: 'CORE-DB',
    attackType: 'SQLi',
    mitreId: 'T1190',
    mitreTactic: 'Initial Access · Exploit Public-Facing App',
    severity: 'Critical',
    summary: 'Time-based blind SQL injection probe (pg_sleep(5)) detected on /api/orders.',
  },
  {
    sourceIp: '91.214.124.88',
    targetUser: 'finance_ops@corp.local',
    targetAsset: 'MAIL-MX',
    attackType: 'Phishing',
    mitreId: 'T1566.002',
    mitreTactic: 'Initial Access · Spearphishing Link',
    severity: 'High',
    summary: 'Spoofed O365 credential harvest link failed SPF/DMARC alignment.',
  },
  {
    sourceIp: '45.155.205.211',
    targetUser: 'admin_portal',
    targetAsset: 'AUTH-GW',
    attackType: 'BruteForce',
    mitreId: 'T1110.003',
    mitreTactic: 'Credential Access · Password Spraying',
    severity: 'High',
    summary: '142 failed SSO logins across 19 accounts within 60 seconds.',
  },
  {
    sourceIp: '198.51.100.74',
    targetUser: 'public_api',
    targetAsset: 'EDGE-FW',
    attackType: 'DDoS',
    mitreId: 'T1498.001',
    mitreTactic: 'Impact · Direct Network Flood',
    severity: 'Critical',
    summary: 'HTTP/2 rapid-reset surge (48,000 req/s) targeting edge ingress.',
  },
  {
    sourceIp: '203.0.113.59',
    targetUser: 'support_desk',
    targetAsset: 'AUTH-GW',
    attackType: 'XSS',
    mitreId: 'T1059.007',
    mitreTactic: 'Execution · JavaScript Payload',
    severity: 'Medium',
    summary: 'Stored <script> cookie-exfiltration payload blocked in ticket comment.',
  },
  {
    sourceIp: '192.0.2.144',
    targetUser: 'ops_manager@corp.local',
    targetAsset: 'MAIL-MX',
    attackType: 'Phishing',
    mitreId: 'T1566.001',
    mitreTactic: 'Initial Access · Spearphishing Attachment',
    severity: 'Medium',
    summary: 'Macro-enabled XLSM invoice quarantined at mail relay.',
  },
];

function buildSeedAlerts() {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  return [
    {
      alertId: 'SOC-1001',
      sourceIp: '185.220.101.47',
      targetUser: 'svc_payments',
      targetAsset: 'CORE-DB',
      attackType: 'SQLi',
      mitreId: 'T1190',
      mitreTactic: 'Initial Access · Exploit Public-Facing App',
      severity: 'Critical',
      status: 'Open',
      assignedTo: 'Goutam Gupta (Lead)',
      summary: 'UNION SELECT payload probing customer ledger endpoint.',
      ipBlocked: false,
      occurredAt: new Date(now - 25 * 60 * 1000),
    },
    {
      alertId: 'SOC-1002',
      sourceIp: '45.155.205.211',
      targetUser: 'rohit.sharma',
      targetAsset: 'AUTH-GW',
      attackType: 'BruteForce',
      mitreId: 'T1110.003',
      mitreTactic: 'Credential Access · Password Spraying',
      severity: 'High',
      status: 'Investigating',
      assignedTo: 'Aarav-SOC',
      summary: 'Distributed SSH & OAuth2 password spray from Tor exit nodes.',
      ipBlocked: false,
      occurredAt: new Date(now - 2 * 60 * 60 * 1000),
    },
    {
      alertId: 'SOC-1003',
      sourceIp: '91.214.124.88',
      targetUser: 'priya.nair',
      targetAsset: 'MAIL-MX',
      attackType: 'Phishing',
      mitreId: 'T1566.002',
      mitreTactic: 'Initial Access · Spearphishing Link',
      severity: 'High',
      status: 'Open',
      assignedTo: 'Neha-IR',
      summary: 'Lookalike domain login-corp-sso[.]com sent to payroll team.',
      ipBlocked: false,
      occurredAt: new Date(now - 1 * dayMs - 3 * 60 * 60 * 1000),
    },
    {
      alertId: 'SOC-1004',
      sourceIp: '198.51.100.74',
      targetUser: 'edge_ingress',
      targetAsset: 'EDGE-FW',
      attackType: 'DDoS',
      mitreId: 'T1498.001',
      mitreTactic: 'Impact · Direct Network Flood',
      severity: 'Critical',
      status: 'Resolved',
      assignedTo: 'Vikram-ThreatHunt',
      summary: 'SYN flood mitigated via WAF rate limit & upstream scrubbing.',
      ipBlocked: true,
      occurredAt: new Date(now - 2 * dayMs - 4 * 60 * 60 * 1000),
    },
    {
      alertId: 'SOC-1005',
      sourceIp: '203.0.113.59',
      targetUser: 'support_desk',
      targetAsset: 'AUTH-GW',
      attackType: 'XSS',
      mitreId: 'T1059.007',
      mitreTactic: 'Execution · JavaScript Payload',
      severity: 'Medium',
      status: 'Investigating',
      assignedTo: 'Aarav-SOC',
      summary: 'Reflected DOM XSS attempt in search query parameter.',
      ipBlocked: false,
      occurredAt: new Date(now - 3 * dayMs - 2 * 60 * 60 * 1000),
    },
    {
      alertId: 'SOC-1006',
      sourceIp: '192.0.2.144',
      targetUser: 'ankit.verma',
      targetAsset: 'MAIL-MX',
      attackType: 'Phishing',
      mitreId: 'T1566.001',
      mitreTactic: 'Initial Access · Spearphishing Attachment',
      severity: 'Low',
      status: 'Resolved',
      assignedTo: 'Neha-IR',
      summary: 'Suspicious ZIP attachment auto-quarantined at relay.',
      ipBlocked: false,
      occurredAt: new Date(now - 4 * dayMs - 5 * 60 * 60 * 1000),
    },
  ];
}

async function readLocalSocStore() {
  try {
    const raw = await fs.readFile(env.devStorePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return { users: [], matches: [], otpChallenges: [], activeSessions: [] };
  }
}

async function writeLocalSocStore(store) {
  await fs.writeFile(env.devStorePath, JSON.stringify(store, null, 2), 'utf8');
}

async function ensureSeededSocData() {
  if (isMongoConnected()) {
    const count = await SocAlert.countDocuments();
    if (count === 0) {
      const seeds = buildSeedAlerts();
      await SocAlert.insertMany(seeds);
      await BlockedIp.updateOne(
        { ip: '198.51.100.74' },
        {
          $setOnInsert: {
            ip: '198.51.100.74',
            reason: 'Mitigated SYN flood (SOC-1004)',
            blockedBy: 'Vikram-ThreatHunt',
            blockedAt: new Date(),
          },
        },
        { upsert: true }
      );
      await AuditLog.create({
        actorCallsign: 'System',
        actorUsername: 'soc_engine',
        action: 'BASELINE_INITIALIZED',
        target: 'SOC-1001..SOC-1006',
        details: 'Initial telemetry baseline persisted to MongoDB.',
      });
    }
    return;
  }

  const store = await readLocalSocStore();
  if (!Array.isArray(store.socAlerts) || store.socAlerts.length === 0) {
    store.socAlerts = buildSeedAlerts().map((item) => ({
      ...item,
      occurredAt: item.occurredAt.toISOString(),
    }));
    store.blockedIps = [
      {
        ip: '198.51.100.74',
        reason: 'Mitigated SYN flood (SOC-1004)',
        blockedBy: 'Vikram-ThreatHunt',
        blockedAt: new Date().toISOString(),
      },
    ];
    store.auditLogs = [
      {
        _id: crypto.randomBytes(12).toString('hex'),
        actorCallsign: 'System',
        actorUsername: 'soc_engine',
        action: 'BASELINE_INITIALIZED',
        target: 'SOC-1001..SOC-1006',
        details: 'Initial telemetry baseline persisted.',
        createdAt: new Date().toISOString(),
      },
    ];
    await writeLocalSocStore(store);
  }
}

async function recordAudit({ user, action, target, details }) {
  const entry = {
    actorCallsign: user.callsign || user.username || 'Analyst',
    actorUsername: user.username || 'analyst',
    action,
    target,
    details,
  };

  if (isMongoConnected()) {
    await AuditLog.create(entry);
    return;
  }

  const store = await readLocalSocStore();
  if (!Array.isArray(store.auditLogs)) store.auditLogs = [];
  store.auditLogs.unshift({
    _id: crypto.randomBytes(12).toString('hex'),
    ...entry,
    createdAt: new Date().toISOString(),
  });
  store.auditLogs = store.auditLogs.slice(0, 100);
  await writeLocalSocStore(store);
}

function buildAttackChartSeries(alerts) {
  const days = [];
  const today = new Date();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    days.push({ dateKey: key, label, count: 0, criticalOrHigh: 0 });
  }

  const map = new Map(days.map((d) => [d.dateKey, d]));
  for (const alert of alerts) {
    const key = new Date(alert.occurredAt || alert.createdAt).toISOString().slice(0, 10);
    const bucket = map.get(key);
    if (bucket) {
      bucket.count += 1;
      if (alert.severity === 'Critical' || alert.severity === 'High') {
        bucket.criticalOrHigh += 1;
      }
    }
  }
  return days;
}

export async function getSocDashboardData({ severity = '', status = '', q = '' } = {}) {
  await ensureSeededSocData();

  let allAlerts;
  let blockedIps;
  let auditLogs;

  if (isMongoConnected()) {
    [allAlerts, blockedIps, auditLogs] = await Promise.all([
      SocAlert.find().sort({ occurredAt: -1 }).limit(150).lean(),
      BlockedIp.find().sort({ blockedAt: -1 }).limit(100).lean(),
      AuditLog.find().sort({ createdAt: -1 }).limit(40).lean(),
    ]);
  } else {
    const store = await readLocalSocStore();
    allAlerts = [...(store.socAlerts || [])].sort(
      (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
    );
    blockedIps = [...(store.blockedIps || [])];
    auditLogs = [...(store.auditLogs || [])].slice(0, 40);
  }

  const blockedSet = new Set(blockedIps.map((b) => b.ip));
  const normalizedAlerts = allAlerts.map((a) => ({
    ...a,
    ipBlocked: Boolean(a.ipBlocked || blockedSet.has(a.sourceIp)),
  }));

  const cleanSeverity = String(severity || '').trim();
  const cleanStatus = String(status || '').trim();
  const cleanQuery = String(q || '').trim().toLowerCase();

  const filteredAlerts = normalizedAlerts.filter((item) => {
    if (cleanSeverity && cleanSeverity !== 'All' && item.severity !== cleanSeverity) {
      return false;
    }
    if (cleanStatus && cleanStatus !== 'All' && item.status !== cleanStatus) {
      return false;
    }
    if (cleanQuery) {
      const hay = `${item.alertId} ${item.sourceIp} ${item.targetUser} ${item.targetAsset} ${item.attackType} ${item.mitreId} ${item.assignedTo}`.toLowerCase();
      if (!hay.includes(cleanQuery)) {
        return false;
      }
    }
    return true;
  });

  const summaryCounts = {
    total: normalizedAlerts.length,
    critical: normalizedAlerts.filter((a) => a.severity === 'Critical').length,
    high: normalizedAlerts.filter((a) => a.severity === 'High').length,
    open: normalizedAlerts.filter((a) => a.status === 'Open').length,
    investigating: normalizedAlerts.filter((a) => a.status === 'Investigating').length,
    resolved: normalizedAlerts.filter((a) => a.status === 'Resolved').length,
    blockedIps: blockedIps.length,
  };

  return {
    alerts: filteredAlerts,
    blockedIps,
    auditLogs,
    analysts: SOC_ANALYST_ROSTER,
    chartSeries: buildAttackChartSeries(normalizedAlerts),
    summaryCounts,
  };
}

export async function ingestLiveSocAlert({ user }) {
  await ensureSeededSocData();
  const tpl = LIVE_ALERT_TEMPLATES[crypto.randomInt(0, LIVE_ALERT_TEMPLATES.length)];
  const alertId = `SOC-${crypto.randomInt(2000, 9999)}`;

  if (isMongoConnected()) {
    const blocked = await BlockedIp.exists({ ip: tpl.sourceIp });
    const created = await SocAlert.create({
      alertId,
      ...tpl,
      status: 'Open',
      assignedTo: 'Unassigned',
      ipBlocked: Boolean(blocked),
      occurredAt: new Date(),
    });
    await recordAudit({
      user,
      action: 'ALERT_INGESTED',
      target: alertId,
      details: `${tpl.severity} ${tpl.attackType} (${tpl.mitreId}) from ${tpl.sourceIp}`,
    });
    return created.toObject();
  }

  const store = await readLocalSocStore();
  const blocked = (store.blockedIps || []).some((b) => b.ip === tpl.sourceIp);
  const created = {
    _id: crypto.randomBytes(12).toString('hex'),
    alertId,
    ...tpl,
    status: 'Open',
    assignedTo: 'Unassigned',
    ipBlocked: blocked,
    occurredAt: new Date().toISOString(),
  };
  store.socAlerts.unshift(created);
  await writeLocalSocStore(store);
  await recordAudit({
    user,
    action: 'ALERT_INGESTED',
    target: alertId,
    details: `${tpl.severity} ${tpl.attackType} (${tpl.mitreId}) from ${tpl.sourceIp}`,
  });
  return created;
}

export async function updateSocAlertStatus({ alertId, status, user }) {
  if (!STATUSES.includes(status)) {
    throw new AppError('Invalid status. Must be Open, Investigating, or Resolved.', 400, 'VALIDATION_ERROR');
  }

  if (isMongoConnected()) {
    const updated = await SocAlert.findOneAndUpdate(
      { alertId },
      { $set: { status } },
      { new: true }
    ).lean();
    if (!updated) {
      throw new AppError('Alert not found', 404, 'ALERT_NOT_FOUND');
    }
    await recordAudit({
      user,
      action: 'STATUS_CHANGED',
      target: alertId,
      details: `Changed status to ${status}`,
    });
    return updated;
  }

  const store = await readLocalSocStore();
  const found = (store.socAlerts || []).find((a) => a.alertId === alertId);
  if (!found) {
    throw new AppError('Alert not found', 404, 'ALERT_NOT_FOUND');
  }
  found.status = status;
  await writeLocalSocStore(store);
  await recordAudit({
    user,
    action: 'STATUS_CHANGED',
    target: alertId,
    details: `Changed status to ${status}`,
  });
  return found;
}

export async function assignSocAlertAnalyst({ alertId, assignedTo, user }) {
  const cleanAssignee = String(assignedTo || '').trim() || 'Unassigned';

  if (isMongoConnected()) {
    const updated = await SocAlert.findOneAndUpdate(
      { alertId },
      { $set: { assignedTo: cleanAssignee } },
      { new: true }
    ).lean();
    if (!updated) {
      throw new AppError('Alert not found', 404, 'ALERT_NOT_FOUND');
    }
    await recordAudit({
      user,
      action: 'ANALYST_ASSIGNED',
      target: alertId,
      details: `Assigned incident to ${cleanAssignee}`,
    });
    return updated;
  }

  const store = await readLocalSocStore();
  const found = (store.socAlerts || []).find((a) => a.alertId === alertId);
  if (!found) {
    throw new AppError('Alert not found', 404, 'ALERT_NOT_FOUND');
  }
  found.assignedTo = cleanAssignee;
  await writeLocalSocStore(store);
  await recordAudit({
    user,
    action: 'ANALYST_ASSIGNED',
    target: alertId,
    details: `Assigned incident to ${cleanAssignee}`,
  });
  return found;
}

export async function blockAttackerIp({ ip, reason, alertId, user }) {
  const cleanIp = String(ip || '').trim();
  if (!cleanIp || cleanIp.length > 64) {
    throw new AppError('Valid IP address is required', 400, 'VALIDATION_ERROR');
  }
  const actor = user.callsign || user.username || 'Analyst';
  const cleanReason = String(reason || '').trim() || `Blocked from ${alertId || 'SOC Console'}`;

  if (isMongoConnected()) {
    await BlockedIp.findOneAndUpdate(
      { ip: cleanIp },
      {
        $setOnInsert: {
          ip: cleanIp,
          reason: cleanReason,
          blockedBy: actor,
          blockedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );
    await SocAlert.updateMany({ sourceIp: cleanIp }, { $set: { ipBlocked: true } });
    await recordAudit({
      user,
      action: 'IP_BLOCKED',
      target: cleanIp,
      details: cleanReason,
    });
    return { ip: cleanIp, blocked: true };
  }

  const store = await readLocalSocStore();
  if (!Array.isArray(store.blockedIps)) store.blockedIps = [];
  if (!store.blockedIps.some((b) => b.ip === cleanIp)) {
    store.blockedIps.unshift({
      ip: cleanIp,
      reason: cleanReason,
      blockedBy: actor,
      blockedAt: new Date().toISOString(),
    });
  }
  for (const alert of store.socAlerts || []) {
    if (alert.sourceIp === cleanIp) {
      alert.ipBlocked = true;
    }
  }
  await writeLocalSocStore(store);
  await recordAudit({
    user,
    action: 'IP_BLOCKED',
    target: cleanIp,
    details: cleanReason,
  });
  return { ip: cleanIp, blocked: true };
}

export async function unblockAttackerIp({ ip, user }) {
  const cleanIp = String(ip || '').trim();
  if (isMongoConnected()) {
    await BlockedIp.deleteOne({ ip: cleanIp });
    await SocAlert.updateMany({ sourceIp: cleanIp }, { $set: { ipBlocked: false } });
    await recordAudit({
      user,
      action: 'IP_UNBLOCKED',
      target: cleanIp,
      details: 'Removed IP from firewall blocklist',
    });
    return { ip: cleanIp, blocked: false };
  }

  const store = await readLocalSocStore();
  store.blockedIps = (store.blockedIps || []).filter((b) => b.ip !== cleanIp);
  for (const alert of store.socAlerts || []) {
    if (alert.sourceIp === cleanIp) {
      alert.ipBlocked = false;
    }
  }
  await writeLocalSocStore(store);
  await recordAudit({
    user,
    action: 'IP_UNBLOCKED',
    target: cleanIp,
    details: 'Removed IP from firewall blocklist',
  });
  return { ip: cleanIp, blocked: false };
}

export { SEVERITIES, STATUSES };
