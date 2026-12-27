(function () {
  const form = document.querySelector('#attendanceModalForm');
  const title = document.querySelector('#attendanceFormTitle');
  const submit = form ? form.querySelector('[data-modal-submit]') : null;
  const employeeField = document.querySelector('#att_employee_id');
  const dateField = document.querySelector('#att_attendance_date');

  function detailItem(label, value) {
    return `<div><dt>${label}</dt><dd>${window.EmsModal.text(value)}</dd></div>`;
  }

  function setCreateMode() {
    employeeField.disabled = false;
    dateField.readOnly = false;
    employeeField.required = true;
    dateField.required = true;
  }

  function setEditMode() {
    employeeField.disabled = true;
    dateField.readOnly = true;
  }

  function openCreate() {
    window.EmsModal.resetForm(form);
    form.action = '/admin/attendance';
    title.textContent = 'Add attendance';
    submit.textContent = 'Save attendance';
    setCreateMode();
    form.querySelector('#att_status').value = 'Present';
    window.EmsModal.open('attendanceFormModal');
  }

  async function openEdit(id) {
    window.EmsModal.setLoading('attendanceFormModal', true);
    window.EmsModal.open('attendanceFormModal');

    try {
      const payload = await window.EmsModal.fetchJson(`/admin/attendance/${id}/edit`);
      const record = payload.record;
      window.EmsModal.resetForm(form);
      form.action = `/admin/attendance/${record.id}/update`;
      title.textContent = 'Edit attendance';
      submit.textContent = 'Save changes';
      window.EmsModal.fillForm(form, {
        employee_id: record.employee_id,
        attendance_date: window.EmsModal.dateValue(record.attendance_date),
        status: record.status,
        check_in: window.EmsModal.timeValue(record.check_in),
        check_out: window.EmsModal.timeValue(record.check_out),
        remarks: record.remarks || ''
      });
      setEditMode();
    } catch (error) {
      window.EmsForm.showErrors(form, {}, error.message);
    } finally {
      window.EmsModal.setLoading('attendanceFormModal', false);
    }
  }

  async function openView(id) {
    window.EmsModal.setLoading('attendanceViewModal', true);
    window.EmsModal.open('attendanceViewModal');

    try {
      const payload = await window.EmsModal.fetchJson(`/admin/attendance/${id}`);
      const record = payload.record;
      document.querySelector('#attendanceViewTitle').textContent = `${record.first_name} ${record.last_name}`;
      document.querySelector('#attendanceViewDetails').innerHTML = [
        detailItem('Employee', `${record.first_name} ${record.last_name}`),
        detailItem('Employee ID', record.employee_code),
        detailItem('Department', record.department_name),
        detailItem('Attendance date', window.EmsModal.dateValue(record.attendance_date)),
        detailItem('Check-in', window.EmsModal.timeValue(record.check_in)),
        detailItem('Check-out', window.EmsModal.timeValue(record.check_out)),
        detailItem('Attendance status', record.status),
        detailItem('Remarks', record.remarks),
        detailItem('Created', record.created_at),
        detailItem('Updated', record.updated_at)
      ].join('');
    } catch (error) {
      document.querySelector('#attendanceViewDetails').innerHTML = `<div class="form-span"><dd>${error.message}</dd></div>`;
    } finally {
      window.EmsModal.setLoading('attendanceViewModal', false);
    }
  }

  document.querySelectorAll('[data-attendance-create]').forEach((button) => {
    button.addEventListener('click', openCreate);
  });
  document.querySelectorAll('[data-attendance-edit]').forEach((button) => {
    button.addEventListener('click', () => openEdit(button.getAttribute('data-attendance-edit')));
  });
  document.querySelectorAll('[data-attendance-view]').forEach((button) => {
    button.addEventListener('click', () => openView(button.getAttribute('data-attendance-view')));
  });

  if (form) {
    window.EmsModal.bindForm(form, 'attendanceFormModal');
  }

  if (new URLSearchParams(window.location.search).get('modal') === 'create') {
    openCreate();
  }
})();
