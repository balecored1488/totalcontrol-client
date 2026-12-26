export const $ = (selector) => document.querySelector(selector);

export const esc = (value) =>
  String(value ?? '—').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));

export const initials = (name) =>
  (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

const timeFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export const date = (value) => (value ? timeFormat.format(new Date(value)) : '—');

export const shortDate = (value) =>
  value ? new Date(value).toLocaleDateString('ru-RU') : '—';

export function toast(message, error = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' error' : '');
  el.setAttribute('role', error ? 'alert' : 'status');
  el.textContent = message;
  $('#toast-root').append(el);
  setTimeout(() => el.remove(), 3600);
}

const STATUS = {
  ACTIVE: ['Активен', 'green'],
  INACTIVE: ['Неактивен', 'amber'],
  EXPELLED: ['Отчислен', 'red'],
  PRESENT: ['На месте', 'green'],
  ABSENT: ['Нет', 'red'],
  EXCUSED: ['По причине', 'amber'],
  CANCELLED: ['Отменён', 'red'],
  SENT: ['Доставлено', 'green'],
  FAILED: ['Ошибка', 'red'],
  PENDING: ['В очереди', 'amber'],
  SUCCESS: ['Успешно', 'green'],
  PARTIAL: ['Частично', 'amber'],
  RUNNING: ['Идёт', 'blue'],
  true: ['Завершён', 'green'],
  false: ['Идёт', 'amber'],
};

export function pill(value) {
  const key = String(value ?? '—');
  const [label] = STATUS[key] || [key];
  return `<span class="status-text">${esc(label)}</span>`;
}

export const statusLabel = (value) => (STATUS[String(value ?? '')] || [value ?? '—'])[0];

let activeKeyHandler = null;

export function closeModal() {
  $('#modal-root').innerHTML = '';
  document.body.style.overflow = '';
  if (activeKeyHandler) {
    document.removeEventListener('keydown', activeKeyHandler);
    activeKeyHandler = null;
  }
}

export function modal(title, subtitle, fields, onSave, options = {}) {
  const root = $('#modal-root');
  const { submitLabel = 'Сохранить', hideSubmit = false } = options;
  const cancelLabel = hideSubmit ? 'Закрыть' : 'Отмена';
  if (activeKeyHandler) document.removeEventListener('keydown', activeKeyHandler);
  document.body.style.overflow = 'hidden';

  root.innerHTML = `
    <div class="modal-backdrop">
      <form class="modal">
        <h2>${esc(title)}</h2>
        <p class="muted">${esc(subtitle || '')}</p>
        <div class="modal-grid">
          ${fields.map((field) => renderField(field)).join('')}
        </div>
        <div class="form-error"></div>
        <div class="modal-actions">
          <button type="button" class="btn secondary cancel">${cancelLabel}</button>
          ${hideSubmit ? '' : `<button class="btn primary" type="submit">${esc(submitLabel)}</button>`}
        </div>
      </form>
    </div>`;

  const close = () => {
    root.innerHTML = '';
    document.body.style.overflow = '';
    document.removeEventListener('keydown', onKey);
    if (activeKeyHandler === onKey) activeKeyHandler = null;
  };
  const onKey = (event) => {
    if (event.key === 'Escape') close();
  };
  activeKeyHandler = onKey;
  document.addEventListener('keydown', onKey);
  root.querySelector('.cancel').onclick = close;
  root.querySelector('.modal-backdrop').onclick = (event) => {
    if (event.target.classList.contains('modal-backdrop')) close();
  };
  root.querySelector('.modal input, .modal select, .modal textarea')?.focus({ preventScroll: true });
  root.querySelector('form').onsubmit = async (event) => {
    event.preventDefault();
    if (hideSubmit) { close(); return; }
    const button = event.submitter || event.target.querySelector('[type=submit]');
    if (button) button.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(event.target));
      await onSave(data);
      close();
    } catch (error) {
      root.querySelector('.form-error').textContent = error.message;
      if (button) button.disabled = false;
    }
  };
}

function renderField(field) {
  const { name, label, type = 'text', value, required, placeholder, min, max, options } = field;
  const attrs = [
    required ? 'required' : '',
    min !== undefined ? `min="${min}"` : '',
    max !== undefined ? `max="${max}"` : '',
    placeholder ? `placeholder="${esc(placeholder)}"` : '',
  ].filter(Boolean).join(' ');

  if (type === 'static') {
    return `
      <div class="detail-box">
        <small>${esc(label)}</small>
        <b>${esc(value ?? '—')}</b>
      </div>`;
  }

  if (type === 'select') {
    return `
      <label class="field">${esc(label)}
        <select name="${esc(name)}" ${required ? 'required' : ''}>
          ${(options || []).map((option) => `
            <option value="${esc(option.value)}" ${String(option.value) === String(value) ? 'selected' : ''}>
              ${esc(option.label)}
            </option>`).join('')}
        </select>
      </label>`;
  }

  if (type === 'textarea') {
    return `
      <label class="field" style="grid-column:1/-1">${esc(label)}
        <textarea name="${esc(name)}" ${attrs}>${esc(value ?? '')}</textarea>
      </label>`;
  }

  return `
    <label class="field">${esc(label)}
      <input name="${esc(name)}" type="${type}" value="${esc(value ?? '')}" ${attrs}>
    </label>`;
}

export function table(headers, rows, emptyText = 'Ничего не нашлось. Попробуйте изменить запрос.', footer = '') {
  return `
    <div class="table-wrap">
      ${
        rows
          ? `<table>
               <thead><tr>${headers.map((header) => `<th>${header}</th>`).join('')}</tr></thead>
               <tbody>${rows}</tbody>
             </table>`
          : `<div class="empty">${esc(emptyText)}</div>`
      }
      ${footer}
    </div>`;
}

export function toolbar({ search = true, placeholder = 'Поиск по списку', action = '' } = {}) {
  return `
    <div class="page-toolbar">
      <div class="toolbar-left">
        ${search ? `<input id="search-input" class="search" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}">` : ''}
      </div>
      <div class="toolbar-right">${action}</div>
    </div>`;
}

export function person(name, sub = '') {
  return `
    <div class="person">
      <div class="mini-avatar">${esc(initials(name))}</div>
      <div>
        <b>${esc(name)}</b>
        ${sub ? `<small>${esc(sub)}</small>` : ''}
      </div>
    </div>`;
}
