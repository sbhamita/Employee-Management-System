(function () {
  const form = document.querySelector('#employeeModalForm');
  const title = document.querySelector('#employeeFormTitle');
  const submit = form ? form.querySelector('[data-modal-submit]') : null;
  const codeField = document.querySelector('#emp_employee_code');
  const preview = document.querySelector('#emp_image_preview');
  const designation = document.querySelector('#emp_designation_id');
  const nextCode = codeField ? codeField.value : '';

  function detailItem(label, value) {
    return `<div><dt>${label}</dt><dd>${window.EmsModal.text(value)}</dd></div>`;
  }

  function openCreate() {
    if (!form) {
      return;
    }

    window.EmsModal.resetForm(form);
    form.action = '/admin/employees';
    title.textContent = 'Add employee';
    submit.textContent = 'Save employee';
    if (codeField) {
      codeField.value = nextCode;
    }
    if (preview) {
      preview.src = '/images/default-avatar.svg';
    }
    if (designation) {
      designation.dataset.selected = '';
    }
    form.querySelector('#emp_employment_status').value = 'Active';
    window.EmsModal.open('employeeFormModal');
  }

  async function openEdit(id) {
    window.EmsModal.setLoading('employeeFormModal', true);
    window.EmsModal.open('employeeFormModal');

    try {
      const payload = await window.EmsModal.fetchJson(`/admin/employees/${id}/edit`);
      const employee = payload.record;
      window.EmsModal.resetForm(form);
      form.action = `/admin/employees/${employee.id}/update`;
      title.textContent = 'Edit employee';
      submit.textContent = 'Save changes';
      window.EmsModal.fillForm(form, {
        first_name: employee.first_name,
        last_name: employee.last_name,
        gender: employee.gender,
        date_of_birth: window.EmsModal.dateValue(employee.date_of_birth),
        email: employee.email,
        phone: employee.phone,
        address: employee.address,
        joining_date: window.EmsModal.dateValue(employee.joining_date),
        department_id: employee.department_id,
        designation_id: employee.designation_id,
        employment_status: employee.employment_status,
        salary: employee.salary
      });
      if (codeField) {
        codeField.value = employee.employee_code || '';
      }
      if (designation) {
        designation.dataset.selected = String(employee.designation_id || '');
        designation.dispatchEvent(new Event('reload-designations'));
      }
      if (preview) {
        preview.src = employee.profile_image ? `/${employee.profile_image}` : '/images/default-avatar.svg';
      }
    } catch (error) {
      if (window.EmsForm) {
        window.EmsForm.showErrors(form, {}, error.message);
      }
    } finally {
      window.EmsModal.setLoading('employeeFormModal', false);
    }
  }

  async function openView(id) {
    window.EmsModal.setLoading('employeeViewModal', true);
    window.EmsModal.open('employeeViewModal');

    try {
      const payload = await window.EmsModal.fetchJson(`/admin/employees/${id}`);
      const employee = payload.record;
      document.querySelector('#employeeViewName').textContent = `${employee.first_name} ${employee.last_name}`;
      document.querySelector('#employeeViewRole').textContent = `${employee.designation_name || ''} · ${employee.department_name || ''}`;
      document.querySelector('#employeeViewImage').src = employee.profile_image ? `/${employee.profile_image}` : '/images/default-avatar.svg';
      document.querySelector('#employeeViewImage').alt = `${employee.first_name} ${employee.last_name}`;
      document.querySelector('#employeeViewDetails').innerHTML = [
        detailItem('Employee ID', employee.employee_code),
        detailItem('Gender', employee.gender),
        detailItem('Date of birth', window.EmsModal.dateValue(employee.date_of_birth)),
        detailItem('Email', employee.email),
        detailItem('Phone', employee.phone),
        detailItem('Address', employee.address),
        detailItem('Department', employee.department_name),
        detailItem('Designation', employee.designation_name),
        detailItem('Joining date', window.EmsModal.dateValue(employee.joining_date)),
        detailItem('Employment status', employee.employment_status),
        detailItem('Salary', employee.salary == null ? '' : Number(employee.salary).toFixed(2))
      ].join('');
    } catch (error) {
      document.querySelector('#employeeViewDetails').innerHTML = `<div class="form-span"><dd>${error.message}</dd></div>`;
    } finally {
      window.EmsModal.setLoading('employeeViewModal', false);
    }
  }

  document.querySelectorAll('[data-employee-create]').forEach((button) => {
    button.addEventListener('click', openCreate);
  });

  document.querySelectorAll('[data-employee-edit]').forEach((button) => {
    button.addEventListener('click', () => openEdit(button.getAttribute('data-employee-edit')));
  });

  document.querySelectorAll('[data-employee-view]').forEach((button) => {
    button.addEventListener('click', () => openView(button.getAttribute('data-employee-view')));
  });

  if (form) {
    window.EmsModal.bindForm(form, 'employeeFormModal');
  }

  const params = new URLSearchParams(window.location.search);
  if (params.get('modal') === 'create') {
    openCreate();
  }
})();
