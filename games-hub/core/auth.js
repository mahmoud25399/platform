// قراءة بيانات الطالب تلقائياً من جلسة المنصة أو التطبيق (URL أو localStorage)
window.GamesAuth = (function () {
  function getStudentSession() {
    var params = new URLSearchParams(window.location.search);
    var urlCode  = params.get('code') || params.get('studentCode');
    var urlName  = params.get('name') || params.get('studentName');
    var urlGrade = params.get('grade');
    var urlGroup = params.get('group') || '';

    if (urlCode && urlName) {
      var fromUrl = {
        code: String(urlCode).trim(),
        name: String(urlName).trim(),
        grade: String(urlGrade || 'الأول الإعدادي').trim(),
        group: String(urlGroup).trim(),
        isDemo: false
      };
      try { localStorage.setItem('eh_games_student', JSON.stringify(fromUrl)); } catch (e) {}
      return fromUrl;
    }

    // محاولة القراءة من جلسة student.html / app.html إن وجدت على نفس الدومين
    var keys = ['eh_games_student', 'studentSession', 'elhelihey_student', 'currentStudent'];
    for (var i = 0; i < keys.length; i++) {
      try {
        var raw = localStorage.getItem(keys[i]);
        if (!raw) continue;
        var parsed = JSON.parse(raw);
        if (parsed && (parsed.code || parsed.studentCode) && (parsed.name || parsed.studentName)) {
          return {
            code: String(parsed.code || parsed.studentCode).trim(),
            name: String(parsed.name || parsed.studentName).trim(),
            grade: String(parsed.grade || parsed.class || 'الأول الإعدادي').trim(),
            group: String(parsed.group || '').trim(),
            isDemo: false
          };
        }
      } catch (e) {}
    }

    // وضع التجربة المحلية
    var demoGrade = 'الأول الإعدادي';
    try { demoGrade = localStorage.getItem('eh_demo_grade') || demoGrade; } catch (e) {}
    return {
      code: 'DEMO_101',
      name: 'القائد محمود',
      grade: demoGrade,
      group: 'مجموعة (1)',
      isDemo: true
    };
  }

  function setDemoGrade(grade) {
    try { localStorage.setItem('eh_demo_grade', grade); } catch (e) {}
  }

  return {
    getStudentSession: getStudentSession,
    setDemoGrade: setDemoGrade
  };
})();
