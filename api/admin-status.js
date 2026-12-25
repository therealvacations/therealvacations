import configHealth from '../server/config-health.js';
import stripeAccount from '../server/admin-stripe-account.js';

// Explicit dispatch preserves the existing authorization checks in each handler.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.query.type === 'config') return configHealth(req, res);
  if (req.query.type === 'stripe') return stripeAccount(req, res);
  return res.status(404).json({ error: 'Not found' });
}
