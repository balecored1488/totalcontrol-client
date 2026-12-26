import { api, page } from './api.js';
import { $, esc, date, shortDate, pill, statusLabel, modal, closeModal, table, toolbar, person, toast } from './ui.js';

const action = (label, fn, cls = '') =>
  `<button class="btn ${cls}" data-action="${fn}">${label}</button>`;

const rowAction = (label, act, id) =>
  `<button class="text-btn" data-act="${act}" data-id="${id}">${label}</button>`;

const count = (data) => data.totalCount ?? data.items?.length ?? 0;

const roomPill = (freePlaces) =>
  freePlaces > 0
    ? `<span class="status-text">Есть места</span>`
    : `<span class="status-text">Мест нет</span>`;

function bindRows(root, handler) {
  root.querySelectorAll('[data-act]').forEach((button) => {
    button.onclick = async () => {
      try {
        await handler(button.dataset.act, button.dataset.id);
      } catch (error) {
        toast(error.message || 'Не удалось выполнить действие.', true);
      }
    };
  });
}

const elModal = () => $('#modal-root .modal');

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Доброе утро';
  if (hour < 18) return 'Добрый день';
  return 'Добрый вечер';
}

/* ------------------------------------------------------------------ */

export async function dashboard(el) {
  const [students, rooms, rounds, reprimands] = await Promise.all([
    page('students'),
    page('rooms'),
    page('rounds'),
    page('reprimands', { status: 'ACTIVE' }),
  ]);

  const allRooms = rooms.items || [];
  const roomList = allRooms.slice(0, 8);
  const freePlaces = allRooms.reduce((sum, room) => sum + (room.freePlaces || 0), 0);
  const allRounds = rounds.items || [];
  const roundList = allRounds.slice(0, 5);

  const roundTime = (round) => new Date(round.completedAt || round.lastRecordedAt || 0).getTime();
  const byRecent = (a, b) => roundTime(b) - roundTime(a) || b.id - a.id;
  const latestRound = allRounds
    .filter((round) => round.completedAt || round.lastRecordedAt)
    .sort(byRecent)[0];

  const present = latestRound
    ? await page(`rounds/${latestRound.id}/records`, { status: 'PRESENT' })
    : { totalCount: 0 };

  const cards = [
    ['Всего студентов', count(students), 'из студенческой системы', 'i-users'],
    ['Проживают', count(present), 'по последнему обходу', 'i-home'],
    ['Комнаты', count(rooms), `${freePlaces} свободных мест`, 'i-grid'],
    ['Активные выговоры', count(reprimands), 'действуют сейчас', 'i-flag'],
  ];

  el.innerHTML = `
    <div class="intro">
      <h2>${greeting()}. Вот что сейчас с общежитием.</h2>
      <p>Короткая сводка по заселению и последним обходам. Подробности — в разделах меню.</p>
    </div>

    <div class="stats-grid">
      ${cards.map(([label, value, note, icon]) => `
        <div class="stat-card">
          <div class="stat-top">
            <span>${label}</span>
            <span class="stat-icon"><svg class="icon"><use href="#${icon}"/></svg></span>
          </div>
          <div class="stat-value">${value}</div>
          <div class="stat-foot">${note}</div>
        </div>`).join('')}
    </div>

    <div class="dashboard-grid">
      <section class="panel">
        <div class="panel-head">
          <div>
            <h3>Заполняемость комнат</h3>
            <span>Сколько мест занято прямо сейчас</span>
          </div>
        </div>
        ${
          roomList.length
            ? roomList.map((room) => {
                const ratio = room.capacity ? room.occupied / room.capacity : 0;
                return `
                  <div class="bar-row">
                    <b>№ ${room.roomNumberId}</b>
                    <div class="bar">
                      <i class="${ratio >= 1 ? 'full' : ''}" style="width:${Math.min(100, ratio * 100)}%"></i>
                    </div>
                    <span class="num">${room.occupied} из ${room.capacity}</span>
                  </div>`;
              }).join('')
            : '<div class="empty">Комнат пока нет. Их можно добавить в разделе «Комнаты».</div>'
        }
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h3>Последние обходы</h3>
            <span>Кто проверял общежитие</span>
          </div>
        </div>
        ${
          roundList.length
            ? roundList.map((round) => `
                <div class="activity-item">
                  <span class="activity-dot"></span>
                  <div>
                    <b>Обход №${round.id} ${pill(round.isCompleted)}</b>
                    <small>${esc(round.conductedByName || 'Сотрудник не указан')} · ${
                      round.completedAt
                        ? 'завершён ' + date(round.completedAt)
                        : round.lastRecordedAt
                          ? 'последняя отметка ' + date(round.lastRecordedAt)
                          : 'отметок пока нет'
                    }</small>
                  </div>
                </div>`).join('')
            : '<div class="empty">Обходов пока не было.</div>'
        }
      </section>
    </div>`;
}

