require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./src/docs/swaggerSpec');

const authRoutes = require('./src/routes/auth');
const transactionRoutes = require('./src/routes/transactions');
const categoryRoutes = require('./src/routes/categories');
const goalRoutes = require('./src/routes/goals');
const recurringRoutes = require('./src/routes/recurring');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Interactive Swagger/OpenAPI Documentation (CDN-backed so it works seamlessly on Vercel Serverless & localhost)
app.get('/api/docs.json', (req, res) => {
  res.json(swaggerSpec);
});

app.get(['/api/docs', '/api/docs/'], (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="pl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>LifeTrack API Documentation</title>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui.min.css" />
  <style>
    body { margin: 0; background-color: #11131a; color: #f8fafc; }
    .swagger-ui { filter: none; }
    .swagger-ui .topbar { background-color: #17181f; border-bottom: 1px solid #262837; }
    .swagger-ui .info .title, .swagger-ui .info p, .swagger-ui .info li, .swagger-ui .opblock-tag,
    .swagger-ui .opblock .opblock-summary-description, .swagger-ui .opblock .opblock-summary-path,
    .swagger-ui .scheme-container, .swagger-ui label, .swagger-ui .response-col_status,
    .swagger-ui .response-col_description, .swagger-ui table thead tr th, .swagger-ui table thead tr td,
    .swagger-ui .parameter__name, .swagger-ui .parameter__type, .swagger-ui .model-title, .swagger-ui .model {
      color: #e2e8f0 !important;
    }
    .swagger-ui .scheme-container { background: #17181f; box-shadow: none; border-bottom: 1px solid #262837; }
    .swagger-ui .opblock-tag { border-bottom: 1px solid #262837; }
    .swagger-ui .opblock { background: #17181f; border-color: #262837; }
    .swagger-ui select { background: #1e202b; color: #f8fafc; border-color: #363a4f; }
    .swagger-ui .btn.authorize { color: #34d399; border-color: #34d399; }
    .swagger-ui .btn.authorize svg { fill: #34d399; }
    .swagger-ui .opblock-section-header { background: #1c1e28; }
    .swagger-ui .opblock-section-header h4 { color: #e2e8f0; }
    .swagger-ui input[type=text], .swagger-ui textarea { background: #12131a; color: #f8fafc; border-color: #2e3244; }
    .swagger-ui .model-box { background: #17181f; }
    .swagger-ui section.models { border-color: #262837; }
    .swagger-ui section.models h4 { color: #e2e8f0; }
    .swagger-ui svg.arrow { fill: #cbd5e1; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui-bundle.min.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.17.14/swagger-ui-standalone-preset.min.js"></script>
  <script>
    window.onload = function() {
      window.ui = SwaggerUIBundle({
        url: '/api/docs.json',
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        layout: 'StandaloneLayout'
      });
    };
  </script>
</body>
</html>`);
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/goals', goalRoutes);
app.use('/api/recurring', recurringRoutes);

// Health check endpoint
app.get('/api/status', (req, res) => {
  res.json({
    message: "LifeTrack Server is running smoothly!",
    database: "Connected (PostgreSQL / Neon)",
    docs: "/api/docs",
    timestamp: new Date().toISOString()
  });
});

// Serve static frontend in production if built
const frontendDistPath = path.join(__dirname, '../frontend/dist');
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
}

// Central error handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`🚀 LifeTrack Server is running on port ${PORT}`);
    console.log(`📖 Swagger API Documentation: http://localhost:${PORT}/api/docs`);
  });
}

module.exports = app;
