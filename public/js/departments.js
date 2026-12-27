(function () {
  const form = document.querySelector('#departmentModalForm');
  const title = document.querySelector('#departmentFormTitle');
  const submit = form ? form.querySelector('[data-modal-submit]') : null;

  function detailItem(label, value) {
    return `<div><dt>${label}</dt><dd>${window.EmsModal.text(value)}</dd></div>`;
  }

  function openCreate() {
    window.EmsModal.resetForm(form);
    form.action = '/admin/departments';
    title.textContent = 'Add department';
    submit.textContent = 'Save department';
    form.querySelector('#dept_status').value = 'Active';
    window.EmsModal.open('departmentFormModal');
  }

  async function openEdit(id) {
    window.EmsModal.setLoading('departmentFormModal', true);
    window.EmsModal.open('departmentFormModal');

    try {
      const payload = await window.EmsModal.fetchJson(`/admin/departments/${id}/edit`);
      const department = payload.record;
      window.EmsModal.resetForm(form);
      form.action = `/admin/departments/${department.id}/update`;
      title.textContent = 'Edit department';
      submit.textContent = 'Save changes';
      window.EmsModal.fillForm(form, {
        department_name: department.department_name,
        status: department.status,
        description: department.description || ''
      });
    } catch (error) {
      window.EmsForm.showErrors(form, {}, error.message);
    } finally {
      window.EmsModal.setLoading('departmentFormModal', false);
    }
  }

  async function openView(id) {
    window.EmsModal.setLoading('departmentViewModal', true);
    window.EmsModal.open('departmentViewModal');

    try {
      const payload = await window.EmsModal.fetchJson(`/admin/departments/${id}`);
      const department = payload.record;
      document.querySelector('#departmentViewTitle').textContent = department.department_name;
      document.querySelector('#departmentViewDetails').innerHTML = [
        detailItem('Department name', department.department_name),
        detailItem('Department ID', department.id),
        detailItem('Description', department.description),
        detailItem('Department status', department.status),
        detailItem('Employee count', department.employee_count),
        detailItem('Designation count', department.designation_count),
        detailItem('Created date', department.created_at ? String(department.created_at).slice(0, 10) : '')
      ].join('');
    } catch (error) {
      document.querySelector('#departmentViewDetails').innerHTML = `<div class="form-span"><dd>${error.message}</dd></div>`;
    } finally {
      window.EmsModal.setLoading('departmentViewModal', false);
    }
  }

  document.querySelectorAll('[data-department-create]').forEach((button) => {
    button.addEventListener('click', openCreate);
  });
  document.querySelectorAll('[data-department-edit]').forEach((button) => {
    button.addEventListener('click', () => openEdit(button.getAttribute('data-department-edit')));
  });
  document.querySelectorAll('[data-department-view]').forEach((button) => {
    button.addEventListener('click', () => openView(button.getAttribute('data-department-view')));
  });

  if (form) {
    window.EmsModal.bindForm(form, 'departmentFormModal');
  }

  if (new URLSearchParams(window.location.search).get('modal') === 'create') {
    openCreate();
  }
})();
