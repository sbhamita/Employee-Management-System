-- Phase 8 attendance fields.
-- Run this once on an existing employee_management database.
-- It does not drop the attendance table and it keeps every current row.
-- Present, Absent, and Leave values stay valid. New rows may also use Half Day.
-- remarks is empty for rows that were saved before this change.

USE employee_management;

ALTER TABLE attendance
  MODIFY COLUMN status ENUM('Present', 'Absent', 'Half Day', 'Leave') NOT NULL,
  ADD COLUMN remarks VARCHAR(500) NULL AFTER check_out;