/* ------------------------------------------------------------------ */

export async function students(el) {
  let query = '';
  let data;

  const load = async () => {
    data = await page('students', { search: query });
    renderRows();
  };

  const renderRows = () => {
    const rows = (data.items || []).map((student) => `
      <tr>
        <td>${person(student.fullName, student.email || '')}</td>
        <td>${esc(student.groupName)}</td>
        <td>${student.currentRoomNumberId ? `№ ${student.currentRoomNumberId}` : 'не заселён'}</td>
        <td>${pill(student.status)}</td>
        <td>${shortDate(student.syncedAt)}</td>
        <td>${rowAction('Карточка', 'detail', student.id)}</td>
      </tr>`).join('');

    el.querySelector('#students-table').innerHTML = table(
      ['Студент', 'Группа', 'Комната', 'Статус', 'Обновлено', ''],
      rows,
        'Студентов не нашли. Проверьте запрос или запустите синхронизацию.',
        data.items?.length
          ? `<div class="pagination">
               <span>Всего: ${data.totalCount ?? data.items.length}</span>
               <span>Страница ${data.page ?? 1} из ${data.totalPages ?? 1}</span>
             </div>`
          : '',
    );

    bindRows(el, async (act, id) => {
      if (act !== 'detail') return;
      const student = await api(`students/${id}`);
      const room = student.currentRoomNumberId
        ? `№ ${student.currentRoomNumberId} (${student.currentRoomOccupied ?? '?'} из ${student.currentRoomCapacity ?? '?'})`
        : 'не заселён';

      modal(student.fullName, 'Карточка из студенческой системы', [
        { type: 'static', label: 'Группа', value: student.groupName || '—' },
        { type: 'static', label: 'Почта', value: student.email || '—' },
        { type: 'static', label: 'Комната', value: room },
        { type: 'static', label: 'Статус', value: statusLabel(student.status) },
        { type: 'static', label: 'Активные выговоры', value: student.activeReprimandsCount ?? 0 },
        { type: 'static', label: 'Отсутствия', value: student.absencesCount ?? 0 },
      ], async () => {}, { hideSubmit: true });
    });
  };

  el.innerHTML = `
    ${toolbar({ placeholder: 'Имя, группа или почта' })}
    <div id="students-table"></div>`;

  const input = el.querySelector('#search-input');
  input.oninput = (event) => {
    query = event.target.value;
    clearTimeout(window._studentsSearch);
    window._studentsSearch = setTimeout(load, 300);
  };

  await load();
}

/* ------------------------------------------------------------------ */

