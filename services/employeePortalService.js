const fs = require('fs');
const AppError = require('../utils/AppError');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const Leave = require('../models/Leave');
const EmployeeNotification = require('../models/EmployeeNotification');
const AttendanceCorrection = require('../models/AttendanceCorrection');
const attendanceService = require('./attendanceService');
const leaveService = require('./leaveService');
const leaveBalanceService = require('./leaveBalanceService');
const { removeStored, absolutePath } = require('../utils/profileImage');
const { documentDiskPath } = require('../middleware/uploadLeaveDocument');
const {
  todayIso,
  isRealDate,
  isFutureDate,
  parseMonth,
  STATUSES: ATTENDANCE_STATUSES
} = require('../utils/attendance');
const { ADMIN_TYPES, isRealDate: isLeaveDate, leaveDays } = require('../utils/leave');
const { withTransaction } = require('../utils/transaction');

function publicProfile(employee) {
  return {
    id: employee.id,
    employee_code: employee.employee_code,
    first_name: employee.first_name,
    last_name: employee.last_name,
    name: `${employee.first_name} ${employee.last_name}`,
    email: employee.email,
    phone: employee.phone,
    gender: employee.gender,
    date_of_birth: employee.date_of_birth,
    address: employee.address,
    department_id: employee.department_id,
    department_name: employee.department_name,
    designation_id: employee.designation_id,
    designation_name: employee.designation_name,
    joining_date: employee.joining_date,
    employment_status: employee.employment_status,
    account_status: employee.account_status,
    profile_image: employee.profile_image || null,
    has_profile_image: Boolean(employee.profile_image)
  };
}

async function loadEmployee(employeeId) {
  const employee = await Employee.findById(employeeId);

  if (!employee) {
    throw new AppError('Employee not found', 404);
  }

  return employee;
}

