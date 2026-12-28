require('dotenv').config();

const mysql = require('mysql2/promise');

async function columnExists(connection, table, column) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS total
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return Number(rows[0].total) > 0;
}

async function tableExists(connection, table) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS total
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [table]
  );
  return Number(rows[0].total) > 0;
}

async function indexExists(connection, table, index) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS total
     FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [table, index]
  );
  return Number(rows[0].total) > 0;
}

async function main() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'employee_management',
    multipleStatements: true
  });

  try {
    const additions = [
      ['password_hash', 'ALTER TABLE employees ADD COLUMN password_hash VARCHAR(255) NULL AFTER profile_image'],
      ['account_status', "ALTER TABLE employees ADD COLUMN account_status ENUM('Pending', 'Active', 'Disabled') NOT NULL DEFAULT 'Pending' AFTER password_hash"],
      ['password_changed_at', 'ALTER TABLE employees ADD COLUMN password_changed_at DATETIME NULL AFTER account_status'],
      ['last_login_at', 'ALTER TABLE employees ADD COLUMN last_login_at DATETIME NULL AFTER password_changed_at'],
      ['failed_login_attempts', 'ALTER TABLE employees ADD COLUMN failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0 AFTER last_login_at'],
      ['locked_until', 'ALTER TABLE employees ADD COLUMN locked_until DATETIME NULL AFTER failed_login_attempts']
    ];

    for (const [column, sql] of additions) {
      if (!(await columnExists(connection, 'employees', column))) {
        await connection.query(sql);
        console.log(`Added employees.${column}`);
      }
    }

    if (!(await indexExists(connection, 'employees', 'idx_employees_account_status'))) {
      await connection.query('ALTER TABLE employees ADD KEY idx_employees_account_status (account_status)');
    }

    await connection.query(
      "ALTER TABLE leave_requests MODIFY COLUMN status ENUM('Pending', 'Approved', 'Rejected', 'Cancelled') NOT NULL DEFAULT 'Pending'"
    );

    if (!(await tableExists(connection, 'employee_password_resets'))) {
      await connection.query(`
        CREATE TABLE employee_password_resets (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          employee_id INT UNSIGNED NOT NULL,
          token_hash CHAR(64) NOT NULL,
          expires_at DATETIME NOT NULL,
          used_at DATETIME NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_employee_password_resets_token (token_hash),
          KEY idx_employee_password_resets_employee (employee_id),
          CONSTRAINT fk_employee_password_resets_employee
            FOREIGN KEY (employee_id) REFERENCES employees (id)
            ON DELETE CASCADE
            ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      console.log('Created employee_password_resets');
    }

    if (!(await tableExists(connection, 'employee_notifications'))) {
      await connection.query(`
        CREATE TABLE employee_notifications (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          employee_id INT UNSIGNED NOT NULL,
          type VARCHAR(50) NOT NULL,
          title VARCHAR(150) NOT NULL,
          message VARCHAR(500) NOT NULL,
          is_read TINYINT(1) NOT NULL DEFAULT 0,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_employee_notifications_employee (employee_id, is_read, created_at),
          CONSTRAINT fk_employee_notifications_employee
            FOREIGN KEY (employee_id) REFERENCES employees (id)
            ON DELETE CASCADE
            ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      console.log('Created employee_notifications');
    }

    if (!(await tableExists(connection, 'attendance_correction_requests'))) {
      await connection.query(`
        CREATE TABLE attendance_correction_requests (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          employee_id INT UNSIGNED NOT NULL,
          attendance_id INT UNSIGNED NULL,
          attendance_date DATE NOT NULL,
          requested_status ENUM('Present', 'Absent', 'Half Day', 'Leave') NOT NULL,
          requested_check_in TIME NULL,
          requested_check_out TIME NULL,
          reason VARCHAR(500) NOT NULL,
          status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
          admin_remarks VARCHAR(500) NULL,
          reviewed_by INT UNSIGNED NULL,
          reviewed_at DATETIME NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_attendance_corrections_employee (employee_id, status),
          KEY idx_attendance_corrections_date (attendance_date),
          CONSTRAINT fk_attendance_corrections_employee
            FOREIGN KEY (employee_id) REFERENCES employees (id)
            ON DELETE CASCADE
            ON UPDATE CASCADE,
          CONSTRAINT fk_attendance_corrections_attendance
            FOREIGN KEY (attendance_id) REFERENCES attendance (id)
            ON DELETE SET NULL
            ON UPDATE CASCADE,
          CONSTRAINT fk_attendance_corrections_reviewer
            FOREIGN KEY (reviewed_by) REFERENCES admins (id)
            ON DELETE SET NULL
            ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      console.log('Created attendance_correction_requests');
    }

    if (process.env.NODE_ENV !== 'production') {
      const seedHash = '$2b$10$rgI7/UILE5kQpI4f2Hs36eO0ef6FsHy.VTxcVQtUgRp9Q3cLWtj1W';
      await connection.query(
        `UPDATE employees
         SET password_hash = ?, account_status = 'Active', password_changed_at = NOW()
         WHERE email IN (
           'priya.sharma@ems.local',
           'arjun.mehta@ems.local',
           'neha.kapoor@ems.local',
           'rahul.das@ems.local',
           'ananya.iyer@ems.local'
         ) AND (password_hash IS NULL OR password_hash = '')`,
        [seedHash]
      );
      await connection.query(
        `UPDATE employees
         SET account_status = 'Disabled'
         WHERE email = 'vikram.singh@ems.local' AND account_status = 'Pending'`
      );
    }

    await connection.query(
      "ALTER TABLE employees MODIFY COLUMN account_status ENUM('Pending', 'Active', 'Rejected', 'Disabled') NOT NULL DEFAULT 'Pending'"
    );

    if (!(await columnExists(connection, 'attendance_correction_requests', 'document_path'))) {
      await connection.query(
        'ALTER TABLE attendance_correction_requests ADD COLUMN document_path VARCHAR(255) NULL AFTER reason'
      );
    }

    console.log(`Employee portal schema is ready on ${process.env.DB_NAME || 'employee_management'}.`);

  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