export async function rooms(el) {
  let data = await page('rooms');

  const render = () => {
    const rooms = data.items || [];

    el.innerHTML = `
      ${toolbar({ search: false, action: action('Добавить комнату', 'create', 'primary') })}
      ${
        rooms.length
          ? `<div class="room-grid">
               ${rooms.map((room) => {
                 const ratio = room.capacity ? room.occupied / room.capacity : 0;
                 return `
                   <div class="room-card">
                     <div class="room-top">
                       <div>
                         <div class="room-number">№ ${room.roomNumberId}</div>
                         <div class="room-sub">Жилая комната</div>
                       </div>
                       ${roomPill(room.freePlaces)}
                     </div>
                     <div class="room-progress">
                       <i class="${ratio >= 1 ? 'full' : ''}" style="width:${Math.min(100, ratio * 100)}%"></i>
                     </div>
                     <div class="room-foot">
                       <span>${room.occupied} из ${room.capacity} мест</span>
                       <b>${room.freePlaces > 0 ? `свободно ${room.freePlaces}` : 'мест нет'}</b>
                     </div>
                     <div class="row-actions">
                       ${rowAction('Жильцы', 'view', room.roomNumberId)}
                       ${rowAction('Вместимость', 'edit', room.roomNumberId)}
                       ${rowAction('Удалить', 'delete', room.roomNumberId)}
                     </div>
                   </div>`;
               }).join('')}
             </div>`
          : '<div class="empty"><b>Комнат пока нет</b><p>Добавьте первую комнату, чтобы заселять студентов.</p></div>'
      }`;

    el.querySelector('[data-action=create]').onclick = () => {
      modal('Новая комната', 'Укажите номер и сколько человек в ней может жить.', [
        { name: 'roomNumberId', label: 'Номер комнаты', type: 'number', required: true, min: 1, placeholder: 'Например, 204' },
        { name: 'capacity', label: 'Мест', type: 'number', required: true, min: 1, max: 100 },
      ], async (form) => {
        await api('rooms', { method: 'POST', body: { roomNumberId: +form.roomNumberId, capacity: +form.capacity } });
        toast('Комната добавлена');
        data = await page('rooms');
        render();
      });
    };

    bindRows(el, async (act, id) => {
      if (act === 'view') {
        const room = await api(`rooms/${id}`);
        modal(`Комната №${id}`, 'Кто здесь живёт', [], async () => {}, { hideSubmit: true });
        elModal().querySelector('.modal-grid').innerHTML = `
          <div class="detail-list" style="grid-column:1/-1">
            ${
              (room.students || []).length
                ? room.students.map((student) => `
                    <div class="detail-box">
                      <small>${esc(student.groupName || 'Группа не указана')}</small>
                      <b>${esc(student.fullName)}</b>
                    </div>`).join('')
                : '<div class="detail-box" style="grid-column:1/-1"><small>Пока пусто</small><b>В комнате никто не живёт.</b></div>'
            }
          </div>`;
      }

      if (act === 'edit') {
        modal(`Комната №${id}`, 'Сколько человек может здесь жить?', [
          { name: 'capacity', label: 'Мест', type: 'number', required: true, min: 1, max: 100 },
        ], async (form) => {
          await api(`rooms/${id}`, { method: 'PUT', body: { capacity: +form.capacity } });
          toast('Вместимость обновлена');
          data = await page('rooms');
          render();
        });
      }

      if (act === 'delete' && confirm(`Удалить комнату №${id}? Это действие нельзя отменить.`)) {
        await api(`rooms/${id}`, { method: 'DELETE' });
        toast('Комната удалена');
        data = await page('rooms');
        render();
      }
    });
  };

  render();
}

/* ------------------------------------------------------------------ */

