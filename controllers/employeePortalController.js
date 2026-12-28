const fs = require('fs');
const path = require('path');
const { body, query, param } = require('express-validator');
const asyncHandler = require('../middleware/asyncHandler');
const { success } = require('../utils/ApiResponse');
const employeePortalService = require('../services/employeePortalService');
const AppError = require('../utils/AppError');

const profileRules = [
  body('phone').trim().isLength({ min: 7, max: 20 }).withMessage('Enter a valid phone number'),
  body('address').trim().isLength({ min: 5, max: 255 }).withMessage('Address must be between 5 and 255 characters'),
  body('date_of_birth').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Date of birth must use YYYY-MM-DD')
];

const leaveRules = [
  body('leave_type').trim().isLength({ min: 2, max: 50 }).withMessage('Leave type is required'),
  body('start_date').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Start date must use YYYY-MM-DD'),
  body('end_date').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('End date must use YYYY-MM-DD'),
  body('reason').trim().isLength({ min: 3, max: 500 }).withMessage('Reason must be between 3 and 500 characters')
];

const correctionRules = [
  body('attendance_date').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Attendance date must use YYYY-MM-DD'),
  body('requested_status').isIn(['Present', 'Absent', 'Half Day', 'Leave']).withMessage('Choose a valid attendance status'),
  body('reason').trim().isLength({ min: 5, max: 500 }).withMessage('Explain the correction in 5 to 500 characters')
];

const idRules = [
  param('id').isInt({ min: 1 }).withMessage('Id must be a positive integer').toInt()
];

const monthRules = [
  query('month').optional().matches(/^\d{4}-\d{2}$|^\d{1,2}$/).withMessage('Month must be YYYY-MM or 1-12'),
  query('year').optional().isInt({ min: 2000, max: 2100 }).withMessage('Year must be between 2000 and 2100').toInt(),
  query('status').optional().isIn(['Present', 'Absent', 'Half Day', 'Leave']).withMessage('Choose a valid attendance status')
];

function employeeId(req) {
  return req.employee.id;
}

const dashboard = asyncHandler(async (req, res) => {
  const data = await employeePortalService.dashboard(employeeId(req));
  return success(res, { message: 'Dashboard retrieved successfully', data });
});

const profile = asyncHandler(async (req, res) => {
  const data = await employeePortalService.getProfile(employeeId(req));
  return success(res, { message: 'Profile retrieved successfully', data });
});

const updateProfile = asyncHandler(async (req, res) => {
  const data = await employeePortalService.updateProfile(employeeId(req), req.body);
  return success(res, { message: 'Profile updated successfully', data });
});

const uploadPhoto = asyncHandler(async (req, res) => {
  if (req.fileError) {
    throw new AppError(req.fileError, 422);
  }

  const data = await employeePortalService.updatePhoto(employeeId(req), req.storedProfileImage);
  return success(res, { message: 'Profile photo updated successfully', data });
});

const photo = asyncHandler(async (req, res) => {
  const diskPath = await employeePortalService.photoFile(employeeId(req));
  res.setHeader('Cache-Control', 'no-store, private');
  return res.sendFile(path.resolve(diskPath));
});

const attendance = asyncHandler(async (req, res) => {
  const data = await employeePortalService.attendanceMonth(employeeId(req), req.query);
  return success(res, { message: 'Attendance retrieved successfully', data });
});

const attendanceSummary = asyncHandler(async (req, res) => {
  const data = await employeePortalService.attendanceSummary(employeeId(req), req.query);
  return success(res, { message: 'Attendance summary retrieved successfully', data });
});

const attendanceById = asyncHandler(async (req, res) => {
  const data = await employeePortalService.attendanceById(employeeId(req), req.params.id);
  return success(res, { message: 'Attendance record retrieved successfully', data });
});

const checkIn = asyncHandler(async (req, res) => {
  const data = await employeePortalService.checkIn(employeeId(req));
  return success(res, { statusCode: 201, message: 'Checked in successfully', data });
});

const checkOut = asyncHandler(async (req, res) => {
  const data = await employeePortalService.checkOut(employeeId(req));
  return success(res, { message: 'Checked out successfully', data });
});

const correctionRequest = asyncHandler(async (req, res) => {
  if (req.fileError) {
    throw new AppError(req.fileError, 422);
  }

  try {
    const data = await employeePortalService.requestCorrection(
      employeeId(req),
      req.body,
      req.storedLeaveDocument || null
    );
    return success(res, { statusCode: 201, message: 'Correction request submitted', data });
  } catch (error) {
    if (req.file) {
      fs.rmSync(req.file.path, { force: true });
    }
    throw error;
  }
});

const correctionDocument = asyncHandler(async (req, res) => {
  const diskPath = await employeePortalService.correctionDocument(employeeId(req), req.params.id);
  res.setHeader('Cache-Control', 'no-store, private');
  return res.download(diskPath);
});

const leaves = asyncHandler(async (req, res) => {
  const data = await employeePortalService.listLeaves(employeeId(req), req.query);
  return success(res, {
    message: 'Leave requests retrieved successfully',
    data: {
      rows: data.rows,
      counts: data.counts,
      filters: data.filters
    }
  });
});

const leaveBalance = asyncHandler(async (req, res) => {
  const data = await employeePortalService.leaveBalance(employeeId(req), req.query);
  return success(res, { message: 'Leave balance retrieved successfully', data });
});

const leaveById = asyncHandler(async (req, res) => {
  const data = await employeePortalService.getLeave(employeeId(req), req.params.id);
  return success(res, { message: 'Leave request retrieved successfully', data });
});

const applyLeave = asyncHandler(async (req, res) => {
  if (req.fileError) {
    throw new AppError(req.fileError, 422);
  }

  try {
    const data = await employeePortalService.applyLeave(employeeId(req), req.body, req.storedLeaveDocument || null);
    return success(res, { statusCode: 201, message: 'Leave request submitted', data });
  } catch (error) {
    if (req.file) {
      fs.rmSync(req.file.path, { force: true });
    }
    throw error;
  }
});

const cancelLeave = asyncHandler(async (req, res) => {
  const data = await employeePortalService.cancelLeave(employeeId(req), req.params.id);
  return success(res, { message: 'Leave request cancelled', data });
});

const leaveDocument = asyncHandler(async (req, res) => {
  const diskPath = await employeePortalService.leaveDocument(employeeId(req), req.params.id);
  res.setHeader('Cache-Control', 'no-store, private');
  return res.download(diskPath);
});

const notifications = asyncHandler(async (req, res) => {
  const data = await employeePortalService.listNotifications(employeeId(req));
  return success(res, { message: 'Notifications retrieved successfully', data });
});

const markNotificationRead = asyncHandler(async (req, res) => {
  const data = await employeePortalService.markNotificationRead(employeeId(req), req.params.id);
  return success(res, { message: 'Notification marked as read', data });
});

const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const data = await employeePortalService.markAllNotificationsRead(employeeId(req));
  return success(res, { message: 'Notifications marked as read', data });
});

module.exports = {
  profileRules,
  leaveRules,
  correctionRules,
  idRules,
  monthRules,
  dashboard,
  profile,
  updateProfile,
  uploadPhoto,
  photo,
  attendance,
  attendanceSummary,
  attendanceById,
  checkIn,
  checkOut,
  correctionRequest,
  correctionDocument,
  leaves,
  leaveBalance,
  leaveById,
  applyLeave,
  cancelLeave,
  leaveDocument,
  notifications,
  markNotificationRead,
  markAllNotificationsRead
};
