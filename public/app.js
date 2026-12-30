const loginView = document.getElementById('login-view');
const dashboardView = document.getElementById('dashboard-view');
const loginForm = document.getElementById('login-form');
const errorEl = document.getElementById('error');

function showLogin() {
  loginView.hidden = false;
  dashboardView.hidden = true;
}

function showDashboard(user) {
  loginView.hidden = true;
  dashboardView.hidden = false;
  document.getElementById('user-name').textContent = user.name || user.email;
  document.getElementById('user-email').textContent = user.email;
  document.getElementById('user-role').textContent = user.role;
  document.getElementById('node-version').textContent = navigator.userAgent ? '' : '';
}

async function checkSession() {
  try {
    const res = await fetch('/api/me');
    if (res.ok) {
      const data = await res.json();
      showDashboard(data.user);
      return;
    }
  } catch (_) {}
  showLogin();
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorEl.hidden = true;
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      errorEl.textContent = data.error || 'Login failed';
      errorEl.hidden = false;
      return;
    }
    showDashboard(data.user);
  } catch (err) {
    errorEl.textContent = 'Network error';
    errorEl.hidden = false;
  }
});

document.getElementById('logout').addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  showLogin();
});

checkSession();
