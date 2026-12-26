import { api, setToken, getToken } from './api.js';
import { $, toast, esc } from './ui.js';
import * as pages from './pages.js';

const titles = {
  dashboard: 'Обзор',
  students: 'Студенты',
  rooms: 'Комнаты',
  rounds: 'Обходы',
  accommodations: 'Переселения',
  reprimands: 'Выговоры',
  notifications: 'Уведомления',
  rules: 'Правила отсутствия',
  sync: 'Синхронизация',
  audit: 'Журнал действий',
};

let current = 'dashboard';
let user = null;

function formatToday() {
  const text = new Date().toLocaleDateString('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function showApp() {
  $('#login-screen').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#user-name').textContent = user.fullName || user.login;
  $('#user-role').textContent = user.role === 'EMPLOYEE' ? 'сотрудник' : 'студент';
  document.querySelectorAll('.admin-only').forEach((item) => {
    item.classList.toggle('hidden', user.role !== 'EMPLOYEE');
  });
  $('#today').textContent = formatToday();
  navigate('dashboard');
}

function showLogin() {
  $('#app').classList.add('hidden');
  $('#login-screen').classList.remove('hidden');
}

async function navigate(name) {
  if ((name === 'sync' || name === 'audit') && user.role !== 'EMPLOYEE') return;
  current = name;
  document.querySelectorAll('.nav-link').forEach((link) => {
    link.classList.toggle('active', link.dataset.page === name);
  });
  $('#page-title').textContent = titles[name];
  $('#page-content').innerHTML = '<div class="loading">Секунду, загружаем данные…</div>';

  try {
    await pages[name]($('#page-content'));
  } catch (error) {
    $('#page-content').innerHTML = `
      <div class="panel">
        <div class="empty">
          <b>Не получилось загрузить раздел</b>
          <p>${esc(error.message)}</p>
          <button class="btn primary" id="retry-btn">Попробовать снова</button>
        </div>
      </div>`;
    $('#retry-btn').onclick = () => navigate(name);
  }
}

async function boot() {
  if (!getToken()) {
    showLogin();
    return;
  }
  try {
    user = await api('auth/me');
    showApp();
  } catch {
    setToken('');
    showLogin();
  }
}

$('#login-form').onsubmit = async (event) => {
  event.preventDefault();
  const button = event.submitter || event.target.querySelector('[type=submit]');
  if (button) button.disabled = true;
  $('#login-error').textContent = '';
  const form = Object.fromEntries(new FormData(event.target));
  try {
    const data = await api('auth/login', { method: 'POST', body: form, auth: false });
    setToken(data.accessToken);
    user = data.user;
    showApp();
  } catch (error) {
    $('#login-error').textContent = error.message;
  } finally {
    if (button) button.disabled = false;
  }
};

$('#navigation').onclick = (event) => {
  const button = event.target.closest('[data-page]');
  if (button) navigate(button.dataset.page);
};

$('#refresh-btn').onclick = () => navigate(current);

$('#logout-btn').onclick = async () => {
  try {
    await api('auth/logout', { method: 'POST', body: {} });
  } catch {
    /* выходим в любом случае */
  }
  setToken('');
  showLogin();
};

window.addEventListener('auth-expired', () => {
  showLogin();
  toast('Сессия закончилась. Войдите ещё раз.', true);
});

boot();
