-- Phase 13 employee portal.
-- Run this once on an existing employee_management database.
-- Fresh schema.sql imports already include these changes.
-- Prefer: npm run db:employee-portal
-- That script adds missing columns and tables without dropping data.

USE employee_management;

ALTER TABLE employees
  ADD COLUMN password_hash VARCHAR(255) NULL AFTER profile_image,
  ADD COLUMN account_status ENUM('Pending', 'Active', 'Disabled') NOT NULL DEFAULT 'Pending' AFTER password_hash,
  ADD COLUMN password_changed_at DATETIME NULL AFTER account_status,
  ADD COLUMN last_login_at DATETIME NULL AFTER password_changed_at,
  ADD COLUMN failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0 AFTER last_login_at,
  ADD COLUMN locked_until DATETIME NULL AFTER failed_login_attempts,
  ADD KEY idx_employees_account_status (account_status);

ALTER TABLE leave_requests
  MODIFY COLUMN status ENUM('Pending', 'Approved', 'Rejected', 'Cancelled') NOT NULL DEFAULT 'Pending';

CREATE TABLE IF NOT EXISTS employee_password_resets (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS employee_notifications (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_correction_requests (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
