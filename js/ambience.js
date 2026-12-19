import {thumbnail} from './player.js';

// 用少量小圖做裝飾，窄螢幕與偏好減少動態效果時不載入。
export function fallingCovers(container) {
  const enabled = matchMedia('(min-width: 1180px) and (prefers-reduced-motion: no-preference)');
  let songs = [];
  function draw() {
    container.replaceChildren();
    if (!enabled.matches) return;
    const remaining = [...songs];
    for (let i = 0; i < 10 && remaining.length; i++) {
      const [song] = remaining.splice(Math.floor(Math.random() * remaining.length), 1);
      const img = thumbnail(song, true);
      img.loading = 'eager';
      img.style.setProperty('--delay', (-i * 4.6) + 's');
      img.style.setProperty('--factor', .3 + Math.random() * .4);
      container.append(img);
    }
  }
  enabled.addEventListener('change', draw);
  return list => { songs = list; draw(); };
}
