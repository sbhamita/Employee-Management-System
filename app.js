const path = require('path');
const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');

const { isProduction, buildSessionMiddleware } = require('./config/session');
const apiRoutes = require('./routes/apiRoutes');
const apiV1Routes = require('./routes/apiV1Routes');
const employeePortalRoutes = require('./routes/employeePortalRoutes');
const adminAuthRoutes = require('./routes/adminAuthRoutes');
const adminDashboardRoutes = require('./routes/adminDashboardRoutes');
const adminEmployeeRoutes = require('./routes/adminEmployeeRoutes');
const adminDepartmentRoutes = require('./routes/adminDepartmentRoutes');
const adminDesignationRoutes = require('./routes/adminDesignationRoutes');
const adminAttendanceRoutes = require('./routes/adminAttendanceRoutes');
const adminLeaveRoutes = require('./routes/adminLeaveRoutes');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const healthController = require('./controllers/healthController');
const { requireUploadSession } = require('./middleware/uploadAccess');
const noCache = require('./middleware/noCache');
const { apiRateLimit, adminMutationRateLimit } = require('./middleware/rateLimits');
const logger = require('./utils/logger');

const app = express();

if (!process.env.SESSION_SECRET) {
  logger.warn('SESSION_SECRET is not set. Using a development-only session secret.');
}

if (isProduction) {
  app.set('trust proxy', 1);
}

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(
  helmet({
    strictTransportSecurity: isProduction,
    referrerPolicy: { policy: 'no-referrer' },
    contentSecurityPolicy: {
      directives: {
        'upgrade-insecure-requests': isProduction ? [] : null,
        'script-src': ["'self'", 'https://cdn.jsdelivr.net'],
        'style-src': ["'self'", 'https://cdn.jsdelivr.net', "'unsafe-inline'"],
        'font-src': ["'self'", 'https://cdn.jsdelivr.net'],
        'img-src': ["'self'", 'data:', 'blob:'],
        'connect-src': ["'self'"]
      }
    }
  })
);

if (isProduction) {
  app.use(
    morgan('combined', {
      stream: {
        write(line) {
          logger.info(line.trim());
        }
      }
    })
  );
} else {
  app.use(morgan('dev'));
}

app.use(express.json({ limit: '200kb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
const corsOrigin = process.env.CORS_ORIGIN;
const allowedOrigins = new Set();

if (corsOrigin && corsOrigin !== '*') {
  allowedOrigins.add(corsOrigin);
}

if (!isProduction) {
  allowedOrigins.add('http://localhost:5173');
  allowedOrigins.add('http://127.0.0.1:5173');
}

if (allowedOrigins.size > 0) {
  app.use((req, res, next) => {
    const requestOrigin = req.headers.origin;

    if (requestOrigin && allowedOrigins.has(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
    }

    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, X-CSRF-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');

    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }

    return next();
  });
}

const sessionSetup = buildSessionMiddleware();
if (sessionSetup.store) {
  app.set('sessionStore', sessionSetup.store);
}
app.use(sessionSetup.middleware);
app.use((req, res, next) => {
  res.locals.flash = req.session && req.session.flash ? req.session.flash : null;

  if (req.session && req.session.flash && !req.originalUrl.startsWith('/api/')) {
    delete req.session.flash;
  }

  next();
});

app.use('/uploads', requireUploadSession);
app.use(express.static(path.join(__dirname, 'public')));
app.use((req, res, next) => {
  if (req.session && req.session.admin && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    logger.info('Administrative request', {
      adminId: req.session.admin.id,
      method: req.method,
      path: req.path
    });
  }

  next();
});

app.get('/favicon.ico', (req, res) => {
  res.status(204).end();
});

app.get('/health', healthController.health);

app.get('/', (req, res) => {
  res.render('index', {
    title: 'Employee Management System'
  });
});

app.use('/api/v1/employee', noCache, apiRateLimit, employeePortalRoutes);
app.use('/api/v1', noCache, apiRateLimit, apiV1Routes);
app.use('/api', noCache, apiRateLimit, apiRoutes);
app.use('/admin', noCache);
app.use('/admin', adminMutationRateLimit);
app.use('/admin', adminAuthRoutes);
app.use('/admin/employees', adminEmployeeRoutes);
app.use('/admin/departments', adminDepartmentRoutes);
app.use('/admin/designations', adminDesignationRoutes);
app.use('/admin/attendance', adminAttendanceRoutes);
app.use('/admin/leaves', adminLeaveRoutes);
app.use('/admin', adminDashboardRoutes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
