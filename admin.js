const $ = (id) => document.getElementById(id);
const notice = $('adminNotice');
const content = $('adminContent');
let currentRole = '';
let allUsers = [];
let allFeedback = [];
let selectedImageUrl = null;

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'include', ...options,
    headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Ошибка ${response.status}`);
  return data;
}
function safe(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function showNotice(message, error = false) {
  notice.textContent = message; notice.classList.toggle('error', error); notice.hidden = false;
}
async function initAdmin() {
  try {
    const access = await api('/api/admin/me');
    currentRole = access.role; content.hidden = false; notice.hidden = true;
    $('usersPanel').hidden = false;
    $('usersHint').textContent = currentRole === 'Owner'
      ? 'Владелец может просматривать пользователей и менять их роли.'
      : 'Режим просмотра: администратор может видеть пользователей, но не менять их роли.';
    $('roleActionHeader').hidden = currentRole !== 'Owner';
    await Promise.all([loadStats(), loadGames(), loadFeedback(), loadUsers()]);
  } catch (e) {
    content.hidden = true;
    showNotice(e.message === 'Необходимо войти в аккаунт' ? 'Войдите в аккаунт администратора.' : e.message, true);
    if (e.message.includes('прав') || e.message.includes('Доступ')) showNotice('Доступ запрещён. Эта страница доступна только администратору или владельцу.', true);
  }
}
async function loadStats() {
  const s = await api('/api/admin/stats');
  $('usersCount').textContent = s.UsersCount; $('gamesCount').textContent = s.GamesCount; $('feedbackCount').textContent = s.FeedbackCount;
}
async function loadGames() {
  const games = await api('/api/games');
  $('gamesTable').innerHTML = games.length ? games.map(g => `<tr>
    <td>${g.GameID}</td><td><strong>${safe(g.GameName)}</strong>${g.ImagePath ? `<div class="admin-game-thumb"><img src="${safe(g.ImagePath)}" alt="Обложка"></div>` : ''}</td>
    <td>${safe(g.Description || '—')}</td><td><div class="admin-actions">
      <button class="admin-action edit" data-edit="${g.GameID}">Изменить</button>
      <button class="admin-action delete" data-delete="${g.GameID}">Удалить</button>
    </div></td></tr>`).join('') : '<tr><td colspan="4" class="admin-empty">Игр пока нет</td></tr>';
}
function feedbackRows(rows, resolved = false) {
  const table = resolved ? $('resolvedFeedbackTable') : $('feedbackTable');
  const emptyText = resolved ? 'Решённых предложений пока нет' : 'Новых предложений нет';
  table.innerHTML = rows.length ? rows.map(f => `<tr>
    <td>${safe(f.Username || 'Пользователь')}</td><td>${safe(f.Message).replace(/\n/g, '<br>')}
      ${f.ImagePath ? `<div class="admin-feedback-photo"><a href="${safe(f.ImagePath)}" target="_blank" rel="noopener">Открыть прикреплённое фото</a><br><img src="${safe(f.ImagePath)}" alt="Фото пользователя" loading="lazy"></div>` : ''}
    </td><td>${f.CreatedAt ? new Date(f.CreatedAt).toLocaleDateString('ru-RU') : '—'}</td><td>${safe(f.Status || 'На рассмотрении')}</td>
    <td><div class="admin-actions">${resolved
      ? `<button class="admin-action restore" data-restore="${f.FeedbackID}">Вернуть на рассмотрение</button>`
      : `<button class="admin-action approve" data-status="${f.FeedbackID}" data-value="Одобрено">Одобрить</button><button class="admin-action reject" data-status="${f.FeedbackID}" data-value="Отклонено">Отклонить</button>`}
    </div></td></tr>`).join('') : `<tr><td colspan="5" class="admin-empty">${emptyText}</td></tr>`;
}
async function loadFeedback() {
  allFeedback = await api('/api/feedback');
  const pending = allFeedback.filter(f => !['Одобрено', 'Отклонено'].includes(f.Status || 'На рассмотрении'));
  const resolved = allFeedback.filter(f => ['Одобрено', 'Отклонено'].includes(f.Status));
  feedbackRows(pending); feedbackRows(resolved, true);
}
async function loadUsers() {
  allUsers = await api('/api/admin/users'); renderUsers();
}
function renderUsers() {
  const query = $('usersSearch').value.trim().toLocaleLowerCase('ru');
  const users = allUsers.filter(u => `${u.Username || ''} ${u.Email || ''}`.toLocaleLowerCase('ru').includes(query));
  $('usersTable').innerHTML = users.length ? users.map(u => `<tr>
    <td>${u.UserID}</td><td>${safe(u.Username)}</td><td>${safe(u.Email)}</td>
    <td>${u.CreatedAt ? new Date(u.CreatedAt).toLocaleDateString('ru-RU') : '—'}</td><td>${safe(u.Role || 'User')}</td>
    ${currentRole === 'Owner' ? `<td>${u.Role === 'Owner' ? 'Владелец' : `<select class="admin-role" data-role="${u.UserID}"><option value="User" ${u.Role === 'User' ? 'selected' : ''}>Пользователь</option><option value="Admin" ${u.Role === 'Admin' ? 'selected' : ''}>Администратор</option></select>`}</td>` : ''}
    </tr>`).join('') : `<tr><td colspan="${currentRole === 'Owner' ? 6 : 5}" class="admin-empty">Пользователи не найдены</td></tr>`;
}
$('usersSearch').addEventListener('input', renderUsers);
$('gameForm').addEventListener('submit', async e => {
  e.preventDefault(); const id = $('gameId').value;
  const form = new FormData();
  form.append('gameName', $('gameName').value.trim());
  form.append('description', $('gameDescription').value.trim());
  if ($('gameImageFile').files[0]) form.append('image', $('gameImageFile').files[0]);
  try {
    await api(id ? `/api/games/${id}` : '/api/games', { method: id ? 'PUT' : 'POST', body: form });
    resetGameForm(); await loadGames(); await loadStats(); showNotice(id ? 'Игра обновлена.' : 'Игра добавлена.');
  } catch (err) { showNotice(err.message, true); }
});
function resetGameForm() {
  $('gameForm').reset(); $('gameId').value = ''; $('gameSubmit').textContent = 'Добавить игру'; $('gameCancel').hidden = true;
  $('gameImagePreviewWrap').hidden = true; $('gameImagePreview').src = ''; selectedImageUrl = null;
}
$('gameImageFile').addEventListener('change', () => {
  const file = $('gameImageFile').files[0];
  if (selectedImageUrl) URL.revokeObjectURL(selectedImageUrl);
  if (!file) { $('gameImagePreviewWrap').hidden = true; return; }
  if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    $('gameImageFile').value = ''; $('gameImagePreviewWrap').hidden = true;
    showNotice('Выберите фото JPG или PNG размером до 5 МБ.', true); return;
  }
  selectedImageUrl = URL.createObjectURL(file); $('gameImagePreview').src = selectedImageUrl; $('gameImagePreviewWrap').hidden = false;
});
$('gameCancel').addEventListener('click', resetGameForm);
$('gamesTable').addEventListener('click', async e => {
  const editId = e.target.dataset.edit, deleteId = e.target.dataset.delete;
  if (editId) {
    try {
      const g = await api(`/api/games/${editId}`);
      $('gameId').value = g.GameID; $('gameName').value = g.GameName || ''; $('gameDescription').value = g.Description || '';
      $('gameImageFile').value = ''; $('gameImagePreviewWrap').hidden = !g.ImagePath;
      $('gameImagePreview').src = g.ImagePath || ''; $('gameSubmit').textContent = 'Сохранить изменения'; $('gameCancel').hidden = false;
      $('gameForm').scrollIntoView({behavior:'smooth', block:'center'});
    } catch (err) { showNotice(err.message, true); }
  }
  if (deleteId && confirm('Точно удалить эту игру?')) {
    try { await api(`/api/games/${deleteId}`, {method:'DELETE'}); await loadGames(); await loadStats(); showNotice('Игра удалена.'); }
    catch (err) { showNotice(err.message, true); }
  }
});
$('feedbackTable').addEventListener('click', async e => {
  const id = e.target.dataset.status, status = e.target.dataset.value;
  if (!id) return;
  const action = status === 'Одобрено' ? 'одобрить' : 'отклонить';
  if (!confirm(`Вы уверены, что хотите ${action} это предложение? После подтверждения оно исчезнет из основного списка, но его можно будет вернуть из раздела «Решённые предложения».`)) return;
  try { await api(`/api/feedback/${id}/status`, {method:'PATCH', body:JSON.stringify({status})}); await loadFeedback(); showNotice(`Предложение ${status.toLocaleLowerCase('ru')} и перемещено в решённые.`); }
  catch (err) { showNotice(err.message, true); }
});
$('resolvedFeedbackTable').addEventListener('click', async e => {
  const id = e.target.dataset.restore; if (!id) return;
  if (!confirm('Вернуть это предложение на рассмотрение? Оно снова появится в основном списке.')) return;
  try { await api(`/api/feedback/${id}/status`, {method:'PATCH', body:JSON.stringify({status:'На рассмотрении'})}); await loadFeedback(); showNotice('Предложение возвращено на рассмотрение.'); }
  catch (err) { showNotice(err.message, true); }
});
$('usersTable').addEventListener('change', async e => {
  const id = e.target.dataset.role; if (!id || currentRole !== 'Owner') return;
  try { await api(`/api/admin/users/${id}/role`, {method:'PATCH', body:JSON.stringify({role:e.target.value})}); await loadUsers(); showNotice('Роль пользователя обновлена.'); }
  catch (err) { showNotice(err.message, true); await loadUsers(); }
});
initAdmin();
