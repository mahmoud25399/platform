// محرك التحديات اللغوية المفلتر تلقائياً حسب صف الطالب مع إعادة ذكية للأخطاء
window.GamesQuestions = (function () {
  var bank = [];
  var missedQueue = [];
  var usedIds = {};

  async function init(grade, seedFallback) {
    bank = [];
    // 1. محاولة التحميل من Supabase إن كان مفعّلاً
    if (window.GamesAPI && window.GamesAPI.isSupabaseReady()) {
      try {
        var rows = await window.GamesAPI.fetchQuestionsByGrade(grade);
        if (rows && rows.length) {
          bank = rows.map(function (r, idx) {
            return {
              id: r.id || ('sb_' + idx),
              grade: r.grade,
              branch: r.branch || 'نحو',
              lesson: r.lesson || '',
              question_text: r.question_text,
              options: Array.isArray(r.options_json) ? r.options_json : JSON.parse(r.options_json || '[]'),
              correct_index: Number(r.correct_index)
            };
          });
        }
      } catch (e) {}
    }

    // 2. التحميل من ملف البذور المحلي data/questions_seed.json
    if (!bank.length) {
      var all = seedFallback || null;
      if (!all) {
        try {
          var res = await fetch('/games-hub/data/questions_seed.json');
          if (res.ok) all = await res.json();
        } catch (e) {}
      }
      if (Array.isArray(all)) {
        var filtered = all.filter(function (q) { return q.grade === grade; });
        var source = filtered.length ? filtered : all;
        bank = source.map(function (q, i) {
          return Object.assign({ id: 'seed_' + grade + '_' + i }, q);
        });
      }
    }
    usedIds = {};
    missedQueue = [];
    return bank.length;
  }

  function next(preferredBranch) {
    if (missedQueue.length && Math.random() < 0.45) {
      return missedQueue.shift();
    }
    var pool = bank;
    if (preferredBranch) {
      var byBranch = bank.filter(function (q) { return q.branch === preferredBranch; });
      if (byBranch.length) pool = byBranch;
    }
    var unused = pool.filter(function (q) { return !usedIds[q.id]; });
    if (!unused.length) {
      usedIds = {};
      unused = pool;
    }
    var pick = unused[Math.floor(Math.random() * unused.length)] || bank[0];
    if (pick) usedIds[pick.id] = true;
    return pick;
  }

  function recordResult(question, isCorrect) {
    if (!isCorrect && question) {
      missedQueue.push(question);
    }
  }

  return { init: init, next: next, recordResult: recordResult };
})();
