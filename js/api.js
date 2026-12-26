// OpenAPI servers.url is /api/tc; api() appends /api/v1/...
const DEFAULT_API = 'https://wh-perm.ru/api/tc';

let token = localStorage.getItem('otk_token') || '';

export const setToken = (value) => {
  token = value;
  if (value) localStorage.setItem('otk_token', value);
  else localStorage.removeItem('otk_token');
};

export const getToken = () => token;

export const apiBase = () => localStorage.getItem('otk_api') || DEFAULT_API;

export async function api(path, { method = 'GET', body, query, auth = true } = {}) {
  const url = new URL(apiBase().replace(/\/$/, '') + '/api/v1/' + path.replace(/^\//, ''));

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, value);
      }
    });
  }

  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && token) headers.Authorization = 'Bearer ' + token;

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Сервер не отвечает. Проверьте, что он запущен, и попробуйте ещё раз.');
  }

  if (response.status === 401) {
    setToken('');
    window.dispatchEvent(new Event('auth-expired'));
  }

  if (response.status === 204) return null;

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401) throw new Error('Сессия закончилась — войдите заново.');
    if (response.status === 403) throw new Error('Недостаточно прав для этого действия.');
    if (response.status === 404) throw new Error(data?.message || 'Запись не найдена — возможно, её уже удалили.');
    if (response.status === 409) throw new Error(data?.message || 'Операция невозможна: запись связана с другими данными.');
    if (response.status >= 500) throw new Error('Сервер не смог обработать запрос. Попробуйте позже.');
    throw new Error(data?.message || data?.title || 'Не получилось выполнить запрос. Попробуйте ещё раз.');
  }

  return data;
}

export const page = (path, query = {}) =>
  api(path, { query: { page: 1, pageSize: 50, ...query } });
