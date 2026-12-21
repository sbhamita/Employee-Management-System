const asyncHandler = require('../middleware/asyncHandler');
const { success } = require('../utils/ApiResponse');
const dashboardService = require('../services/dashboardService');

const statistics = asyncHandler(async (req, res) => {
  return success(res, {
    message: 'Dashboard statistics retrieved successfully',
    data: await dashboardService.getStatistics()
  });
});

const attendanceChart = asyncHandler(async (req, res) => {
  const range = dashboardService.parseRange(req.query.from || req.query.start_date, req.query.to || req.query.end_date);
  return success(res, {
    message: 'Attendance chart retrieved successfully',
    data: await dashboardService.getAttendanceChart(range)
  });
});

module.exports = {
  statistics,
  attendanceChart
};
