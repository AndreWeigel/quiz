#!/usr/bin/env node
// Create a game from a JSON file: { title, theme?, rounds: [...] }, rounds in the builder's format.
// Image fields (photo, qphoto, spec.image) may be local paths, relative to the JSON file; they are uploaded first.
// Usage: ADMIN_TOKEN=… node scripts/import-game.js <quiz.json> [base-url, default http://localhost:3000]
const fs = require('node:fs');
const path = require('node:path');

const [file, base = 'http://localhost:3000'] = process.argv.slice(2);
const token = process.env.ADMIN_TOKEN;
if (!file || !token) { console.error('usage: ADMIN_TOKEN=… node scripts/import-game.js <quiz.json> [base-url]'); process.exit(2); }

const auth = { authorization: 'Basic ' + Buffer.from(`admin:${token}`).toString('base64') };
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };

async function call(method, url, body, headers = { 'content-type': 'application/json' }) {
  const res = await fetch(base + url, { method, headers: { ...auth, ...headers }, body });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${json.error || ''}`);
  return json;
}

async function upload(p) {
  const abs = path.resolve(path.dirname(file), p);
  const type = TYPES[path.extname(abs).toLowerCase()];
  if (!type) throw new Error(`not an image: ${p}`);
  return (await call('POST', '/api/upload', fs.readFileSync(abs), { 'content-type': type })).file;
}

(async () => {
  const quiz = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const r of quiz.rounds) {
    if (r.photo) r.photo = await upload(r.photo);
    if (r.qphoto) r.qphoto = await upload(r.qphoto);
    if (r.spec && r.spec.image) r.spec.image = await upload(r.spec.image);
  }
  const { id } = await call('POST', '/api/admin/games', JSON.stringify({ title: quiz.title }));
  const { game } = await call('PUT', `/api/admin/games/${id}`, JSON.stringify(quiz));
  console.log(`${quiz.rounds.length} rounds → ${base}/${game.slug}`);
})().catch((e) => { console.error(e.message); process.exit(1); });
