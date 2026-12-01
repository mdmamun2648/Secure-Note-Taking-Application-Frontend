'use strict';
const API_BASE_URL = (window.API_BASE_URL || 'https://secure-note-taking-application-backend-37is.onrender.com').replace(/\/+$/, '');
const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  kids.flat().forEach((c) => e.append(c instanceof Node ? c : document.createTextNode(c ?? '')));
  return e;
};
const csv = (s) => (s || '').split(',').map((x) => x.trim()).filter(Boolean);
const fmt = (d) => new Date(d).toLocaleString();

let token = sessionStorage.getItem('token');
let me = null;

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(API_BASE_URL + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error([data.message, ...(data.errors || [])].filter(Boolean).join(': ') || res.statusText);
  return data;
}
const safe = (fn) => async (...a) => {
  const message = $('#app').classList.contains('hidden') ? $('#msg') : $('#app-msg');
  message.textContent = '';
  try { await fn(...a); } catch (e) { message.textContent = e.message; }
};
const formData = (form) => Object.fromEntries(new FormData(form));

function pager(meta, go) {
  const hasNext = meta.totalPages !== undefined ? meta.page < meta.totalPages : meta.hasNextPage;
  return el('div', { class: 'row' },
    el('button', { onclick: () => go(meta.page - 1), ...(meta.page <= 1 ? { disabled: '' } : {}) }, 'Prev'),
    el('span', { class: 'muted' }, `Page ${meta.page}` + (meta.totalPages !== undefined ? ` of ${meta.totalPages || 1} (${meta.total} total)` : '')),
    el('button', { onclick: () => go(meta.page + 1), ...(!hasNext ? { disabled: '' } : {}) }, 'Next'));
}

/* ---------- auth ---------- */
async function startSession(res) {
  token = res.token; me = res.user;
  sessionStorage.setItem('token', token);
  showApp();
}
$('#login-form').addEventListener('submit', safe(async (e) => {
  e.preventDefault();
  await startSession(await api('/auth/login', { method: 'POST', body: formData(e.target) }));
}));
$('#register-form').addEventListener('submit', safe(async (e) => {
  e.preventDefault();
  const d = formData(e.target);
  d.interests = csv(d.interests);
  await startSession(await api('/auth/register', { method: 'POST', body: d }));
}));
$('#logout').addEventListener('click', () => { sessionStorage.clear(); token = me = null; location.reload(); });

/* ---------- shell ---------- */
const TABS = {
  notes: ['My notes', viewNotes],
  profile: ['Profile', viewProfile],
  posts: ['Posts', viewPosts],
  users: ['Users (admin)', viewUsers, true],
  allnotes: ['All notes (admin)', viewAllNotes, true],
  interests: ['Interests (admin)', viewInterests, true],
};
async function showApp() {
  if (!me) me = await api('/auth/me');
  $('#auth').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#who').textContent = `${me.name} (${me.role})`;
  $('#account-name').textContent = me.name;
  $('#account-role').textContent = me.role;
  $('#avatar').textContent = (me.name || 'S').trim().charAt(0).toUpperCase();
  const tabs = $('#tabs');
  tabs.replaceChildren();
  Object.entries(TABS).filter(([, t]) => !t[2] || me.role === 'admin').forEach(([k, [label]]) =>
    tabs.append(el('button', { class: 'nav-link', 'data-tab': k, onclick: () => open(k) }, label))); 
  open('notes');
}
const open = (k) => {
  document.querySelectorAll('.nav-link').forEach((button) => button.classList.toggle('active', button.dataset.tab === k));
  $('#page-title').textContent = TABS[k][0];
  safe(() => TABS[k][1](1))();
};

/* ---------- notes ---------- */
async function viewNotes(page = 1) {
  const res = await api(`/notes?page=${page}&limit=5`);
  const form = el('form', { onsubmit: safe(async (e) => {
      e.preventDefault();
      await api('/notes', { method: 'POST', body: formData(e.target) });
      viewNotes(1);
    }) },
    el('input', { name: 'title', placeholder: 'Title', required: '' }),
    el('textarea', { name: 'content', placeholder: 'Content', rows: '3' }),
    el('button', {}, 'Add note'));
  $('#content').replaceChildren(form, ...res.data.map((n) => el('div', { class: 'item' },
    el('strong', {}, n.title), el('div', {}, n.content), el('div', { class: 'muted' }, fmt(n.updatedAt)),
    el('div', { class: 'row' }, el('span', {}),
      el('span', {},
        el('button', { onclick: safe(async () => {
          const title = prompt('Title', n.title); if (title === null) return;
          const content = prompt('Content', n.content); if (content === null) return;
          await api('/notes/' + n._id, { method: 'PATCH', body: { title, content } }); viewNotes(page);
        }) }, 'Edit'),
        el('button', { onclick: safe(async () => {
          if (confirm('Delete this note?')) { await api('/notes/' + n._id, { method: 'DELETE' }); viewNotes(page); }
        }) }, 'Delete'))))),
    pager(res, viewNotes));
}

