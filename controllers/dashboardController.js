const asyncHandler = require('../middleware/asyncHandler');
const Admin = require('../models/Admin');
const dashboardService = require('../services/dashboardService');

const modules = {
  leaves: {
    title: 'Leave',
    heading: 'Leave management',
    summary: 'Leave approval screens are added in a later phase. Pending requests on the dashboard already read the leave_requests table.'
  }
};

function renderModule(activeNav) {
  return (req, res) => {
    const modulePage = modules[activeNav];
    res.locals.activeNav = activeNav;
    res.render('admin/module', {
      title: modulePage.title,
      heading: modulePage.heading,
      summary: modulePage.summary
    });
  };
}

function rangeFromRequest(query) {
  return dashboardService.parseRange(query.from, query.to);
}

const index = asyncHandler(async (req, res) => {
  let range;
  let pageError = '';

  try {
    range = rangeFromRequest(req.query);
  } catch (error) {
    if (!error.isOperational || error.statusCode !== 422) {
      throw error;
    }

    range = dashboardService.parseRange();
    pageError = error.message;
  }

  const data = await dashboardService.getDashboard(range);
  res.locals.activeNav = 'dashboard';
  res.render('dashboard/index', {
    title: 'Dashboard',
    pageError,
    range,
    statistics: data.statistics,
    chartsJson: dashboardService.safeJson(data.charts),
    recentEmployees: data.recentEmployees,
    recentLeaves: data.recentLeaves,
    recentAttendance: data.recentAttendance
  });
});

const statistics = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: await dashboardService.getStatistics()
  });
});

const employeeChart = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: await dashboardService.getEmployeeCharts()
  });
});

const attendanceChart = asyncHandler(async (req, res) => {
  const range = rangeFromRequest(req.query);
  res.json({
    success: true,
    data: await dashboardService.getAttendanceChart(range)
  });
});

const profile = asyncHandler(async (req, res) => {
  const admin = await Admin.findPublicById(req.session.admin.id);
  res.locals.activeNav = 'profile';
  res.render('admin/profile', {
    title: 'Profile',
    profile: admin || req.session.admin
  });
});

const settings = asyncHandler(async (req, res) => {
  const admins = await Admin.listPublic();
  res.locals.activeNav = 'settings';
  res.render('admin/settings', {
    title: 'Admin management',
    admins
  });
});

module.exports = {
  index,
  statistics,
  employeeChart,
  attendanceChart,
  profile,
  settings,
  leaves: renderModule('leaves')
};