export async function rounds(el) {
  let data = await page('rounds');

  const refresh = async () => {
    data = await page('rounds');
    render();
  };

  const render = () => {
    const rows = (data.items || []).map((round) => `
      <tr>
        <td><b>Обход №${round.id}</b></td>
        <td>${esc(round.conductedByName || 'Сотрудник не указан')}</td>
        <td>${round.recordsCount ?? 0}</td>
        <td>${pill(round.isCompleted)}</td>
        <td>${date(round.completedAt)}</td>
        <td>${rowAction('Открыть', 'open', round.id)}</td>
      </tr>`).join('');

    el.innerHTML = `
      ${toolbar({ search: false, action: action('Начать обход', 'create', 'primary') })}
      ${table(['Обход', 'Кто проводит', 'Отметок', 'Статус', 'Завершён', ''], rows,
        'Обходов ещё не было. Начните первый — система подставит всех, кто живёт в общежитии.')}`;

    el.querySelector('[data-action=create]').onclick = async () => {
      const round = await api('rounds', { method: 'POST', body: {} });
      toast('Обход начат');
      openRound(round.id);
    };

    bindRows(el, (act, id) => {
      if (act === 'open') openRound(id);
    });
  };

  async function openRound(id) {
    let [round, students] = await Promise.all([
      api(`rounds/${id}`),
      page('students', { isAccommodated: true }),
    ]);

    const draw = async () => {
      const records = await page(`rounds/${id}/records`);
      const items = records.items || [];

      modal(`Обход №${id}`,
        round.isCompleted
          ? 'Обход завершён. Отметки больше нельзя изменить.'
          : 'Отметьте, кто сейчас в комнатах. Изменения сохраняются сразу.',
        [], async () => {}, { hideSubmit: true });

      const modalEl = elModal();
      const form = modalEl.tagName === 'FORM' ? modalEl : modalEl.querySelector('form');
      form.onsubmit = (event) => event.preventDefault();

      const summary = modalEl.querySelector('.modal-grid');
      summary.innerHTML = `
        <div style="grid-column:1/-1">
          <div class="attendance-summary" id="round-summary"></div>
          ${items.map((record) => `
            <div class="attendance-row">
              <div>
                <b>${esc(record.studentFullName)}</b>
                <small>${record.roomNumberId ? `комната №${record.roomNumberId}` : 'без комнаты'}</small>
              </div>
              <select data-record="${record.id}" ${round.isCompleted ? 'disabled' : ''}>
                <option value="PRESENT" ${record.status === 'PRESENT' ? 'selected' : ''}>На месте</option>
                <option value="ABSENT" ${record.status === 'ABSENT' ? 'selected' : ''}>Нет</option>
                <option value="EXCUSED" ${record.status === 'EXCUSED' ? 'selected' : ''}>По причине</option>
              </select>
            </div>`).join('')}
          ${
            round.isCompleted
              ? ''
              : `<label class="field" style="grid-column:1/-1">Добавить студента
                   <select id="add-student">
                     <option value="">Выберите студента</option>
                     ${(students.items || [])
                       .filter((student) => !items.some((record) => record.studentId === student.id))
                       .map((student) => `<option value="${student.id}">${esc(student.fullName)}</option>`)
                       .join('')}
                   </select>
                 </label>`
          }
        </div>`;

      modalEl.querySelector('.modal-actions').innerHTML = `
        <button type="button" class="btn secondary" id="close-round">Закрыть</button>
        ${round.isCompleted ? '' : '<button type="button" class="btn primary" id="finish-round">Завершить обход</button>'}`;

      modalEl.querySelector('#close-round').onclick = closeModal;

      const updateSummary = () => {
        const present = items.filter((record) => record.status === 'PRESENT').length;
        const absent = items.filter((record) => record.status === 'ABSENT').length;
        const excused = items.filter((record) => record.status === 'EXCUSED').length;
        modalEl.querySelector('#round-summary').innerHTML = `
          <span><b>${present}</b> на месте</span>
          <span><b>${absent}</b> нет</span>
          <span><b>${excused}</b> по причине</span>`;
      };
      updateSummary();

      modalEl.querySelectorAll('[data-record]').forEach((select) => {
        select.onchange = async () => {
          const record = items.find((item) => String(item.id) === String(select.dataset.record));
          try {
            await api(`rounds/${id}/records/${select.dataset.record}`, {
              method: 'PUT',
              body: { status: select.value },
            });
            if (record) record.status = select.value;
            updateSummary();
          } catch (error) {
            toast(error.message, true);
          }
        };
      });

      const addStudent = modalEl.querySelector('#add-student');
      if (addStudent) {
        addStudent.onchange = async (event) => {
          if (!event.target.value) return;
          try {
            await api(`rounds/${id}/records`, {
              method: 'POST',
              body: { studentId: +event.target.value, status: 'PRESENT' },
            });
            toast('Студент добавлен в обход');
            await draw();
          } catch (error) {
            toast(error.message, true);
          }
        };
      }

      modalEl.querySelector('#finish-round')?.addEventListener('click', async () => {
        if (!confirm('Завершить обход? После этого отметки нельзя будет изменить.')) return;
        try {
          await api(`rounds/${id}/complete`, { method: 'POST', body: {} });
          toast('Обход завершён');
          closeModal();
          await refresh();
        } catch (error) {
          toast(error.message, true);
        }
      });
    };

    await draw();
  }

  render();
}

