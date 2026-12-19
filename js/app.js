import {SHEET_URL} from '../config.js';
import {loadPlaylist} from './playlist.js';
import {schedule, shuffle, today} from './schedule.js?v=2';
import {youtubeUrl, thumbnail} from './player.js';
import {fallingCovers} from './ambience.js';

const $ = selector => document.querySelector(selector);
const backdrop = fallingCovers($('#falling'));
const pageSize = 10;
let edition, selection, page = 1, lastDay, busy = false;

function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#theme').textContent = dark ? '☀' : '☾';
  $('#theme').ariaLabel = dark ? '切換淺色模式' : '切換深色模式';
}
let preference;
try { preference = localStorage.getItem('theme'); } catch {}
setTheme(preference ? preference === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
$('#theme').onclick = () => {
  setTheme(document.documentElement.dataset.theme !== 'dark');
  try { localStorage.setItem('theme',document.documentElement.dataset.theme); } catch {}
};

function feature(song, mode = 'latest') {
  selection = song;
  const fromList = mode === 'list';
  const reviewing = mode === 'review';
  $('#label').textContent = reviewing ? '週末回顧' : fromList ? '歌單選曲' : edition.label;
  $('#date').textContent = (reviewing ? '原推薦日 ' : '') + song.date;
  $('#date').dateTime = song.date;
  $('#title').textContent = song.title;
  $('#artist').textContent = song.artist;
  $('#media').replaceChildren(thumbnail(song));
  $('#external').href = youtubeUrl(song);
  $('#shuffle').hidden = fromList || !edition.pool.some(other => other.id !== song.id);
  $('#shuffle').textContent = reviewing ? '⇄　換一首' : '⇄　隨機回顧';
  $('#back').hidden = mode === 'latest';
}
$('#shuffle').onclick = () => feature(shuffle(edition.pool, selection), 'review');
$('#back').onclick = () => feature(edition.pick);

function makeRow(song) {
  const item = document.createElement('li');
  const select = document.createElement('button');
  const info = document.createElement('span');
  const title = document.createElement('strong');
  const artist = document.createElement('span');
  const date = document.createElement('time');
  const thumb = document.createElement('span');
  thumb.className = 'thumb';
  thumb.append(thumbnail(song, true));
  title.textContent = song.title;
  artist.textContent = song.artist;
  date.dateTime = date.textContent = song.date;
  info.append(title,artist);
  select.append(thumb, info, date);
  select.ariaLabel = '查看 ' + [song.title,song.artist,song.date].join('，');
  select.onclick = () => {
    feature(song, song.date === edition.pick.date ? 'latest' : 'list');
    $('.feature').scrollIntoView({block:'start'});
  };
  item.append(select);
  return item;
}

const normalize = text => text.normalize('NFKC').toLowerCase().trim();
function renderPage(index) {
  const term = normalize($('input').value);
  const songs = edition.published.filter(s => normalize(s.title + ' ' + s.artist).includes(term));
  const pages = Math.ceil(songs.length / pageSize);
  page = Math.max(1,Math.min(index,pages));
  $('ul').replaceChildren(...songs.slice((page - 1)*pageSize,page*pageSize).map(makeRow));
  $('#pages').textContent = pages ? page + ' / ' + pages : '找不到符合的歌曲';
  $('#prev').disabled = page === 1;
  $('#next').disabled = page >= pages;
  $('#count').textContent = songs.length + ' 首';
}
$('input').oninput = () => renderPage(1);
function turn(delta) {
  renderPage(page + delta);
  $('#archive').scrollIntoView({block:'start'});
}
$('#prev').onclick = () => turn(-1);
$('#next').onclick = () => turn(1);

async function refresh() {
  if (busy) return;
  busy = true;
  try {
    const {songs,source,skipped,stale} = await loadPlaylist(SHEET_URL);
    const day = today();
    const next = schedule(songs,day);
    const changed = lastDay !== day || JSON.stringify(next.published) !== JSON.stringify(edition?.published);
    lastDay = day;
    edition = next;
    $('#source').textContent = source + '　平日更新 / 台北時間';
    const messages = [];
    if (stale) messages.push('暫時無法同步，目前使用' + source + '。');
    if (skipped.length) messages.push('歌單第 ' + skipped.join('、') + ' 列有缺漏、格式錯誤或日期重複，已略過。');
    if (!edition.pick) messages.push('目前還沒有已發布的歌曲。');
    $('#message').textContent = messages.join(' ');
    if (!changed) return;
    $('.feature').hidden = $('#archive').hidden = !edition.pick;
    $('#main-title').textContent = edition.pick
      ? `🎵 每日一推薦 Day ${edition.published.length} 🎵`
      : '🎵 每日一推薦 🎵';
    backdrop(edition.published);
    if (!edition.pick) return $('#media').replaceChildren();
    feature(edition.pick);
    renderPage(1);
  } catch (error) {
    console.warn(error);
    $('#message').textContent = '無法取得歌單，請檢查連線後重新整理。';
  } finally { busy = false; }
}

refresh();
function checkDate() {
  if (!document.hidden && today() !== lastDay) refresh();
}
document.addEventListener('visibilitychange',checkDate);
setInterval(checkDate, 15000);
if (SHEET_URL) setInterval(() => { if (!document.hidden) refresh(); }, 300000);
