-- Sample data for employee_management.
-- Import database/schema.sql first.
-- The default admin password is documented in README.md. Only the bcrypt hash is stored here.

USE employee_management;

INSERT INTO admins (name, email, password, role) VALUES
  (
    'System Admin',
    'admin@ems.local',
    '$2b$10$wn.wAO5yhM4s0SQtGp0IN.hXzaJVkZ55QwpGVlMkOwE/bFngFOUOS',
    'admin'
  );

INSERT INTO departments (department_name, description, status) VALUES
  ('Human Resources', 'Hiring, employee records, and workplace policies.', 'Active'),
  ('Engineering', 'Designs and maintains internal software.', 'Active'),
  ('Finance', 'Budgets, invoices, and salary processing.', 'Active'),
  ('Operations', 'Coordinates office and day-to-day operations.', 'Active');

INSERT INTO designations (department_id, designation_name, description) VALUES
  (1, 'HR Manager', 'Leads the human resources team.'),
  (1, 'HR Executive', 'Handles employee records and onboarding.'),
  (2, 'Engineering Manager', 'Leads engineering delivery.'),
  (2, 'Software Engineer', 'Builds and maintains application features.'),
  (3, 'Accountant', 'Maintains accounts and payroll records.'),
  (4, 'Operations Coordinator', 'Coordinates daily operational work.');

INSERT INTO employees (
  employee_code, first_name, last_name, email, phone, gender, date_of_birth,
  address, department_id, designation_id, joining_date, salary, employment_status, profile_image,
  password_hash, account_status, password_changed_at
) VALUES
  ('EMP001', 'Priya', 'Sharma', 'priya.sharma@ems.local', '9876543210', 'Female', '1992-04-12', '12 Park Street, Kolkata', 1, 1, '2022-01-10', 85000.00, 'Active', NULL, '$2b$10$rgI7/UILE5kQpI4f2Hs36eO0ef6FsHy.VTxcVQtUgRp9Q3cLWtj1W', 'Active', NOW()),
  ('EMP002', 'Arjun', 'Mehta', 'arjun.mehta@ems.local', '9876543211', 'Male', '1996-08-03', '44 Lake Road, Kolkata', 2, 4, '2023-03-15', 72000.00, 'Active', NULL, '$2b$10$rgI7/UILE5kQpI4f2Hs36eO0ef6FsHy.VTxcVQtUgRp9Q3cLWtj1W', 'Active', NOW()),
  ('EMP003', 'Neha', 'Kapoor', 'neha.kapoor@ems.local', '9876543212', 'Female', '1994-11-21', '8 MG Road, Bengaluru', 3, 5, '2021-07-01', 68000.00, 'Active', NULL, '$2b$10$rgI7/UILE5kQpI4f2Hs36eO0ef6FsHy.VTxcVQtUgRp9Q3cLWtj1W', 'Active', NOW()),
  ('EMP004', 'Rahul', 'Das', 'rahul.das@ems.local', '9876543213', 'Male', '1990-01-30', '19 Station Road, Howrah', 4, 6, '2020-09-18', 54000.00, 'Active', NULL, '$2b$10$rgI7/UILE5kQpI4f2Hs36eO0ef6FsHy.VTxcVQtUgRp9Q3cLWtj1W', 'Active', NOW()),
  ('EMP005', 'Ananya', 'Iyer', 'ananya.iyer@ems.local', '9876543214', 'Female', '1988-06-09', '5 Residency Road, Bengaluru', 2, 3, '2019-02-11', 110000.00, 'Active', NULL, '$2b$10$rgI7/UILE5kQpI4f2Hs36eO0ef6FsHy.VTxcVQtUgRp9Q3cLWtj1W', 'Active', NOW()),
  ('EMP006', 'Vikram', 'Singh', 'vikram.singh@ems.local', '9876543215', 'Male', '1998-12-02', '77 College Street, Kolkata', 1, 2, '2024-05-06', 42000.00, 'Inactive', NULL, NULL, 'Disabled', NULL);

INSERT INTO attendance (employee_id, attendance_date, status, check_in, check_out) VALUES
  (1, '2026-12-01', 'Present', '09:05:00', '18:02:00'),
  (1, '2026-12-02', 'Present', '09:12:00', '18:10:00'),
  (2, '2026-12-01', 'Present', '09:40:00', '18:30:00'),
  (2, '2026-12-02', 'Leave', NULL, NULL),
  (3, '2026-12-01', 'Absent', NULL, NULL),
  (3, '2026-12-02', 'Leave', NULL, NULL),
  (4, '2026-12-01', 'Present', '08:55:00', '17:45:00'),
  (5, '2026-12-01', 'Present', '09:00:00', '18:15:00'),
  (6, '2026-12-01', 'Absent', NULL, NULL);

INSERT INTO leave_requests (employee_id, leave_type, start_date, end_date, total_days, reason, status) VALUES
  (2, 'Annual', '2026-12-15', '2026-12-16', 2, 'Family travel.', 'Pending'),
  (3, 'Sick', '2026-12-02', '2026-12-02', 1, 'Fever and rest advised.', 'Approved'),
  (4, 'Unpaid', '2026-11-20', '2026-11-21', 2, 'Personal work outside the city.', 'Rejected');

INSERT INTO leave_allocations (leave_type, year, allocated_days) VALUES
  ('Casual Leave', 2026, 12),
  ('Sick Leave', 2026, 10),
  ('Earned Leave', 2026, 15),
  ('Casual Leave', 2027, 12),
  ('Sick Leave', 2027, 10),
  ('Earned Leave', 2027, 15);

INSERT INTO leave_balances (employee_id, leave_type, year, allocated_days, used_days)
SELECT e.id, a.leave_type, a.year, a.allocated_days,
  CASE
    WHEN e.id = 3 AND a.leave_type = 'Sick Leave' AND a.year = 2026 THEN 1
    ELSE 0
  END
FROM employees AS e
CROSS JOIN leave_allocations AS a;
