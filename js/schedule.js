const taipei = new Intl.DateTimeFormat('sv-SE', {
  timeZone:'Asia/Taipei', year:'numeric', month:'2-digit', day:'2-digit'
});

export const today = (now = new Date()) => taipei.format(now);

// 首頁一律先顯示最近發布的一首。週末只有手動回顧才會抽歌。
export function schedule(songs, day) {
  const published = songs.filter(song => song.date <= day)
    .sort((a,b) => b.date.localeCompare(a.date));
  const weekend = [0,6].includes(new Date(day + 'T00:00:00Z').getUTCDay());
  const latest = published[0];
  if (!latest) return {published, pool:[], label:'尚無已發布歌曲'};
  const pool = weekend ? published.filter(song => song.id !== latest.id) : [];
  const label = latest.date === day ? '今日推薦' : '最新推薦';
  return {published, pick:latest, pool, label};
}

export function shuffle(pool, current) {
  const choices = pool.filter(song => song.id !== current.id);
  return choices[Math.floor(Math.random() * choices.length)] || current;
}