function currentTime() {
  const now = new Date();
  return [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
}

function yearBounds(year) {
  return {
    from: `${year}-01-01`,
    to: `${year}-12-31`
  };
}

async function notify(employeeId, type, title, message) {
  await EmployeeNotification.create({ employeeId, type, title, message });
}

async function dashboard(employeeId) {
  const employee = await loadEmployee(employeeId);
  const today = todayIso();
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const bounds = yearBounds(year);
  const todayRecord = await Attendance.findByEmployeeAndDate(employeeId, today);
  const todayAttendance = todayRecord ? await attendanceService.getAdminById(todayRecord.id) : null;
  const attendanceTotals = await Attendance.totalsForEmployee(employeeId, bounds.from, bounds.to);
  const monthHistory = await attendanceService.employeeHistory(employeeId, year, month);
  const leaveHistory = await leaveService.employeeHistory(employeeId, { year });
  const balances = await leaveBalanceService.list({ year, employee_id: employeeId });
  const unread = await EmployeeNotification.unreadCount(employeeId);
  const notifications = await EmployeeNotification.list(employeeId, { limit: 5 });
  const remaining = balances.balances.reduce((total, row) => total + Number(row.remaining_days || 0), 0);
  const upcomingLeaves = leaveHistory.rows
    .filter((row) => row.status === 'Approved' && row.start_date >= today)
    .slice(0, 5);

  return {
    employee: publicProfile(employee),
    today: {
      date: today,
      attendance: todayAttendance
    },
    stats: {
      presentDays: attendanceTotals.present,
      absentDays: attendanceTotals.absent,
      halfDays: attendanceTotals.half,
      leaveDays: attendanceTotals.leave,
      lateDays: attendanceTotals.late,
      approvedLeaves: leaveHistory.counts.approved,
      pendingLeaves: leaveHistory.counts.pending,
      availableLeaveBalance: remaining
    },
    monthSummary: monthHistory.summary,
    leaveBalances: balances.balances,
    recentAttendance: monthHistory.rows.slice(-5).reverse(),
    recentLeaves: leaveHistory.rows.slice(0, 5),
    upcomingLeaves,
    notifications,
    unreadNotifications: unread
  };
}

async function getProfile(employeeId) {
  return publicProfile(await loadEmployee(employeeId));
}

async function updateProfile(employeeId, input) {
  const phone = String(input.phone || '').trim();
  const address = String(input.address || '').trim();

  if (!/^[0-9+\-\s]{7,20}$/.test(phone)) {
    throw new AppError('Enter a valid phone number.', 422);
  }

  if (address.length < 5 || address.length > 255) {
    throw new AppError('Address must be between 5 and 255 characters.', 422);
  }

  const fields = { phone, address };

  if (input.date_of_birth) {
    if (!isRealDate(input.date_of_birth) || input.date_of_birth > todayIso()) {
      throw new AppError('Enter a valid date of birth.', 422);
    }
    fields.date_of_birth = input.date_of_birth;
  }

  await Employee.update(employeeId, fields);
  await notify(employeeId, 'profile_updated', 'Profile updated', 'Your permitted profile details were updated.');
  return getProfile(employeeId);
}

function workingHours(checkIn, checkOut) {
  if (!checkIn || !checkOut) {
    return null;
  }

  const [inHours, inMinutes] = String(checkIn).split(':').map(Number);
  const [outHours, outMinutes] = String(checkOut).split(':').map(Number);
  const minutes = (outHours * 60 + outMinutes) - (inHours * 60 + inMinutes);

  if (!Number.isFinite(minutes) || minutes < 0) {
    return null;
  }

  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

async function updatePhoto(employeeId, storedPath) {
  if (!storedPath) {
    throw new AppError('Profile picture must be a JPG, PNG, or WEBP image.', 422);
  }

  const employee = await loadEmployee(employeeId);
  await Employee.update(employeeId, { profile_image: storedPath });

  if (employee.profile_image && employee.profile_image !== storedPath) {
    removeStored(employee.profile_image);
  }

  await notify(employeeId, 'profile_photo', 'Profile photo updated', 'Your profile photo was replaced.');
  return getProfile(employeeId);
}

async function photoFile(employeeId) {
  const employee = await loadEmployee(employeeId);
  const diskPath = absolutePath(employee.profile_image);

  if (!diskPath || !fs.existsSync(diskPath)) {
    throw new AppError('Profile photo not found', 404);
  }

  return diskPath;
}

async function attendanceMonth(employeeId, query) {
  const parsed = parseMonth(query.month) || {
    year: Number(query.year) || new Date().getFullYear(),
    month: Number(query.month) || new Date().getMonth() + 1
  };

  if (!parsed.year || parsed.month < 1 || parsed.month > 12) {
    throw new AppError('Choose a valid month and year.', 422);
  }

  const history = await attendanceService.employeeHistory(employeeId, parsed.year, parsed.month);
  const today = todayIso();
  const todayRow = await Attendance.findByEmployeeAndDate(employeeId, today);
  const corrections = await AttendanceCorrection.listForEmployee(employeeId);
  const status = String(query.status || '').trim();
  const rows = history.rows
    .filter((row) => !status || row.status === status)
    .map((row) => ({
      ...row,
      working_hours: workingHours(row.check_in, row.check_out)
    }));

  return {
    ...history,
    rows,
    employee: publicProfile(history.employee),
    today: todayRow ? await attendanceService.getAdminById(todayRow.id) : null,
    corrections
  };
}

async function attendanceSummary(employeeId, query) {
  const year = Number(query.year) || new Date().getFullYear();
  const month = query.month ? Number(query.month) : null;

  if (month) {
    const history = await attendanceService.employeeHistory(employeeId, year, month);
    return {
      year,
      month,
      summary: history.summary
    };
  }

  const totals = await Attendance.totalsForEmployee(employeeId, `${year}-01-01`, `${year}-12-31`);
  return { year, summary: totals };
}

async function attendanceById(employeeId, id) {
  const record = await attendanceService.getAdminById(id);

  if (Number(record.employee_id) !== Number(employeeId)) {
    throw new AppError('Attendance record not found', 404);
  }

  return record;
}

async function checkIn(employeeId) {
  const employee = await loadEmployee(employeeId);

  if (employee.employment_status !== 'Active') {
    throw new AppError('Only active employees can check in.', 422);
  }

  const today = todayIso();
  const existing = await Attendance.findByEmployeeAndDate(employeeId, today);

  if (existing) {
    throw new AppError('Attendance for today is already recorded.', 409);
  }

  const id = await Attendance.create({
    employee_id: employeeId,
    attendance_date: today,
    status: 'Present',
    check_in: currentTime(),
    check_out: null,
    remarks: 'Checked in from the employee portal.'
  });

  return attendanceService.getAdminById(id);
}

async function checkOut(employeeId) {
  const today = todayIso();
  const existing = await Attendance.findByEmployeeAndDate(employeeId, today);

  if (!existing) {
    throw new AppError('Check in before checking out.', 422);
  }

  const record = await attendanceService.getAdminById(existing.id);

  if (record.check_out) {
    throw new AppError('You have already checked out today.', 409);
  }

  if (!record.check_in) {
    throw new AppError('Today’s attendance does not have a check-in time.', 422);
  }

  await Attendance.update(existing.id, { check_out: currentTime() });
  return attendanceService.getAdminById(existing.id);
}

async function requestCorrection(employeeId, input, documentPath) {
  const attendanceDate = String(input.attendance_date || '').trim();
  const requestedStatus = String(input.requested_status || '').trim();
  const reason = String(input.reason || '').trim();

  if (!isRealDate(attendanceDate) || isFutureDate(attendanceDate)) {
    throw new AppError('Choose a valid attendance date that is not in the future.', 422);
  }

  if (attendanceDate === todayIso()) {
    throw new AppError('Use check-in and check-out for today. Corrections are for earlier dates.', 422);
  }

  if (!ATTENDANCE_STATUSES.includes(requestedStatus)) {
    throw new AppError('Requested status must be Present, Absent, Half Day, or Leave.', 422);
  }

  if (reason.length < 5 || reason.length > 500) {
    throw new AppError('Explain the correction in 5 to 500 characters.', 422);
  }

  const pending = await AttendanceCorrection.findPendingForDate(employeeId, attendanceDate);

  if (pending) {
    throw new AppError('A correction request for that date is already pending.', 409);
  }

  const existing = await Attendance.findByEmployeeAndDate(employeeId, attendanceDate);
  const id = await AttendanceCorrection.create({
    employee_id: employeeId,
    attendance_id: existing ? existing.id : null,
    attendance_date: attendanceDate,
    requested_status: requestedStatus,
    requested_check_in: input.requested_check_in || null,
    requested_check_out: input.requested_check_out || null,
    reason,
    document_path: documentPath || null
  });

  await notify(
    employeeId,
    'attendance_correction',
    'Attendance correction submitted',
    `Your correction request for ${attendanceDate} is waiting for administrator review.`
  );

  return AttendanceCorrection.findOwned(id, employeeId);
}

async function listLeaves(employeeId, query) {
  return leaveService.employeeHistory(employeeId, query);
}

async function leaveBalance(employeeId, query) {
  const year = Number(query.year) || new Date().getFullYear();
  return leaveBalanceService.list({ year, employee_id: employeeId });
}

async function getLeave(employeeId, id) {
  const record = await leaveService.getById(id);

  if (Number(record.employee_id) !== Number(employeeId)) {
    throw new AppError('Leave request not found', 404);
  }

  return record;
}

async function applyLeave(employeeId, input, documentPath) {
  const employee = await loadEmployee(employeeId);
  const startDate = String(input.start_date || '').trim();
  const endDate = String(input.end_date || '').trim();
  const leaveType = String(input.leave_type || '').trim();

  if (employee.employment_status !== 'Active') {
    throw new AppError('Only active employees can apply for leave.', 422);
  }

  if (!isLeaveDate(startDate) || !isLeaveDate(endDate)) {
    throw new AppError('Leave dates must use YYYY-MM-DD.', 422);
  }

  if (startDate < employee.joining_date) {
    throw new AppError('Leave cannot start before the joining date.', 422);
  }

  if (endDate < startDate) {
    throw new AppError('End date cannot precede start date.', 422);
  }

  await leaveBalanceService.assertCanApprove(
    employeeId,
    leaveType,
    startDate,
    leaveDays(startDate, endDate)
  );

  const record = await leaveService.create({
    employee_id: employeeId,
    leave_type: leaveType,
    start_date: startDate,
    end_date: endDate,
    reason: input.reason,
    status: 'Pending',
    document_path: documentPath || null
  }, { adminTypesOnly: true });

  await notify(
    employeeId,
    'leave_submitted',
    'Leave application received',
    `Your ${leaveType} request from ${startDate} to ${endDate} is pending review.`
  );

  return record;
}

async function cancelLeave(employeeId, id) {
  const record = await leaveService.cancel(id, employeeId);
  await notify(
    employeeId,
    'leave_cancelled',
    'Leave request cancelled',
    `Your ${record.leave_type} request from ${record.start_date} to ${record.end_date} was cancelled.`
  );
  return record;
}

async function correctionDocument(employeeId, id) {
  const record = await AttendanceCorrection.findOwned(id, employeeId);

  if (!record || !record.document_path) {
    throw new AppError('Supporting document not found', 404);
  }

  const diskPath = documentDiskPath(record.document_path);

  if (!diskPath || !fs.existsSync(diskPath)) {
    throw new AppError('Supporting document not found', 404);
  }

  return diskPath;
}

async function adminCorrectionDocument(id) {
  const record = await AttendanceCorrection.findById(id);

  if (!record || !record.document_path) {
    throw new AppError('Supporting document not found', 404);
  }

  const diskPath = documentDiskPath(record.document_path);

  if (!diskPath || !fs.existsSync(diskPath)) {
    throw new AppError('Supporting document not found', 404);
  }

  return diskPath;
}

async function leaveDocument(employeeId, id) {
  const record = await getLeave(employeeId, id);

  if (!record.document_path) {
    throw new AppError('Supporting document not found', 404);
  }

  const diskPath = documentDiskPath(record.document_path);

  if (!diskPath || !fs.existsSync(diskPath)) {
    throw new AppError('Supporting document not found', 404);
  }

  return diskPath;
}

async function listNotifications(employeeId) {
  const rows = await EmployeeNotification.list(employeeId);
  const unread = await EmployeeNotification.unreadCount(employeeId);
  return { rows, unread };
}

async function markNotificationRead(employeeId, id) {
  const record = await EmployeeNotification.findOwned(id, employeeId);

  if (!record) {
    throw new AppError('Notification not found', 404);
  }

  await EmployeeNotification.markRead(id, employeeId);
  return { ...record, is_read: true };
}

async function markAllNotificationsRead(employeeId) {
  await EmployeeNotification.markAllRead(employeeId);
  return listNotifications(employeeId);
}

async function notifyLeaveDecision(record, decision) {
  await notify(
    record.employee_id,
    decision === 'Approved' ? 'leave_approved' : 'leave_rejected',
    decision === 'Approved' ? 'Leave approved' : 'Leave rejected',
    `Your ${record.leave_type} request from ${record.start_date} to ${record.end_date} was ${decision.toLowerCase()}.`
  );
}

async function listCorrections(status) {
  return AttendanceCorrection.listAdmin({ status });
}

async function reviewCorrection(id, { adminId, decision, remarks }) {
  const note = String(remarks || '').trim();

  if (!['Approved', 'Rejected'].includes(decision)) {
    throw new AppError('Decision must be Approved or Rejected.', 422);
  }

  if (decision === 'Rejected' && !note) {
    throw new AppError('A rejection reason is required.', 422);
  }

  return withTransaction(async (connection) => {
    const current = await AttendanceCorrection.findById(id, connection);

    if (!current) {
      throw new AppError('Correction request not found', 404);
    }

    if (current.status !== 'Pending') {
      throw new AppError(`This request is already ${current.status.toLowerCase()}.`, 409);
    }

    if (decision === 'Approved') {
      const existing = await Attendance.findByEmployeeAndDate(current.employee_id, current.attendance_date, connection);
      const payload = {
        employee_id: current.employee_id,
        attendance_date: current.attendance_date,
        status: current.requested_status,
        check_in: current.requested_check_in,
        check_out: current.requested_check_out,
        remarks: `Corrected after employee request #${current.id}.`
      };

      if (existing) {
        await Attendance.update(existing.id, payload, connection);
      } else {
        await Attendance.create(payload, connection);
      }
    }

    await AttendanceCorrection.updateReview(id, {
      status: decision,
      admin_remarks: note || null,
      reviewed_by: adminId
    }, connection);

    await EmployeeNotification.create({
      employeeId: current.employee_id,
      type: decision === 'Approved' ? 'attendance_correction_approved' : 'attendance_correction_rejected',
      title: decision === 'Approved' ? 'Attendance correction approved' : 'Attendance correction rejected',
      message: `Your correction request for ${current.attendance_date} was ${decision.toLowerCase()}.`
    }, connection);

    return AttendanceCorrection.findById(id, connection);
  });
}

module.exports = {
  dashboard,
  getProfile,
  updateProfile,
  updatePhoto,
  photoFile,
  attendanceMonth,
  attendanceSummary,
  attendanceById,
  checkIn,
  checkOut,
  requestCorrection,
  correctionDocument,
  adminCorrectionDocument,
  listLeaves,
  leaveBalance,
  getLeave,
  applyLeave,
  cancelLeave,
  leaveDocument,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  notifyLeaveDecision,
  listCorrections,
  reviewCorrection,
  publicProfile,
  ADMIN_TYPES
};
