'use strict';

const branches = [
  { id: 'A', name: '青禾一店', dentist: '许医生', times: ['09:00', '09:30', '10:00', '10:30', '11:00'] },
  { id: 'B', name: '青禾二店', dentist: '高医生', times: ['09:30', '10:00', '10:30', '14:00', '14:30', '15:00'] },
  { id: 'C', name: '青禾三店', dentist: '林医生', times: ['14:00', '14:30', '15:00', '15:30', '16:00'] },
];
const storageKey = 'systemAnalyseAndDesign/pages-bookings-v1';
const statuses = { booked: '已预约', arrived: '已到诊', cancelled: '已取消' };
const byId = id => document.getElementById(id);
const branchFor = id => branches.find(branch => branch.id === id);
const weekdays = '日一二三四五六';
const state = { branch: branches[0].id, date: '', time: '', mode: 'patient' };
let noticeTimer;

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function showNotice(message) {
  byId('notice').textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { byId('notice').textContent = ''; }, 5500);
}

function readBookings() {
  try {
    const records = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(records)) return [];
    return records.filter(record =>
      record && typeof record.reference === 'string' && branchFor(record.branch) &&
      typeof record.date === 'string' && typeof record.time === 'string' &&
      typeof record.reason === 'string' && Object.hasOwn(statuses, record.status)
    );
  } catch {
    return [];
  }
}

function saveBookings(records) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(records));
    return true;
  } catch {
    showNotice('浏览器未允许保存记录。请启用网站存储后重试。');
    return false;
  }
}

function bookableDays(now = Date.now()) {
  return Array.from({ length: 7 }, (_, index) =>
    new Date(now + 8 * 3600000 + index * 86400000).toISOString().slice(0, 10)
  );
}

function futureSlot(date, time) {
  return Date.parse(date + 'T' + time + ':00+08:00') > Date.now();
}

function occupied(records, branch, date, time) {
  return records.some(record =>
    record.branch === branch && record.date === date && record.time === time &&
    record.status !== 'cancelled'
  );
}

function choice(value, name, label, detail) {
  const button = node('button', '', 'choice');
  button.type = 'button';
  button.dataset.value = value;
  button.setAttribute('aria-label', name);
  button.append(node('strong', label));
  if (detail) button.append(node('small', detail));
  return button;
}

function markSelected(id, value) {
  for (const button of byId(id).querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.value === value));
  }
}

function renderDays() {
  const days = bookableDays();
  if (!days.includes(state.date)) {
    const branch = branchFor(state.branch);
    state.date = days.find(day => branch.times.some(time => futureSlot(day, time)));
    state.time = '';
  }
  byId('days').replaceChildren(...days.map((day, index) => {
    const weekday = '周' + weekdays[new Date(day + 'T00:00:00Z').getUTCDay()];
    const [, month, date] = day.split('-');
    const button = choice(day, Number(month) + '月' + Number(date) + '日 ' + weekday,
      Number(date) + '日', index === 0 ? '今天' : weekday);
    button.classList.add('day');
    return button;
  }));
  markSelected('days', state.date);
}

function renderTimes(records) {
  const { branch, date } = state;
  const buttons = branchFor(branch).times.filter(time => futureSlot(date, time)).map(time => {
    const full = occupied(records, branch, date, time);
    const button = choice(time, full ? time + ' 已预约' : time, time);
    button.disabled = full;
    return button;
  });
  if (!buttons.some(button => button.dataset.value === state.time && !button.disabled)) {
    state.time = '';
  }
  byId('times').replaceChildren(...(buttons.length ? buttons :
    [node('p', '当天已无可选时段，请选择其他日期。', 'no-times')]));
  markSelected('times', state.time);
  byId('submit').disabled = !state.time;
}

