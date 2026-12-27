(function () {
  function csrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    if (meta && meta.content) {
      return meta.content;
    }

    const field = document.querySelector('input[name="_csrf"]');
    return field ? field.value : '';
  }

  function modal(id) {
    const element = document.getElementById(id);
    if (!element || !window.bootstrap) {
      return null;
    }

    return {
      element,
      instance: window.bootstrap.Modal.getOrCreateInstance(element)
    };
  }

  function setLoading(id, loading) {
    const current = modal(id);
    if (!current) {
      return;
    }

    current.element.classList.toggle('is-loading', Boolean(loading));
    current.element.querySelectorAll('button[type="submit"], [data-modal-submit]').forEach((button) => {
      button.disabled = Boolean(loading);
    });
  }

  function open(id) {
    const current = modal(id);
    if (current) {
      current.instance.show();
    }
  }

  function close(id) {
    const current = modal(id);
    if (current) {
      current.instance.hide();
    }
  }

  function fillForm(form, values) {
    Object.entries(values || {}).forEach(([name, value]) => {
      const field = form.querySelector(`[name="${name}"]`);
      if (!field || field.type === 'file') {
        return;
      }

      if (field.tagName === 'SELECT' || field.tagName === 'TEXTAREA' || field.tagName === 'INPUT') {
        field.value = value == null ? '' : String(value);
      }
    });
  }

  function resetForm(form) {
    form.reset();
    if (window.EmsForm) {
      window.EmsForm.clearErrors(form);
    }
  }

  async function fetchJson(url) {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      credentials: 'same-origin'
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = new Error(payload.pageError || 'The record could not be loaded.');
      error.payload = payload;
      error.status = response.status;
      throw error;
    }

    return payload;
  }

  async function submitForm(form, modalId) {
    if (form.dataset.submitting === 'true') {
      return null;
    }

    if (window.EmsForm && !window.EmsForm.validate(form)) {
      return null;
    }

    form.dataset.submitting = 'true';
    setLoading(modalId, true);

    try {
      const formData = new FormData(form);
      if (!formData.get('_csrf')) {
        formData.set('_csrf', csrfToken());
      }
      formData.set('from_modal', '1');

      const hasFile = [...form.querySelectorAll('input[type="file"]')].some((input) => input.files && input.files.length);
      const headers = {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      };
      let body = formData;

      if (!hasFile) {
        const params = new URLSearchParams();
        formData.forEach((value, key) => {
          if (typeof value === 'string') {
            params.append(key, value);
          }
        });
        body = params;
      }

      const response = await fetch(form.action, {
        method: form.method || 'POST',
        body,
        credentials: 'same-origin',
        headers
      });

      const payload = await response.json().catch(() => null);

      if (!payload) {
        throw new Error(response.status === 403
          ? 'This form expired or was submitted from another page. Refresh and try again.'
          : 'The request could not be completed.');
      }

      if (!response.ok || payload.ok === false) {
        if (window.EmsForm) {
          window.EmsForm.showErrors(form, payload.errors || {}, payload.pageError || 'Please correct the highlighted fields.');
        }
        return payload;
      }

      close(modalId);
      window.location.reload();
      return payload;
    } catch (error) {
      if (window.EmsForm) {
        window.EmsForm.showErrors(form, {}, error.message);
      }
      return null;
    } finally {
      form.dataset.submitting = 'false';
      setLoading(modalId, false);
    }
  }

  function bindForm(form, modalId) {
    if (!form || form.dataset.modalBound === 'true') {
      return;
    }

    form.dataset.modalBound = 'true';
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submitForm(form, modalId);
    });
  }

  function dateValue(value) {
    return value ? String(value).slice(0, 10) : '';
  }

  function timeValue(value) {
    return value ? String(value).slice(0, 5) : '';
  }

  function text(value, fallback) {
    if (value === undefined || value === null || value === '') {
      return fallback || '—';
    }

    return String(value);
  }

  window.EmsModal = {
    csrfToken,
    open,
    close,
    setLoading,
    fillForm,
    resetForm,
    fetchJson,
    submitForm,
    bindForm,
    dateValue,
    timeValue,
    text
  };
})();
