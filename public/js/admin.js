const toggle = document.querySelector('#sidebar-toggle');
const sidebar = document.querySelector('#adminSidebar');

if (window.matchMedia('(min-width: 992px)').matches && localStorage.getItem('ems-sidebar') === 'collapsed') {
  document.body.classList.add('sidebar-collapsed');
}

document.querySelectorAll('form[data-confirm]').forEach((form) => {
  form.addEventListener('submit', (event) => {
    if (!window.confirm(form.getAttribute('data-confirm'))) {
      event.preventDefault();
    }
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
