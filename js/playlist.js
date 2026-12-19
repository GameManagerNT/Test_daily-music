// Google 的 CSV 可能包含引號、逗號、換行，以及 Excel 的 UTF-8 BOM。
function rowsOf(csv) {
  const rows = [];
  let row = [], field = '', quoted = false;
  const text = csv.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && (ch === ',' || ch === '\n')) {
      row.push(field.trim());
      field = '';
      if (ch === '\n') {
        rows.push(row);
        row = [];
      }
    } else field += ch;
  }
  if (quoted) throw Error('CSV 引號不成對');
  return rows;
}

function parseDate(text) {
  const parts = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(text);
  if (!parts) return null;
  const [, year, month, day] = parts;
  const date = [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
  const time = Date.parse(date);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(date) ? date : null;
}

function videoId(text) {
  let id = text;
  if (!/^[\w-]{11}$/.test(text)) {
    let url;
    try { url = new URL(text); } catch { return null; }
    if (!['https:', 'http:'].includes(url.protocol)) return null;
    const [, route, key] = url.pathname.split('/');
    if (url.hostname === 'youtu.be') id = route;
    else if (['www.youtube.com','youtube.com','music.youtube.com','m.youtube.com'].includes(url.hostname)) {
      if (route === 'watch') id = url.searchParams.get('v');
      else if (['shorts','embed','live'].includes(route)) id = key;
      else return null;
    } else return null;
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

export function parsePlaylist(csv) {
  const [headers, ...rows] = rowsOf(csv);
  const columns = ['日期','歌名','歌手','YouTube 連結'].map(h => headers.indexOf(h));
  if (columns.includes(-1)) throw Error('請檢查歌單第一列欄位');
  const seen = new Set(), songs = [], skipped = [];
  rows.forEach((row, i) => {
    const [day, title, artist, url] = columns.map(n => row[n] || '');
    if (!day && !title && !artist && !url) return;
    const date = parseDate(day), id = videoId(url);
    if (!date || !title || !artist || !id || seen.has(date)) {
      skipped.push(i + 2);
      return;
    }
    seen.add(date);
    songs.push({date, title, artist, id});
  });
  if (!songs.length) throw Error('歌單沒有可用的歌曲');
  songs.sort((a,b) => b.date.localeCompare(a.date));
  return {songs, skipped};
}

export function sheetCSV(link) {
  const u = new URL(link);
  if (u.origin !== 'https://docs.google.com') throw Error('請使用 Google 試算表');
  const gid = u.searchParams.get('gid') || new URLSearchParams(u.hash.slice(1)).get('gid');
  if (gid && !/^\d+$/.test(gid)) throw Error('工作表代碼錯誤');
  if (/^\/spreadsheets\/d\/e\/[\w-]+\/pub(?:html)?\/?$/.test(u.pathname)) {
    const output = new URL(u.origin + u.pathname.replace(/pub(?:html)?\/?$/, 'pub'));
    output.searchParams.set('output','csv');
    if (gid) output.searchParams.set('gid',gid);
    output.searchParams.set('single','true');
    return output.href;
  }
  const match = u.pathname.match(/^\/spreadsheets\/d\/([\w-]+)(?:\/|$)/);
  if (!match || match[1] === 'e') throw Error('不支援的試算表連結');
  const base = u.origin + '/spreadsheets/d/' + match[1] + '/gviz/tq?tqx=out:csv&headers=1';
  return gid ? base + '&gid=' + gid : base;
}

async function read(url) {
  const response = await fetch(url, {credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(9000)});
  if (!response.ok) throw Error('HTTP ' + response.status);
  return response.text();
}

export async function loadPlaylist(link) {
  const backup = './data/playlist.csv';
  if (!link) return {...parsePlaylist(await read(backup)), source:'隨站歌單'};
  const key = 'daily-music:csv:' + link;
  try {
    const csv = await read(sheetCSV(link));
    const data = parsePlaylist(csv);
    if (!data.skipped.length) {
      try { localStorage.setItem(key,csv); } catch { /* 無法儲存時仍可正常顯示 */ }
    }
    return {...data, source:'Google 試算表'};
  } catch (error) {
    console.warn('讀取 Google 歌單失敗', error);
    try {
      const csv = localStorage.getItem(key);
      if (csv) return {...parsePlaylist(csv), source:'上次同步的歌單', stale:true};
    } catch { /* 尚無可用快取 */ }
    return {...parsePlaylist(await read(backup)), source:'隨站歌單', stale:true};
  }
}
