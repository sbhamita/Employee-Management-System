const { executor } = require('../utils/sql');

const selectSql = `
  SELECT
    c.id,
    c.employee_id,
    e.employee_code,
    e.first_name,
    e.last_name,
    c.attendance_id,
    DATE_FORMAT(c.attendance_date, '%Y-%m-%d') AS attendance_date,
    c.requested_status,
    TIME_FORMAT(c.requested_check_in, '%H:%i:%s') AS requested_check_in,
    TIME_FORMAT(c.requested_check_out, '%H:%i:%s') AS requested_check_out,
    c.reason,
    c.document_path,
    c.status,
    c.admin_remarks,
    c.reviewed_by,
    c.reviewed_at,
    c.created_at,
    c.updated_at
  FROM attendance_correction_requests AS c
  INNER JOIN employees AS e ON e.id = c.employee_id
`;

async function create(data, connection) {
  const [result] = await executor(connection).query(
    `INSERT INTO attendance_correction_requests (
      employee_id, attendance_id, attendance_date, requested_status,
      requested_check_in, requested_check_out, reason, document_path
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.employee_id,
      data.attendance_id || null,
      data.attendance_date,
      data.requested_status,
      data.requested_check_in || null,
      data.requested_check_out || null,
      data.reason,
      data.document_path || null
    ]
  );

  return result.insertId;
}

async function findById(id, connection) {
  const [rows] = await executor(connection).query(`${selectSql} WHERE c.id = ? LIMIT 1`, [id]);
  return rows[0] || null;
}

async function findOwned(id, employeeId, connection) {
  const [rows] = await executor(connection).query(
    `${selectSql} WHERE c.id = ? AND c.employee_id = ? LIMIT 1`,
    [id, employeeId]
  );
  return rows[0] || null;
}

async function findPendingForDate(employeeId, attendanceDate, connection) {
  const [rows] = await executor(connection).query(
    `${selectSql}
     WHERE c.employee_id = ? AND c.attendance_date = ? AND c.status = 'Pending'
     LIMIT 1`,
    [employeeId, attendanceDate]
  );
  return rows[0] || null;
}

async function listForEmployee(employeeId, connection) {
  const [rows] = await executor(connection).query(
    `${selectSql} WHERE c.employee_id = ? ORDER BY c.created_at DESC, c.id DESC LIMIT 50`,
    [employeeId]
  );
  return rows;
}

async function listAdmin({ status } = {}, connection) {
  const params = [];
  let sql = `${selectSql}`;

  if (status) {
    sql += ' WHERE c.status = ?';
    params.push(status);
  }

  sql += ' ORDER BY c.created_at DESC, c.id DESC LIMIT 100';
  const [rows] = await executor(connection).query(sql, params);
  return rows;
}

async function updateReview(id, fields, connection) {
  await executor(connection).query(
    `UPDATE attendance_correction_requests
     SET status = ?, admin_remarks = ?, reviewed_by = ?, reviewed_at = NOW()
     WHERE id = ?`,
    [fields.status, fields.admin_remarks || null, fields.reviewed_by, id]
  );
}

module.exports = {
  create,
  findById,
  findOwned,
  findPendingForDate,
  listForEmployee,
  listAdmin,
  updateReview
};
