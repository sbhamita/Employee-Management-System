-- Phase 11 security hardening.
-- Run this once on an existing employee_management database.
-- It keeps every current admin row and adds login lockout columns.

USE employee_management;

ALTER TABLE admins
  ADD COLUMN failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0 AFTER role,
  ADD COLUMN locked_until DATETIME NULL AFTER failed_login_attempts;
