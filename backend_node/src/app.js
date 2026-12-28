/**
 * Main Express Application - MVC Pattern
 */

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const path = require('path');
const { settings } = require('./config');
const { errorHandler, notFound } = require('./mvc/middleware/errorHandler');
const { handleMulterError } = require('./mvc/middleware/upload'); // ✅ Import multer error handler
const routes = require('./mvc/routes/index');

const app = express();

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// CORS
app.use(cors({
  origin: settings.corsOrigins === '*' ? true : settings.corsOrigins,
  credentials: true,
  optionsSuccessStatus: 200,
}));

// Body parsing
app.use(express.json({
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  },
  limit: '10mb',
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static files
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Request logging
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    if (settings.debug) {
      console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms`);
    }
  });
  next();
});

// Routes
app.use('/api/v1', routes);

// Health check
app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    version: settings.APP_VERSION,
    timestamp: new Date().toISOString(),
    environment: settings.env,
  });
});

// ✅ Multer error handler - Must come before 404 and global error handler
app.use(handleMulterError);

// 404 handler
app.use(notFound);

// Global error handler
app.use(errorHandler);

module.exports = { app };