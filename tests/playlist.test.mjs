import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parsePlaylist,loadPlaylist,sheetCSV} from '../js/playlist.js';
import {today,schedule,shuffle} from '../js/schedule.js';
import {youtubeUrl} from '../js/player.js';

const csv = readFileSync(new URL('../data/playlist.csv',import.meta.url),'utf8');
const {songs,skipped} = parsePlaylist(csv);
const header = '日期,歌名,歌手,YouTube 連結\n';
test('既有歌單可讀，保留過去的週末紀錄',()=>{
  assert.equal(skipped.length,0);
  assert.ok(songs.some(s=>s.date === '2026-07-18'));
  assert.ok(songs.length >= 127);
  assert.ok(songs.every((s,i)=> !i || s.date < songs[i-1].date));
});
test('台北跨日',()=>{
  assert.equal(today(new Date('2026-12-18T15:59:59Z')),'2026-12-18');
  assert.equal(today(new Date('2026-12-18T16:00:00Z')),'2026-12-19');
  assert.equal(today(new Date('2026-12-20T16:00:00Z')),'2026-12-21');
});
test('平日發布、週末回顧與未來排程',()=>{
  const list = [{date:'2026-12-21',id:'future'},...songs.filter(s=>s.date <= '2026-12-18')];
  assert.equal(schedule(list,'2026-12-18').label,'今日推薦');
  for (const day of ['2026-12-19','2026-12-20']) {
    const {label,published,pick,pool} = schedule(list,day);
    assert.equal(label,'最新推薦');
    assert.ok(published.every(s=>s.date < day));
    assert.equal(pick.date,'2026-12-18');
    assert.ok(pool.every(song => song.date < pick.date && song.id !== pick.id));
    assert.equal(schedule(list,day).pick,pick);
    assert.notEqual(shuffle(pool,pick).id,pick.id);
  }
  assert.equal(schedule(list,'2026-12-21').pick.id,'future');
  assert.equal(schedule(list,'2026-12-22').label,'最新推薦');
  assert.equal(schedule(list,'2026-01-01').pick,undefined);
});
test('週末當天有新歌時優先顯示新歌，只有舊歌可供回顧',()=>{
  const old = {date:'2026-12-18',id:'old'};
  const fresh = {date:'2026-12-20',id:'fresh'};
  const future = {date:'2026-12-21',id:'next'};
  const result = schedule([old,future,fresh],'2026-12-20');
  assert.equal(result.pick,fresh);
  assert.equal(result.label,'今日推薦');
  assert.deepEqual(result.pool,[old]);
  assert.equal(shuffle(result.pool,fresh),old);
  assert.equal(schedule([fresh],'2026-12-20').pool.length,0);
  assert.equal(schedule([old,fresh,future],'2026-12-21').pool.length,0);
});
test('CSV 內的引號、逗號和多行內容',()=>{
  const data = parsePlaylist(header+'2027/1/5,"Say ""Hi"",\nagain", A ,https://music.youtube.com/watch?v=w-Gvclnnfpc');
  assert.deepEqual(data.songs[0],{date:'2027-01-05',title:'Say "Hi",\nagain',artist:'A',id:'w-Gvclnnfpc'});
});
test('略過無效日期、重複日期、非 YouTube 網址與空欄',()=>{
  const data = parsePlaylist(header + [
    '2027-01-10,a,b,https://youtu.be/w-Gvclnnfpc',
    '2027-02-30,a,b,w-Gvclnnfpc',
    '2027-01-10,c,d,w-Gvclnnfpc',
    '2027-02-11,a,b,https://other.example/watch?v=w-Gvclnnfpc',
    '2027-02-12,,b,w-Gvclnnfpc'
  ].join('\n'));
  assert.deepEqual(data.skipped,[3,4,5,6]);
  assert.throws(()=>parsePlaylist('<html>login</html>'));
});
test('Google 公開 CSV 與檢視連結',()=>{
  const base='https://docs.google.com/spreadsheets/d/';
  assert.equal(sheetCSV(base+'e/demo/pub?gid=0&output=csv'),base+'e/demo/pub?output=csv&gid=0&single=true');
  assert.ok(sheetCSV(base+'demo/edit#gid=71').endsWith('&gid=71'));
  assert.throws(()=>sheetCSV('https://other.example'));
});
test('模擬 Google 回應、離線快取、隨站 CSV',async t=>{
  const store = new Map();
  const link='https://docs.google.com/spreadsheets/d/e/demo/pub?output=csv';
  globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
  let offline=false;
  t.mock.method(console,'warn',()=>{});
  t.mock.method(globalThis,'fetch',async url=>new Response(url.startsWith('https') ?
    (offline ? 'error' : header+'2027-01-01,a,b,w-Gvclnnfpc') : csv));
  assert.equal((await loadPlaylist(link)).songs.length,1);
  offline=true;
  assert.equal((await loadPlaylist(link)).source,'上次同步的歌單');
  store.clear();
  assert.equal((await loadPlaylist(link)).songs.length,songs.length);
  delete globalThis.localStorage;
});
test('每首歌的外連指向對應的 YouTube 影片',()=>{
  for (const song of songs) {
    assert.equal(youtubeUrl(song), 'https://www.youtube.com/watch?v=' + song.id);
  }
});
