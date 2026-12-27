window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    window.location.reload();
  }
});

const password = document.querySelector('#password');
const toggle = document.querySelector('#toggle-password');
const form = document.querySelector('#login-form');
const button = document.querySelector('#login-button');

if (toggle && password) {
  toggle.addEventListener('click', () => {
    const visible = password.type === 'text';
    password.type = visible ? 'password' : 'text';
    toggle.textContent = visible ? 'Show' : 'Hide';
  });
}

if (form && button) {
  form.addEventListener('submit', () => {
    button.disabled = true;
    button.textContent = 'Signing in...';
  });
}