/* ------------------------------------------------------------------ */

export async function accommodations(el) {
  const [moves, students, rooms] = await Promise.all([
    page('accommodations'),
    page('students'),
    page('rooms'),
  ]);

  const byId = new Map((students.items || []).map((student) => [String(student.id), student]));
  const rows = (moves.items || []).map((move) => {
    const student = byId.get(String(move.studentId));
    return `
      <tr>
        <td>${person(move.studentFullName, student?.groupName || '')}</td>
        <td>${move.roomOutId ? `№ ${move.roomOutId}` : '—'}</td>
        <td><b>№ ${move.roomInId}</b></td>
        <td>${date(move.checkDate)}</td>
        <td>${esc(move.createdByName || '—')}</td>
      </tr>`;
  }).join('');

  el.innerHTML = `
    ${toolbar({ search: false, action: action('Переселить студента', 'create', 'primary') })}
    ${table(['Студент', 'Откуда', 'Куда', 'Когда', 'Оформил'], rows,
      'Переселений пока не было.')}`;

  el.querySelector('[data-action=create]').onclick = () => {
    modal('Переселение', 'Выберите студента и комнату, где есть свободные места.', [
      {
        name: 'studentId',
        label: 'Студент',
        type: 'select',
        required: true,
        options: (students.items || []).map((student) => ({ value: student.id, label: student.fullName })),
      },
      {
        name: 'roomNumberId',
        label: 'Новая комната',
        type: 'select',
        required: true,
        options: (rooms.items || [])
          .filter((room) => room.freePlaces > 0)
          .map((room) => ({ value: room.roomNumberId, label: `№ ${room.roomNumberId} — свободно ${room.freePlaces}` })),
      },
    ], async (form) => {
      await api('accommodations', {
        method: 'POST',
        body: { studentId: +form.studentId, roomNumberId: +form.roomNumberId },
      });
      toast('Студент переселен');
      await accommodations(el);
    });
  };
}

/* ------------------------------------------------------------------ */

export async function reprimands(el) {
  const [list, students, rules] = await Promise.all([
    page('reprimands'),
    page('students'),
    page('absence-rules'),
  ]);

  const byId = new Map((students.items || []).map((student) => [String(student.id), student]));
  const rows = (list.items || []).map((item) => {
    const student = byId.get(String(item.studentId));
    return `
      <tr>
        <td>${person(item.studentFullName, student?.groupName || '')}</td>
        <td>${esc(item.ruleName)}</td>
        <td>${date(item.issuedAt)}</td>
        <td>${pill(item.status)}</td>
        <td>${item.status === 'ACTIVE' ? rowAction('Отменить', 'cancel', item.id) : ''}</td>
      </tr>`;
  }).join('');

  el.innerHTML = `
    ${toolbar({ search: false, action: action('Выдать выговор', 'create', 'primary') })}
    ${table(['Студент', 'Основание', 'Когда', 'Статус', ''], rows,
      'Выговоров нет — и это хорошо.')}`;

  el.querySelector('[data-action=create]').onclick = () => {
    modal('Новый выговор', 'Выберите студента и правило, которое он нарушил.', [
      {
        name: 'studentId',
        label: 'Студент',
        type: 'select',
        required: true,
        options: (students.items || []).map((student) => ({ value: student.id, label: student.fullName })),
      },
      {
        name: 'ruleId',
        label: 'Правило',
        type: 'select',
        required: true,
        options: (rules.items || [])
          .filter((rule) => rule.isActive)
          .map((rule) => ({ value: rule.id, label: rule.name })),
      },
    ], async (form) => {
      await api('reprimands', {
        method: 'POST',
        body: { studentId: +form.studentId, ruleId: +form.ruleId },
      });
      toast('Выговор выдан');
      await reprimands(el);
    });
  };

  bindRows(el, async (act, id) => {
    if (act !== 'cancel') return;
    if (!confirm('Отменить выговор? Запись останется в истории.')) return;
    await api(`reprimands/${id}/cancel`, { method: 'POST', body: {} });
    toast('Выговор отменён');
    await reprimands(el);
  });
}

