// مشغّل المؤثرات الصوتية الحقيقية (.mp3) مع تحكم بمستوى الصوت وكتمه
window.GamesAudio = (function () {
  var muted = false;
  var volume = 0.7;
  try {
    muted = localStorage.getItem('eh_games_muted') === '1';
    var savedVol = parseFloat(localStorage.getItem('eh_games_vol'));
    if (!isNaN(savedVol) && savedVol >= 0 && savedVol <= 1) volume = savedVol;
  } catch (e) {}

  var registry = {
    click:   '/games-hub/assets/shared/sfx/click.mp3',
    coin:    '/games-hub/assets/shared/sfx/coin.mp3',
    build:   '/games-hub/assets/shared/sfx/build.mp3',
    march:   '/games-hub/assets/shared/sfx/march.mp3',
    strike:  '/games-hub/assets/shared/sfx/strike.mp3',
    victory: '/games-hub/assets/shared/sfx/victory.mp3',
    defeat:  '/games-hub/assets/shared/sfx/defeat.mp3'
  };

  var cache = {};

  function play(name) {
    if (muted || volume <= 0 || !registry[name]) return;
    try {
      if (!cache[name]) {
        cache[name] = new Audio(registry[name]);
      }
      var el = cache[name].cloneNode(true);
      el.volume = volume;
      var p = el.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (e) {}
  }

  function isMuted() { return muted; }
  function getVolume() { return volume; }

  function setMuted(val) {
    muted = Boolean(val);
    try { localStorage.setItem('eh_games_muted', muted ? '1' : '0'); } catch (e) {}
    return muted;
  }

  function setVolume(val) {
    volume = Math.max(0, Math.min(1, Number(val) || 0));
    try { localStorage.setItem('eh_games_vol', String(volume)); } catch (e) {}
    return volume;
  }

  function toggleMute() { return setMuted(!muted); }

  return {
    play: play,
    isMuted: isMuted,
    setMuted: setMuted,
    toggleMute: toggleMute,
    getVolume: getVolume,
    setVolume: setVolume
  };
})();
