-- Phase 9 leave management.
-- Run this once on an existing employee_management database.
-- It does not drop leave_requests and it keeps every current row.
-- Existing leave types Annual, Sick, and Unpaid stay valid.

USE employee_management;

ALTER TABLE leave_requests
  ADD COLUMN total_days DECIMAL(5,1) NOT NULL DEFAULT 1 AFTER end_date,
  ADD COLUMN admin_remarks VARCHAR(500) NULL AFTER reason,
  ADD COLUMN reviewed_by INT UNSIGNED NULL AFTER status,
  ADD COLUMN reviewed_at DATETIME NULL AFTER reviewed_by,
  ADD COLUMN document_path VARCHAR(255) NULL AFTER reviewed_at;

UPDATE leave_requests
SET total_days = DATEDIFF(end_date, start_date) + 1;

ALTER TABLE leave_requests
  ADD CONSTRAINT fk_leave_requests_reviewer
    FOREIGN KEY (reviewed_by) REFERENCES admins (id)
    ON DELETE SET NULL
    ON UPDATE CASCADE;

CREATE TABLE leave_allocations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  leave_type VARCHAR(50) NOT NULL,
  year SMALLINT UNSIGNED NOT NULL,
  allocated_days DECIMAL(5,1) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_leave_allocation_type_year (leave_type, year),
  CONSTRAINT chk_leave_allocation_days CHECK (allocated_days >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE leave_balances (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  employee_id INT UNSIGNED NOT NULL,
  leave_type VARCHAR(50) NOT NULL,
  year SMALLINT UNSIGNED NOT NULL,
  allocated_days DECIMAL(5,1) NOT NULL,
  used_days DECIMAL(5,1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_leave_balance_employee_type_year (employee_id, leave_type, year),
  KEY idx_leave_balance_year (year),
  CONSTRAINT chk_leave_balance_allocated CHECK (allocated_days >= 0),
  CONSTRAINT chk_leave_balance_used CHECK (used_days >= 0),
  CONSTRAINT fk_leave_balances_employee
    FOREIGN KEY (employee_id) REFERENCES employees (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO leave_allocations (leave_type, year, allocated_days) VALUES
  ('Casual Leave', 2026, 12),
  ('Sick Leave', 2026, 10),
  ('Earned Leave', 2026, 15),
  ('Casual Leave', 2027, 12),
  ('Sick Leave', 2027, 10),
  ('Earned Leave', 2027, 15);

INSERT INTO leave_balances (employee_id, leave_type, year, allocated_days, used_days)
SELECT e.id, a.leave_type, a.year, a.allocated_days, 0
FROM employees AS e
CROSS JOIN leave_allocations AS a;

UPDATE leave_balances AS b
INNER JOIN (
  SELECT
    employee_id,
    YEAR(start_date) AS year,
    CASE
      WHEN leave_type IN ('Sick Leave', 'Sick') THEN 'Sick Leave'
      WHEN leave_type IN ('Earned Leave', 'Annual') THEN 'Earned Leave'
      WHEN leave_type = 'Casual Leave' THEN 'Casual Leave'
      ELSE NULL
    END AS balance_type,
    SUM(total_days) AS used_days
  FROM leave_requests
  WHERE status = 'Approved'
  GROUP BY employee_id, YEAR(start_date), balance_type
) AS used
  ON used.employee_id = b.employee_id
 AND used.year = b.year
 AND used.balance_type = b.leave_type
SET b.used_days = used.used_days;
