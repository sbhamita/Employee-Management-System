-- Employee self-registration statuses and correction attachments.
-- Prefer: npm run db:employee-portal
-- A fresh schema.sql import already includes these changes.

USE employee_management;

ALTER TABLE employees
  MODIFY COLUMN account_status ENUM('Pending', 'Active', 'Rejected', 'Disabled') NOT NULL DEFAULT 'Pending';

ALTER TABLE attendance_correction_requests
  ADD COLUMN document_path VARCHAR(255) NULL AFTER reason;
