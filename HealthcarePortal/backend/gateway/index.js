const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const app = express();
app.use(helmet());
app.use(cookieParser());

const SERVICES = {
  '/auth':         'http://auth-service:3001',
  '/patients':     'http://patient-service:3002',
  '/appointments': 'http://appointment-service:3003',
  '/records':      'http://ehr-service:3004',
  '/notifications':'http://notification-service:3005',
};

const PUBLIC_ROUTES = ['/auth/login', '/auth/register', '/auth/refresh'];

// Global rate limiter
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 100, standardHeaders: true, legacyHeaders: false }));

// JWT Auth middleware — forwards user context to downstream services
app.use((req, res, next) => {
  if (PUBLIC_ROUTES.some(r => req.path.startsWith(r))) return next();
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const user = jwt.verify(token, process.env.JWT_SECRET);
    // Forward verified identity — downstream services trust these headers
    req.headers['x-user-id']   = user.id;
    req.headers['x-user-role'] = user.role;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
});

// Proxy to microservices
Object.entries(SERVICES).forEach(([path, target]) => {
  app.use(path, createProxyMiddleware({ target, changeOrigin: true }));
});

// Global error handler
app.use((err, req, res, _next) => {
  res.status(err.status || 500).json({ error: 'Internal server error' });
});

app.listen(3000, () => console.log('API Gateway running on :3000'));
