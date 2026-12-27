const toggle = document.querySelector('#sidebar-toggle');
const sidebar = document.querySelector('#adminSidebar');
const confirmModalElement = document.querySelector('#confirmModal');
const confirmMessage = document.querySelector('#confirmModalMessage');
const confirmAccept = document.querySelector('#confirmModalAccept');
let pendingConfirmForm = null;

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    window.location.reload();
  }
});

if (window.matchMedia('(min-width: 992px)').matches && localStorage.getItem('ems-sidebar') === 'collapsed') {
  document.body.classList.add('sidebar-collapsed');
}

function askConfirm(message, confirmLabel, title) {
  if (!confirmModalElement || !window.bootstrap) {
    return Promise.resolve(false);
  }

  const titleNode = document.querySelector('#confirmModalTitle');
  if (titleNode) {
    titleNode.textContent = title || 'Please confirm';
  }
  confirmMessage.textContent = message;
  confirmAccept.textContent = confirmLabel || 'Confirm';
  confirmAccept.classList.toggle('btn-danger', (confirmLabel || 'Confirm') === 'Confirm Delete');
  confirmAccept.classList.toggle('btn-primary', (confirmLabel || 'Confirm') !== 'Confirm Delete');
  const modal = window.bootstrap.Modal.getOrCreateInstance(confirmModalElement);
  modal.show();

  return new Promise((resolve) => {
    const finish = (accepted) => {
      confirmAccept.removeEventListener('click', onAccept);
      confirmModalElement.removeEventListener('hidden.bs.modal', onHidden);
      resolve(accepted);
    };

    const onAccept = () => {
      finish(true);
      modal.hide();
    };

    const onHidden = () => finish(false);

    confirmAccept.addEventListener('click', onAccept);
    confirmModalElement.addEventListener('hidden.bs.modal', onHidden);
  });
}

document.querySelectorAll('form[data-confirm]').forEach((form) => {
  form.addEventListener('submit', (event) => {
    if (form.dataset.confirmed === 'true') {
      form.dataset.confirmed = 'false';
      return;
    }

    event.preventDefault();
    const isDelete = /\/delete(?:\?|$)/.test(form.getAttribute('action') || '');
    askConfirm(
      form.getAttribute('data-confirm'),
      isDelete ? 'Confirm Delete' : 'Confirm',
      isDelete ? 'Delete record' : 'Please confirm'
    ).then((accepted) => {
      if (!accepted) {
        return;
      }

      form.dataset.confirmed = 'true';
      if (typeof form.requestSubmit === 'function') {
        form.requestSubmit();
      } else {
        form.submit();
      }
    });
  });
});

document.querySelectorAll('form.filter-panel, form[data-loading]').forEach((form) => {
  form.addEventListener('submit', (event) => {
    if (event.defaultPrevented) {
      return;
    }

    const button = form.querySelector('[data-loading-label]');

    if (!button) {
      return;
    }

    button.disabled = true;
    button.textContent = button.getAttribute('data-loading-label');
  });
});

if (toggle && sidebar) {
  toggle.addEventListener('click', () => {
    if (window.matchMedia('(max-width: 991.98px)').matches) {
      window.bootstrap.Offcanvas.getOrCreateInstance(sidebar).toggle();
      return;
    }

    document.body.classList.toggle('sidebar-collapsed');
    localStorage.setItem('ems-sidebar', document.body.classList.contains('sidebar-collapsed') ? 'collapsed' : 'open');
  });
}
