(function () {
  function fieldControl(form, name) {
    return form.querySelector(`[name="${name}"]`);
  }

  function clearErrors(form) {
    form.querySelectorAll('.is-invalid').forEach((field) => field.classList.remove('is-invalid'));
    form.querySelectorAll('[data-error-for]').forEach((node) => {
      node.textContent = '';
      node.hidden = true;
    });

    const alert = form.querySelector('[data-form-alert]');
    if (alert) {
      alert.hidden = true;
      alert.textContent = '';
    }
  }

  function showFieldError(form, name, message) {
    const field = fieldControl(form, name);
    if (field) {
      field.classList.add('is-invalid');
    }

    const feedback = form.querySelector(`[data-error-for="${name}"]`);
    if (feedback) {
      feedback.textContent = message;
      feedback.hidden = false;
    }
  }

  function showErrors(form, errors, pageError) {
    clearErrors(form);

    Object.entries(errors || {}).forEach(([name, message]) => {
      showFieldError(form, name, message);
    });

    const alert = form.querySelector('[data-form-alert]');
    if (alert && pageError) {
      alert.hidden = false;
      alert.textContent = pageError;
    }
  }

  function validate(form) {
    clearErrors(form);
    let valid = true;

    form.querySelectorAll('input, select, textarea').forEach((field) => {
      if (field.disabled || field.type === 'hidden' || field.type === 'file') {
        return;
      }

      if (!field.checkValidity()) {
        valid = false;
        showFieldError(form, field.name, field.validationMessage || 'This field is required.');
      }
    });

    return valid;
  }

  window.EmsForm = {
    clearErrors,
    showErrors,
    validate
  };
})();
