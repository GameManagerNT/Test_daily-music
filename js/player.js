export function youtubeUrl(song) {
  return 'https://www.youtube.com/watch?v=' + song.id;
}

export function thumbnail(song, small = false) {
  const image = new Image();
  image.alt = small ? '' : song.title + ' 封面';
  if (small) image.loading = 'lazy';
  image.onerror = () => image.remove();
  image.src = 'https://i.ytimg.com/vi/' + song.id + (small ? '/default.jpg' : '/hqdefault.jpg');
  return image;
}