/* ------------------------------------------------------------------ */

export async function notifications(el) {
  const [list, students] = await Promise.all([page('notifications'), page('students')]);

  const rows = (list.items || []).map((item) => `
    <tr>
      <td>${person(item.studentFullName, item.studentEmail || '')}</td>
      <td>${esc(item.title)}</td>
      <td>${date(item.createdAt)}</td>
      <td>${pill(item.deliveryStatus)}</td>
      <td>${item.deliveryStatus === 'FAILED' ? rowAction('Повторить', 'retry', item.id) : ''}</td>
    </tr>`).join('');

  el.innerHTML = `
    ${toolbar({ search: false, action: action('Создать уведомление', 'create', 'primary') })}
    ${table(['Кому', 'Тема', 'Когда', 'Доставка', ''], rows,
      'Уведомлений пока не было.')}`;

  el.querySelector('[data-action=create]').onclick = () => {
    modal('Новое уведомление', 'Сообщение уйдёт студенту на почту.', [
      {
        name: 'studentId',
        label: 'Студент',
        type: 'select',
        required: true,
        options: (students.items || []).map((student) => ({ value: student.id, label: student.fullName })),
      },
      { name: 'title', label: 'Тема', required: true },
      { name: 'message', label: 'Сообщение', type: 'textarea', required: true },
    ], async (form) => {
      await api('notifications', {
        method: 'POST',
        body: { studentId: +form.studentId, title: form.title, message: form.message },
      });
      toast('Уведомление создано');
      await notifications(el);
    });
  };

  bindRows(el, async (act, id) => {
    if (act !== 'retry') return;
    await api(`notifications/${id}/retry`, { method: 'POST', body: {} });
    toast('Повторная отправка запущена');
    await notifications(el);
  });
}

/* ------------------------------------------------------------------ */

