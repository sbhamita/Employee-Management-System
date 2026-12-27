function bindEmployeeForm(root) {
  const department = root.querySelector('[name="department_id"]');
  const designation = root.querySelector('[name="designation_id"]');
  const fileInput = root.querySelector('[name="profile_image"]');
  const preview = root.querySelector('#image-preview, #emp_image_preview');

  async function loadDesignations() {
    if (!department || !designation) {
      return;
    }

    const selected = designation.dataset.selected || '';
    const departmentId = department.value;
    designation.innerHTML = '';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = departmentId ? 'Select a designation' : 'Select a department first';
    designation.appendChild(placeholder);

    if (!departmentId) {
      return;
    }

    const response = await fetch(`/api/designations?department_id=${encodeURIComponent(departmentId)}`, {
      headers: { Accept: 'application/json' },
      credentials: 'same-origin'
    });
    const payload = await response.json();

    (payload.data || []).forEach((row) => {
      const option = document.createElement('option');
      option.value = String(row.id);
      option.textContent = row.designation_name;
      if (String(row.id) === String(selected)) {
        option.selected = true;
      }
      designation.appendChild(option);
    });
  }

  if (department) {
    department.addEventListener('change', () => {
      if (designation) {
        designation.dataset.selected = '';
      }
      loadDesignations();
    });
    if (designation) {
      designation.addEventListener('reload-designations', loadDesignations);
    }
    loadDesignations();
  }

  if (fileInput && preview) {
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        return;
      }
      preview.src = URL.createObjectURL(file);
    });
  }
}

document.querySelectorAll('.employee-form').forEach((form) => {
  bindEmployeeForm(form);
});