function renderRecords(records) {
  const desk = state.mode === 'desk';
  const branch = byId('desk-branch').value;
  const visible = records.filter(record => !desk || record.branch === branch).reverse();
  const list = byId('record-list');
  if (!visible.length) {
    const empty = node('div', '', 'empty');
    empty.append(
      node('strong', desk ? '本门店暂无预约' : '还没有预约记录'),
      node('p', desk ? '在患者预约区提交预约，或切换门店查看记录。' : '选择门店、日期和时段后提交预约。'),
    );
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(...visible.map(record => {
    const location = branchFor(record.branch);
    const card = node('article', '', 'record');
    const header = node('div', '', 'record-head');
    header.append(
      node('h3', (desk ? '林小满 · ' : '') + record.reason),
      node('span', statuses[record.status], 'status ' + record.status),
    );
    card.append(
      header,
      node('p', location.name + ' · ' + location.dentist + ' · ' + record.date + ' ' + record.time),
      node('p', '预约编号 ' + record.reference),
    );
    if (record.status === 'booked') {
      const action = node('button', desk ? '登记到诊' : '取消预约');
      action.type = 'button';
      action.dataset.reference = record.reference;
      action.dataset.date = record.date;
      card.append(action);
    }
    return card;
  }));
}

function setMode(mode) {
  const desk = mode === 'desk';
  state.mode = mode;
  byId('patient-view').setAttribute('aria-pressed', String(!desk));
  byId('desk-view').setAttribute('aria-pressed', String(desk));
  byId('desk-controls').hidden = !desk;
  renderRecords(readBookings());
}

function submitBooking(event) {
  event.preventDefault();
  const { branch, date, time } = state;
  const records = readBookings();
  if (!time || !bookableDays().includes(date) || !futureSlot(date, time) ||
      occupied(records, branch, date, time)) {
    renderDays();
    renderTimes(records);
    showNotice('该时段已不可预约，请重新选择。');
    return;
  }
  const sequence = records.filter(record => record.branch === branch && record.date === date).length + 1;
  const reference = branch + '-' + date.slice(5).replace('-', '') + '-' + String(sequence).padStart(3, '0');
  const record = { reference, branch, date, time, reason: byId('reason').value, status: 'booked' };
  if (!saveBookings([...records, record])) return;
  state.time = '';
  byId('desk-branch').value = branch;
  renderTimes([...records, record]);
  setMode('patient');
  showNotice('预约已确认 · ' + reference);
}

function updateBooking(event) {
  const button = event.target.closest('button[data-reference]');
  if (!button) return;
  const records = readBookings();
  const record = records.find(item =>
    item.reference === button.dataset.reference && item.date === button.dataset.date && item.status === 'booked'
  );
  if (!record) {
    renderRecords(records);
    showNotice('这条预约已更新。');
    return;
  }
  record.status = state.mode === 'desk' ? 'arrived' : 'cancelled';
  if (!saveBookings(records)) return;
  renderTimes(records);
  renderRecords(records);
  showNotice(statuses[record.status] + ' · ' + record.reference);
}

function bindPicker(id, update) {
  byId(id).addEventListener('click', event => {
    const button = event.target.closest('button[data-value]');
    if (button && !button.disabled) update(button.dataset.value);
  });
}

byId('branches').replaceChildren(...branches.map(branch =>
  choice(branch.id, branch.name + ' ' + branch.dentist, branch.name, branch.dentist)
));
byId('desk-branch').replaceChildren(...branches.map(branch => new Option(branch.name, branch.id)));
markSelected('branches', state.branch);
renderDays();
renderTimes(readBookings());
setMode(location.hash === '#reception' ? 'desk' : 'patient');

bindPicker('branches', branch => {
  state.branch = branch;
  state.time = '';
  markSelected('branches', branch);
  byId('desk-branch').value = branch;
  const records = readBookings();
  renderTimes(records);
  renderRecords(records);
});
bindPicker('days', date => {
  state.date = date;
  state.time = '';
  markSelected('days', date);
  renderTimes(readBookings());
});
bindPicker('times', time => {
  state.time = time;
  markSelected('times', time);
  byId('submit').disabled = false;
});
byId('booking-form').addEventListener('submit', submitBooking);
byId('record-list').addEventListener('click', updateBooking);
byId('patient-view').addEventListener('click', () => setMode('patient'));
byId('desk-view').addEventListener('click', () => setMode('desk'));
byId('desk-branch').addEventListener('change', () => renderRecords(readBookings()));
document.querySelector('a[href="#reception"]').addEventListener('click', () => setMode('desk'));
window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  const records = readBookings();
  renderTimes(records);
  renderRecords(records);
});
