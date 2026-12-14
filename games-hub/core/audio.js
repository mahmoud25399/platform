// مشغّل المؤثرات الصوتية الحقيقية (.mp3) بدون أي أصوات اصطناعية
window.GamesAudio = (function () {
  var muted = false;
  try { muted = localStorage.getItem('eh_games_muted') === '1'; } catch (e) {}

  var registry = {
    click:   '../../assets/shared/sfx/click.mp3',
    coin:    '../../assets/shared/sfx/coin.mp3',
    build:   '../../assets/shared/sfx/build.mp3',
    march:   '../../assets/shared/sfx/march.mp3',
    strike:  '../../assets/shared/sfx/strike.mp3',
    victory: '../../assets/shared/sfx/victory.mp3',
    defeat:  '../../assets/shared/sfx/defeat.mp3'
  };

  var cache = {};

  function play(name) {
    if (muted || !registry[name]) return;
    try {
      if (!cache[name]) {
        cache[name] = new Audio(registry[name]);
        cache[name].volume = 0.65;
      }
      var el = cache[name].cloneNode(true);
      el.volume = 0.65;
      var p = el.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (e) {}
  }

  function isMuted() { return muted; }

  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem('eh_games_muted', muted ? '1' : '0'); } catch (e) {}
    return muted;
  }

  return { play: play, isMuted: isMuted, toggleMute: toggleMute };
})();