/* ---------- profile ---------- */
async function viewProfile() {
  me = await api('/auth/me');
  const form = el('form', { onsubmit: safe(async (e) => {
      e.preventDefault();
      const d = formData(e.target);
      const body = { name: d.name, interests: csv(d.interests) };
      if (d.password) body.password = d.password;
      me = await api('/auth/me', { method: 'PATCH', body });
      $('#who').textContent = `${me.name} (${me.role})`;
      $('#account-name').textContent = me.name;
      $('#account-role').textContent = me.role;
      $('#avatar').textContent = (me.name || 'S').trim().charAt(0).toUpperCase();
      viewProfile();
    }) },
    el('p', { class: 'muted' }, `Email: ${me.email} | id: ${me.id || me._id}`),
    el('input', { name: 'name', value: me.name, required: '' }),
    el('input', { name: 'interests', value: me.interests.join(', '), placeholder: 'Interests, comma separated' }),
    el('input', { name: 'password', type: 'password', placeholder: 'New password (optional)', minlength: '8' }),
    el('button', {}, 'Save profile'));
  $('#content').replaceChildren(form);
}

/* ---------- posts ---------- */
async function viewPosts(page = 1, userId = null) {
  const res = userId ? await api(`/posts/by-user/${userId}?page=${page}&limit=5`) : await api(`/posts?page=${page}&limit=5`);
  const form = el('form', { onsubmit: safe(async (e) => {
      e.preventDefault();
      await api('/posts', { method: 'POST', body: formData(e.target) });
      viewPosts(1);
    }) },
    el('input', { name: 'title', placeholder: 'Post title', required: '' }),
    el('textarea', { name: 'body', placeholder: 'Write something...', rows: '3' }),
    el('button', {}, 'Publish post'));
  const items = res.data.map((p) => el('div', { class: 'item' },
    el('strong', {}, p.title), el('div', {}, p.body),
    el('div', { class: 'row' },
      p.author ? el('button', { onclick: safe(() => viewPosts(1, p.author._id)) }, `By ${p.author.name} (show only theirs)`) : el('span', { class: 'muted' }, fmt(p.createdAt)),
      p.author?._id === (me.id || me._id) || (!p.author && userId === (me.id || me._id))
        ? el('button', { onclick: safe(async () => { await api('/posts/' + p._id, { method: 'DELETE' }); viewPosts(1, userId); }) }, 'Delete') : el('span'))));
  const header = userId
    ? el('div', { class: 'row' }, el('h3', {}, `Posts by ${res.user.name}`), el('button', { onclick: safe(() => viewPosts(1)) }, 'Show all posts'))
    : el('h3', {}, 'All posts');
  $('#content').replaceChildren(form, header, ...items, pager(res, (pg) => viewPosts(pg, userId)));
}

/* ---------- admin: users ---------- */
async function viewUsers(page = 1) {
  const res = await api(`/users?page=${page}&limit=5`);
  const form = el('form', { onsubmit: safe(async (e) => {
      e.preventDefault();
      const d = formData(e.target); d.interests = csv(d.interests);
      await api('/users', { method: 'POST', body: d });
      viewUsers(1);
    }) },
    el('input', { name: 'name', placeholder: 'Name', required: '' }),
    el('input', { name: 'email', type: 'email', placeholder: 'Email', required: '' }),
    el('input', { name: 'password', type: 'password', placeholder: 'Password (min 8)', minlength: '8', required: '' }),
    el('select', { name: 'role' }, el('option', { value: 'user' }, 'user'), el('option', { value: 'admin' }, 'admin')),
    el('input', { name: 'interests', placeholder: 'Interests, comma separated' }),
    el('button', {}, 'Add user'));
  $('#content').replaceChildren(form, ...res.data.map((u) => el('div', { class: 'item' },
    el('strong', {}, u.name), ` - ${u.email} - ${u.role}`,
    el('div', { class: 'muted' }, `Interests: ${u.interests.join(', ') || 'none'} | id: ${u._id}`),
    el('div', {},
      el('button', { onclick: safe(async () => {
        const name = prompt('Name', u.name); if (name === null) return;
        const role = prompt('Role (user/admin)', u.role); if (role === null) return;
        await api('/users/' + u._id, { method: 'PATCH', body: { name, role } }); viewUsers(page);
      }) }, 'Edit'),
      el('button', { onclick: safe(async () => {
        if (confirm(`Delete ${u.name} and all their notes/posts?`)) { await api('/users/' + u._id, { method: 'DELETE' }); viewUsers(page); }
      }) }, 'Remove')))),
    pager(res, viewUsers));
}

/* ---------- admin: all notes ---------- */
async function viewAllNotes(page = 1) {
  const res = await api(`/notes/all?page=${page}&limit=10`);
  $('#content').replaceChildren(...res.data.map((n) => el('div', { class: 'item' },
    el('strong', {}, n.title), el('div', {}, n.content),
    el('div', { class: 'muted' }, `Owner: ${n.owner?.name} (${n.owner?.email}) | ${fmt(n.updatedAt)}`))),
    pager(res, viewAllNotes));
}

/* ---------- admin: grouped by interests (aggregation) ---------- */
async function viewInterests(page = 1, interest = '') {
  const res = await api(`/users/grouped-by-interests?page=${page}&limit=5&interest=${encodeURIComponent(interest)}`);
  const form = el('form', { onsubmit: safe(async (e) => { e.preventDefault(); viewInterests(1, formData(e.target).interest); }) },
    el('input', { name: 'interest', value: interest, placeholder: 'Filter by one interest (optional)' }),
    el('button', {}, 'Filter'));
  $('#content').replaceChildren(form, ...res.data.map((g) => el('div', { class: 'item' },
    el('strong', {}, `${g.interest} (${g.count})`),
    el('div', {}, g.users.map((u) => u.name).join(', ')))),
    pager(res, (pg) => viewInterests(pg, interest)));
}

if (token) safe(showApp)().catch(() => {});