export async function rules(el) {
  let data = await page('absence-rules');

  const reload = async () => {
    data = await page('absence-rules');
    render();
  };

  const render = () => {
    const rows = (data.items || []).map((rule) => `
      <tr>
        <td><b>${esc(rule.name)}</b></td>
        <td class="wrap">${esc(rule.description)}</td>
        <td>${rule.reprimandsCount ?? 0}</td>
        <td>${pill(rule.isActive ? 'ACTIVE' : 'INACTIVE')}</td>
        <td>
          ${rowAction('Изменить', 'edit', rule.id)}
          ${rowAction(rule.isActive ? 'Отключить' : 'Включить', 'toggle', rule.id)}
        </td>
      </tr>`).join('');

    el.innerHTML = `
      ${toolbar({ search: false, action: action('Добавить правило', 'create', 'primary') })}
      ${table(['Правило', 'Описание', 'Выговоров', 'Статус', ''], rows,
        'Правил пока нет. Добавьте первое — без него нельзя выдать выговор.')}`;

    el.querySelector('[data-action=create]').onclick = () => {
      modal('Новое правило', 'Опишите, за что студент получает выговор.', [
        { name: 'name', label: 'Название', required: true, placeholder: 'Например, отсутствие после 23:00' },
        { name: 'description', label: 'Описание', type: 'textarea' },
      ], async (form) => {
        await api('absence-rules', {
          method: 'POST',
          body: { name: form.name, description: form.description, isActive: true },
        });
        toast('Правило создано');
        await reload();
      });
    };

    bindRows(el, async (act, id) => {
      const rule = (data.items || []).find((item) => String(item.id) === String(id));
      if (!rule) return;

      if (act === 'edit') {
        modal('Изменить правило', rule.name, [
          { name: 'name', label: 'Название', value: rule.name, required: true },
          { name: 'description', label: 'Описание', type: 'textarea', value: rule.description || '' },
        ], async (form) => {
          await api(`absence-rules/${id}`, { method: 'PUT', body: form });
          toast('Правило обновлено');
          await reload();
        });
      }

      if (act === 'toggle') {
        await api(`absence-rules/${id}/status`, {
          method: 'PATCH',
          body: { isActive: !rule.isActive },
        });
        toast(rule.isActive ? 'Правило отключено' : 'Правило включено');
        await reload();
      }
    });
  };

  render();
}

/* ------------------------------------------------------------------ */

export async function sync(el) {
  const data = await page('sync/history');

  const rows = (data.items || []).map((run) => `
    <tr>
      <td>${date(run.startedAt)}</td>
      <td>${pill(run.status)}</td>
      <td>${run.importedCount ?? 0}</td>
      <td>${run.updatedCount ?? 0}</td>
      <td>${run.errorCount ?? 0}</td>
      <td class="wrap">${esc(run.details)}</td>
    </tr>`).join('');

  el.innerHTML = `
    ${toolbar({ search: false, action: action('Синхронизировать студентов', 'sync', 'primary') })}
    ${table(['Запуск', 'Статус', 'Добавлено', 'Обновлено', 'Ошибок', 'Подробности'], rows,
      'Синхронизаций ещё не было.')}`;

  el.querySelector('[data-action=sync]').onclick = async (event) => {
    const button = event.target;
    button.disabled = true;
    try {
      await api('sync/students', { method: 'POST', body: {} });
      toast('Синхронизация завершена');
      await sync(el);
    } catch (error) {
      toast(error.message, true);
      button.disabled = false;
    }
  };
}

/* ------------------------------------------------------------------ */

const ACTION_LABELS = {
  CREATE: 'Создание',
  UPDATE: 'Изменение',
  DELETE: 'Удаление',
  LOGIN: 'Вход',
  LOGOUT: 'Выход',
  CANCEL: 'Отмена',
  SYNC: 'Синхронизация',
  COMPLETE: 'Завершение',
};

const ENTITY_LABELS = {
  STUDENT: 'Студент',
  STUDENTS: 'Студент',
  ROOM: 'Комната',
  ROUND: 'Обход',
  REPRIMAND: 'Выговор',
  NOTIFICATION: 'Уведомление',
  ACCOMMODATION: 'Переселение',
  ABSENCE_RULE: 'Правило',
  USER: 'Пользователь',
};

const human = (value, map) => map[String(value || '').toUpperCase()] || value || '—';

export async function audit(el) {
  const data = await page('audit');

  const rows = (data.items || []).map((entry) => `
    <tr>
      <td>${date(entry.createdAt)}</td>
      <td>${esc(entry.userLogin)}</td>
      <td>${esc(human(entry.action, ACTION_LABELS))}</td>
      <td>${esc(human(entry.entityType, ENTITY_LABELS))}</td>
      <td>${esc(entry.entityId)}</td>
      <td class="wrap">${esc(entry.details)}</td>
    </tr>`).join('');

  el.innerHTML = table(['Когда', 'Кто', 'Что сделал', 'Объект', 'ID', 'Подробности'], rows,
    'В журнале пока пусто.');
}
