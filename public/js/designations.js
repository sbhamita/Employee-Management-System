(function () {
  const form = document.querySelector('#designationModalForm');
  const title = document.querySelector('#designationFormTitle');
  const submit = form ? form.querySelector('[data-modal-submit]') : null;
  const departmentSelect = document.querySelector('#desig_department_id');
  const lockedField = document.querySelector('#desig_department_locked');
  const help = document.querySelector('#desig_department_help');

  function detailItem(label, value) {
    return `<div><dt>${label}</dt><dd>${window.EmsModal.text(value)}</dd></div>`;
  }

  function setDepartmentLock(locked, departmentId) {
    if (!departmentSelect || !lockedField) {
      return;
    }

    departmentSelect.disabled = Boolean(locked);
    lockedField.disabled = !locked;
    lockedField.value = locked ? String(departmentId || '') : '';
    if (help) {
      help.textContent = locked
        ? 'This designation stays in its current department while employees are assigned to it.'
        : 'The same designation name can exist in another department.';
    }
  }

  function openCreate() {
    window.EmsModal.resetForm(form);
    form.action = '/admin/designations';
    title.textContent = 'Add designation';
    submit.textContent = 'Save designation';
    setDepartmentLock(false);
    const requested = new URLSearchParams(window.location.search).get('department_id');
    if (requested && departmentSelect) {
      departmentSelect.value = requested;
    }
    window.EmsModal.open('designationFormModal');
  }

  async function openEdit(id) {
    window.EmsModal.setLoading('designationFormModal', true);
    window.EmsModal.open('designationFormModal');

    try {
      const payload = await window.EmsModal.fetchJson(`/admin/designations/${id}/edit`);
      const designation = payload.record;
      window.EmsModal.resetForm(form);
      form.action = `/admin/designations/${designation.id}/update`;
      title.textContent = 'Edit designation';
      submit.textContent = 'Save changes';
      window.EmsModal.fillForm(form, {
        designation_name: designation.designation_name,
        department_id: designation.department_id,
        description: designation.description || ''
      });
      setDepartmentLock(Number(designation.employee_count) > 0, designation.department_id);
    } catch (error) {
      window.EmsForm.showErrors(form, {}, error.message);
    } finally {
      window.EmsModal.setLoading('designationFormModal', false);
    }
  }

  async function openView(id) {
    window.EmsModal.setLoading('designationViewModal', true);
    window.EmsModal.open('designationViewModal');

    try {
      const payload = await window.EmsModal.fetchJson(`/admin/designations/${id}`);
      const designation = payload.record;
      document.querySelector('#designationViewTitle').textContent = designation.designation_name;
      document.querySelector('#designationViewDetails').innerHTML = [
        detailItem('Designation name', designation.designation_name),
        detailItem('Department', designation.department_name),
        detailItem('Description', designation.description),
        detailItem('Employee count', designation.employee_count)
      ].join('');
    } catch (error) {
      document.querySelector('#designationViewDetails').innerHTML = `<div class="form-span"><dd>${error.message}</dd></div>`;
    } finally {
      window.EmsModal.setLoading('designationViewModal', false);
    }
  }

  document.querySelectorAll('[data-designation-create]').forEach((button) => {
    button.addEventListener('click', openCreate);
  });
  document.querySelectorAll('[data-designation-edit]').forEach((button) => {
    button.addEventListener('click', () => openEdit(button.getAttribute('data-designation-edit')));
  });
  document.querySelectorAll('[data-designation-view]').forEach((button) => {
    button.addEventListener('click', () => openView(button.getAttribute('data-designation-view')));
  });

  if (form) {
    window.EmsModal.bindForm(form, 'designationFormModal');
  }

  if (new URLSearchParams(window.location.search).get('modal') === 'create') {
    openCreate();
  }
})();
