// ============================================================================
// ممالك الفصحى — المحرك الرئيسي للعبة (واجهة ألعاب حقيقية + أحداث نظيفة 100%)
// ============================================================================
(function () {
  var state = {
    session: null,
    db: null,
    activeMap: 'city', // 'city' | 'world'
    showLabels: true,
    battle: null,
    studyQ: null
  };

  var BUILDINGS = {
    castle:   { key: 'castle_lvl',   name: 'القلعة الرئيسية',  icon: 'fa-chess-rook',    x: 42, y: 24, desc: 'قلب المدينة وحصنها المنيع — تطويرها يرفع الدفاع وعائد الدهب.',          costGold: 140, costIron: 90 },
    farm:     { key: 'farm_lvl',     name: 'مزارع القمح',      icon: 'fa-seedling',      x: 72, y: 36, desc: 'تنتج الغذاء باستمرار لتغذية الشعب وتدريب الجنود.',                      costGold: 90,  costIron: 40 },
    school:   { key: 'school_lvl',   name: 'المدرسة والمكتبة', icon: 'fa-book-open',     x: 19, y: 45, desc: 'ترفع «مستوى العلم» فتضاعف سرعة الإنتاج وقوة جيشك في المعارك!',          costGold: 120, costIron: 60 },
    market:   { key: 'market_lvl',   name: 'السوق والقوافل',   icon: 'fa-store',         x: 50, y: 60, desc: 'بوابة التجارة مع الممالك الأخرى وزيادة عائد الدهب اليومي.',             costGold: 100, costIron: 50 },
    forge:    { key: 'forge_lvl',    name: 'الورشة والحدّاد',  icon: 'fa-hammer',        x: 20, y: 74, desc: 'تنتج الحديد والأسلحة وتقوّي أسوار المدينة ضد الهجمات.',                  costGold: 110, costIron: 55 },
    barracks: { key: 'barracks_lvl', name: 'الثكنة والمعسكر',  icon: 'fa-shield-halved', x: 77, y: 74, desc: 'لتدريب الرماة والفرسان والمنجنيق استعداداً للغزو والدفاع.',               costGold: 120, costIron: 80 }
  };

  var RES_LABELS = { gold: 'دهب', food: 'غذاء', iron: 'حديد', science: 'علم' };

  function $(id) { return document.getElementById(id); }

  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, 3000);
  }

  function calcArmyPower(p) {
    var base = (p.archers * 3) + (p.knights * 5) + (p.catapults * 14);
    var sciBonus = 1 + ((p.science_level - 1) * 0.15);
    return Math.round(base * sciBonus);
  }

  function calcHourlyProd(p, territories) {
    var owned = (territories || []).filter(function (t) { return t.owner_code === p.student_code; });
    var sciMult = 1 + ((p.science_level - 1) * 0.12);
    var gold = Math.round((40 + p.market_lvl * 30 + p.castle_lvl * 15) * sciMult);
    var food = Math.round((45 + p.farm_lvl * 38) * sciMult);
    var iron = Math.round((30 + p.forge_lvl * 32) * sciMult);
    owned.forEach(function (t) {
      if (t.bonus_type === 'gold') gold += t.bonus_value;
      if (t.bonus_type === 'food') food += t.bonus_value;
      if (t.bonus_type === 'iron') iron += t.bonus_value;
    });
    return { gold: gold, food: food, iron: iron, ownedCount: owned.length };
  }

  async function init() {
    state.session = window.GamesAuth.getStudentSession();
    try { state.showLabels = localStorage.getItem('eh_games_labels') !== '0'; } catch (e) {}
    await window.GamesQuestions.init(state.session.grade, window.__EMBEDDED_QUESTIONS_SEED__ || null);
    state.db = await window.GamesAPI.loadWorld(state.session);
    bindGlobalEvents();
    renderAll();
  }

  function bindGlobalEvents() {
    // Dock buttons
    document.querySelectorAll('.dock-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.GamesAudio.play('click');
        var act = btn.getAttribute('data-dock');
        if (act === 'city' || act === 'world') {
          switchMap(act);
        } else if (act === 'alliances') {
          openAlliancesModal();
        } else if (act === 'market') {
          openMarketModal();
        } else if (act === 'army') {
          openBuildingModal('barracks');
        }
      });
    });

    $('playerBadge').addEventListener('click', function () {
      window.GamesAudio.play('click');
      openProfileModal();
    });

    $('btnSettings').addEventListener('click', function () {
      window.GamesAudio.play('click');
      openSettingsModal();
    });

    $('btnCollect').addEventListener('click', collectProduction);
    $('modalClose').addEventListener('click', closeModal);
    $('modalBackdrop').addEventListener('click', function (e) {
      if (e.target === $('modalBackdrop') && !state.battle) closeModal();
    });

    // Clean Event Delegation for ALL buttons inside modals (100% immune to quote-escaping bugs!)
    $('modalBody').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      if (action === 'upgrade') {
        handleUpgrade(btn.getAttribute('data-bid'), Number(btn.getAttribute('data-gold')), Number(btn.getAttribute('data-iron')));
      } else if (action === 'train') {
        handleTrain(btn.getAttribute('data-unit'), Number(btn.getAttribute('data-qty')), Number(btn.getAttribute('data-c1')), Number(btn.getAttribute('data-c2')));
      } else if (action === 'study') {
        openStudyChallenge();
      } else if (action === 'study-ans') {
        handleStudyAnswer(Number(btn.getAttribute('data-idx')), btn);
      } else if (action === 'battle-start') {
        startBattle(btn.getAttribute('data-tid'), btn.getAttribute('data-war') === '1');
      } else if (action === 'battle-ans') {
        answerBattle(Number(btn.getAttribute('data-idx')));
      } else if (action === 'create-alliance') {
        handleCreateAlliance();
      } else if (action === 'join-alliance') {
        handleJoinAlliance(btn.getAttribute('data-aid'));
      } else if (action === 'alliance-cmd') {
        handleSendCommand(btn.getAttribute('data-cmd'));
      } else if (action === 'alliance-war') {
        handleAllianceWar(btn.getAttribute('data-aid'));
      } else if (action === 'accept-trade') {
        handleAcceptTrade(btn.getAttribute('data-trid'));
      } else if (action === 'post-trade') {
        handlePostTrade();
      } else if (action === 'toggle-mute') {
        var m = window.GamesAudio.toggleMute();
        toast(m ? 'تم كتم الصوت' : 'تم تشغيل الصوت');
        openSettingsModal();
      } else if (action === 'toggle-labels') {
        state.showLabels = !state.showLabels;
        try { localStorage.setItem('eh_games_labels', state.showLabels ? '1' : '0'); } catch (ex) {}
        renderAll();
        openSettingsModal();
      } else if (action === 'close-modal') {
        closeModal();
      }
    });

    $('modalBody').addEventListener('change', async function (e) {
      if (e.target.id === 'settingsVolume') {
        window.GamesAudio.setVolume(Number(e.target.value) / 100);
        window.GamesAudio.play('click');
      } else if (e.target.id === 'settingsGrade') {
        var g = e.target.value;
        state.session.grade = g;
        state.db.player.grade = g;
        window.GamesAuth.setDemoGrade(g);
        await window.GamesQuestions.init(g, window.__EMBEDDED_QUESTIONS_SEED__ || null);
        await window.GamesAPI.savePlayer(state.db);
        toast('تم تحويل التحديات لمنهج: ' + g);
        renderAll();
      }
    });
  }

  function switchMap(mapName) {
    state.activeMap = mapName;
    $('layer-city').classList.toggle('active', mapName === 'city');
    $('layer-world').classList.toggle('active', mapName === 'world');
    $('btnCollect').style.display = (mapName === 'city') ? 'flex' : 'none';
    document.querySelectorAll('.dock-btn').forEach(function (b) {
      var d = b.getAttribute('data-dock');
      b.classList.toggle('active', d === mapName);
    });
    renderAll();
  }

  function renderAll() {
    var p = state.db.player;
    $('hudCityName').textContent = p.city_name;
    $('hudPlayerMeta').textContent = p.grade + ' • قوة ' + calcArmyPower(p);
    $('resGold').textContent = p.gold;
    $('resFood').textContent = p.food;
    $('resIron').textContent = p.iron;
    $('resSci').textContent  = p.science_level;

    $('layer-city').classList.toggle('hide-labels', !state.showLabels);

    renderCityPins(p);
    renderWorldPins(p);
  }

  function renderCityPins(p) {
    var host = $('cityPinsHost');
    host.innerHTML = '';
    Object.keys(BUILDINGS).forEach(function (bId) {
      var b = BUILDINGS[bId];
      var lvl = p[b.key] || 1;
      var pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'map-pin';
      pin.style.left = b.x + '%';
      pin.style.top  = b.y + '%';
      pin.innerHTML =
        '<div class="map-pin-head"><i class="fas ' + b.icon + '"></i><span>' + b.name + '</span></div>' +
        '<div class="map-pin-lvl">مستوى ' + lvl + '</div>';
      pin.addEventListener('click', function () {
        window.GamesAudio.play('click');
        openBuildingModal(bId);
      });
      host.appendChild(pin);
    });
  }

  function renderWorldPins(p) {
    var host = $('worldPinsHost');
    host.innerHTML = '';
    state.db.territories.forEach(function (t) {
      var isMine = t.owner_code === p.student_code;
      var isNeutral = !t.owner_code;
      var cls = 'terr-pin ' + (isMine ? 'terr-mine' : (isNeutral ? 'terr-neutral' : 'terr-rival'));
      if (t.region_type === 'citadel') cls += ' terr-citadel';
      var shielded = t.shield_until && new Date(t.shield_until).getTime() > Date.now();

      var pin = document.createElement('button');
      pin.type = 'button';
      pin.className = cls;
      pin.style.left = t.pos_x + '%';
      pin.style.top  = t.pos_y + '%';
      pin.innerHTML =
        '<div class="terr-name">' + (shielded ? '<i class="fas fa-shield"></i> ' : '') + t.name + '</div>' +
        '<div class="terr-meta">' + (isMine ? 'تابعة لك' : t.owner_name) + ' • دفاع ' + t.defense_power + '</div>';
      pin.addEventListener('click', function () {
        window.GamesAudio.play('click');
        openTerritoryModal(t);
      });
      host.appendChild(pin);
    });
  }

  function openModal(titleHtml, bodyHtml, wide) {
    $('modalTitle').innerHTML = titleHtml;
    $('modalBody').innerHTML = bodyHtml;
    $('modalCard').classList.toggle('wide', Boolean(wide));
    $('modalBackdrop').classList.add('open');
  }

  function closeModal() {
    state.battle = null;
    $('modalBackdrop').classList.remove('open');
  }

  // ==================== MODALS ====================
  function openProfileModal() {
    var p = state.db.player;
    var prod = calcHourlyProd(p, state.db.territories);
    openModal(
      '<i class="fas fa-crown"></i> بطاقة المملكة — ' + p.city_name,
      '<div class="list-stack">' +
        '<div class="item-row"><span>القائد</span><strong>' + p.student_name + ' (' + p.grade + ')</strong></div>' +
        '<div class="item-row"><span>قوة الجيش الإجمالية</span><span class="badge-tag">' + calcArmyPower(p) + '</span></div>' +
        '<div class="item-row"><span>تشكيلة الجيش</span><strong>' + p.archers + ' رامٍ • ' + p.knights + ' فارس • ' + p.catapults + ' منجنيق</strong></div>' +
        '<div class="item-row"><span>الأراضي المحتلة</span><span class="badge-tag badge-amber">' + prod.ownedCount + ' / ' + state.db.territories.length + '</span></div>' +
        '<div class="item-row"><span>إنتاج المدينة بالساعة</span><strong>+' + prod.gold + ' دهب • +' + prod.food + ' غذاء • +' + prod.iron + ' حديد</strong></div>' +
        '<div class="item-row"><span>الكؤوس</span><span class="badge-tag badge-amber"><i class="fas fa-trophy"></i> ' + (p.trophies || 0) + '</span></div>' +
      '</div>',
      false
    );
  }

  function openSettingsModal() {
    var isMuted = window.GamesAudio.isMuted();
    var volPct = Math.round(window.GamesAudio.getVolume() * 100);

    openModal(
      '<i class="fas fa-gear"></i> الإعدادات',
      '<div class="list-stack">' +
        '<div class="setting-row">' +
          '<div><div class="setting-label"><i class="fas fa-volume-high"></i> المؤثرات الصوتية</div><div class="setting-sub">تشغيل أو كتم أصوات اللعبة</div></div>' +
          '<button type="button" class="btn ' + (isMuted ? 'btn-danger' : 'btn-primary') + '" data-action="toggle-mute">' + (isMuted ? 'مكتوم' : 'مفعّل') + '</button>' +
        '</div>' +
        '<div class="setting-row">' +
          '<div><div class="setting-label">مستوى الصوت (' + volPct + '%)</div><div class="setting-sub">درجة ارتفاع المؤثرات الصوتية</div></div>' +
          '<input type="range" id="settingsVolume" class="range-slider" min="0" max="100" value="' + volPct + '" />' +
        '</div>' +
        '<div class="setting-row">' +
          '<div><div class="setting-label"><i class="fas fa-tags"></i> أسماء المباني</div><div class="setting-sub">إظهار اللافتات على الخريطة أو الأيقونات فقط</div></div>' +
          '<button type="button" class="btn ' + (state.showLabels ? 'btn-primary' : 'btn-outline') + '" data-action="toggle-labels">' + (state.showLabels ? 'ظاهرة' : 'مخفية') + '</button>' +
        '</div>' +
      '</div>',
      false
    );
  }

  function openBuildingModal(bId) {
    var b = BUILDINGS[bId];
    var p = state.db.player;
    var lvl = p[b.key] || 1;
    var costG = Math.round(b.costGold * Math.pow(1.45, lvl - 1));
    var costI = Math.round(b.costIron * Math.pow(1.45, lvl - 1));

    var extra = '';
    if (bId === 'barracks') {
      extra =
        '<div style="margin-top:14px;border-top:2px solid #FEF3C7;padding-top:12px;">' +
          '<h4 style="font-size:0.95rem;font-weight:900;color:#14532D;margin-bottom:8px;"><i class="fas fa-users"></i> تدريب الجنود</h4>' +
          '<div class="list-stack">' +
            '<div class="item-row"><div><strong>+5 رماة سهام</strong> <span class="badge-tag">الإملاء</span><div style="font-size:0.75rem;color:#57534E;">الحالي: ' + p.archers + ' • 50 غذاء + 25 حديد</div></div><button type="button" class="btn btn-primary" data-action="train" data-unit="archers" data-qty="5" data-c1="50" data-c2="25">تدريب</button></div>' +
            '<div class="item-row"><div><strong>+4 فرسان</strong> <span class="badge-tag">النحو</span><div style="font-size:0.75rem;color:#57534E;">الحالي: ' + p.knights + ' • 70 غذاء + 45 حديد</div></div><button type="button" class="btn btn-primary" data-action="train" data-unit="knights" data-qty="4" data-c1="70" data-c2="45">تدريب</button></div>' +
            '<div class="item-row"><div><strong>+1 منجنيق</strong> <span class="badge-tag badge-amber">التصويب</span><div style="font-size:0.75rem;color:#57534E;">الحالي: ' + p.catapults + ' • 80 دهب + 90 حديد</div></div><button type="button" class="btn btn-gold" data-action="train" data-unit="catapults" data-qty="1" data-c1="80" data-c2="90">صناعة</button></div>' +
          '</div>' +
        '</div>';
    } else if (bId === 'school') {
      extra =
        '<div style="margin-top:12px;background:#F0FDF4;border:1.5px solid #86EFAC;border-radius:12px;padding:12px;">' +
          '<div style="font-weight:900;color:#14532D;margin-bottom:5px;"><i class="fas fa-graduation-cap"></i> جلسة علم سريعة (منهج ' + p.grade + ')</div>' +
          '<p style="font-size:0.8rem;color:#57534E;margin-bottom:8px;">حل تحدياً لغوياً بهدوء واكسب +60 دهب لخزينة مدينتك!</p>' +
          '<button type="button" class="btn btn-primary" data-action="study"><i class="fas fa-book"></i> ابدأ تحدي العلم</button>' +
        '</div>';
    }

    openModal(
      '<i class="fas ' + b.icon + '"></i> ' + b.name + ' (مستوى ' + lvl + ')',
      '<p style="font-size:0.88rem;color:#44403C;font-weight:700;margin-bottom:12px;">' + b.desc + '</p>' +
      '<div class="item-row">' +
        '<div><strong>التطوير للمستوى ' + (lvl + 1) + '</strong><div style="font-size:0.78rem;color:#78350F;">التكلفة: ' + costG + ' دهب + ' + costI + ' حديد</div></div>' +
        '<button type="button" class="btn btn-gold" data-action="upgrade" data-bid="' + bId + '" data-gold="' + costG + '" data-iron="' + costI + '"><i class="fas fa-arrow-up"></i> تطوير الآن</button>' +
      '</div>' + extra,
      false
    );
  }

  function openTerritoryModal(t) {
    var p = state.db.player;
    var isMine = t.owner_code === p.student_code;
    var myPower = calcArmyPower(p);
    var shielded = t.shield_until && new Date(t.shield_until).getTime() > Date.now();

    openModal(
      '<i class="fas fa-map-location-dot"></i> ' + t.name,
      '<div class="list-stack" style="margin-bottom:14px;">' +
        '<div class="item-row"><span>المالك الحالي</span><strong>' + (isMine ? 'مدينتك' : t.owner_name) + '</strong></div>' +
        '<div class="item-row"><span>قوة الدفاع</span><span class="badge-tag badge-red">' + t.defense_power + '</span></div>' +
        '<div class="item-row"><span>قوة جيشك</span><span class="badge-tag">' + myPower + '</span></div>' +
        '<div class="item-row"><span>عائد الأرض بالساعة</span><span class="badge-tag badge-amber">+' + t.bonus_value + ' ' + RES_LABELS[t.bonus_type] + '</span></div>' +
      '</div>' +
      (isMine
        ? '<p style="font-weight:800;color:#14532D;text-align:center;">هذه الأرض تحت سيطرة مدينتك وتزيد إنتاجك كل ساعة!</p>'
        : (shielded
            ? '<p style="font-weight:800;color:#92400E;text-align:center;">هذه الأرض محمية بدرع سلام حالياً.</p>'
            : '<button type="button" class="btn btn-danger" style="width:100%;padding:11px;" data-action="battle-start" data-tid="' + t.id + '" data-war="0"><i class="fas fa-swords"></i> شنّ هجوم واحتلال الأرض (3 جولات)</button>')),
      false
    );
  }

  function openAlliancesModal() {
    var p = state.db.player;
    var myAlliance = state.db.alliances.find(function (a) { return a.id === p.alliance_id; });
    var topHtml = '';
    if (myAlliance) {
      var members = myAlliance.members || [p.student_name];
      topHtml =
        '<div class="item-row" style="margin-bottom:10px;">' +
          '<div><div style="font-size:1rem;font-weight:900;color:#14532D;"><i class="fas fa-flag"></i> تحالف ' + myAlliance.name + '</div>' +
          '<div style="font-size:0.78rem;color:#57534E;">الأعضاء (' + members.length + '/3): ' + members.join(' • ') + '</div></div>' +
          '<span class="badge-tag badge-amber"><i class="fas fa-trophy"></i> ' + (myAlliance.trophies || 0) + '</span>' +
        '</div>' +
        '<div style="background:#F0FDF4;border:1px solid #86EFAC;border-radius:10px;padding:9px 12px;margin-bottom:10px;font-size:0.82rem;font-weight:800;color:#14532D;">' +
          '<i class="fas fa-bullhorn"></i> آخر أمر: ' + (myAlliance.last_command || 'استعدوا للمعركة!') +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">' +
          '<button type="button" class="btn btn-primary" data-action="alliance-cmd" data-cmd="أحتاج تعزيزات عاجلة!">أحتاج تعزيزات!</button>' +
          '<button type="button" class="btn btn-gold" data-action="alliance-cmd" data-cmd="لنهجم معاً على القلعة الذهبية!">لنهجم معاً!</button>' +
          '<button type="button" class="btn btn-outline" data-action="alliance-cmd" data-cmd="أحسنتم يا أبطال الفصحى!">أحسنتم!</button>' +
        '</div>';
    } else {
      topHtml =
        '<div style="margin-bottom:14px;">' +
          '<p style="font-size:0.84rem;color:#57534E;margin-bottom:8px;font-weight:700;">أسّس تحالفاً من 2 إلى 3 طلاب (من أي صف أو مجموعة) بتكلفة 100 دهب:</p>' +
          '<div class="form-grid">' +
            '<input id="newAllianceName" class="form-input" placeholder="اسم التحالف (مثال: أسود الضاد)" />' +
            '<button type="button" class="btn btn-primary" data-action="create-alliance"><i class="fas fa-plus"></i> تأسيس تحالف</button>' +
          '</div>' +
        '</div>';
    }

    var listHtml = state.db.alliances.map(function (a) {
      var isMine = a.id === p.alliance_id;
      var count = (a.members && a.members.length) || 2;
      var canJoin = !p.alliance_id && count < 3;
      return '<div class="item-row">' +
        '<div><div style="font-weight:900;"><i class="fas fa-shield-halved" style="color:' + (a.banner_color || '#14532D') + '"></i> ' + a.name + '</div>' +
        '<div style="font-size:0.75rem;color:#57534E;">الأعضاء: ' + count + '/3 • الكؤوس: ' + (a.trophies || 0) + '</div></div>' +
        '<div style="display:flex;gap:6px;">' +
          (canJoin ? '<button type="button" class="btn btn-outline" data-action="join-alliance" data-aid="' + a.id + '">انضمام</button>' : '') +
          (!isMine ? '<button type="button" class="btn btn-danger" data-action="alliance-war" data-aid="' + a.id + '"><i class="fas fa-fire"></i> إعلان حرب</button>' : '<span class="badge-tag">تحالفك</span>') +
        '</div>' +
      '</div>';
    }).join('');

    openModal(
      '<i class="fas fa-people-group"></i> التحالفات وحروب الممالك (2–3 طلاب)',
      topHtml + '<h4 style="font-size:0.9rem;font-weight:900;color:#92400E;margin-bottom:8px;">التحالفات المنافسة</h4><div class="list-stack">' + listHtml + '</div>',
      true
    );
  }

  function openMarketModal() {
    var p = state.db.player;
    var tradesHtml = state.db.trades.length ? state.db.trades.map(function (tr) {
      var isOwn = tr.seller_code === p.student_code;
      return '<div class="item-row">' +
        '<div><strong>' + tr.seller_name + '</strong> يعرض <span class="badge-tag">' + tr.offer_amount + ' ' + RES_LABELS[tr.offer_resource] + '</span> مقابل <span class="badge-tag badge-amber">' + tr.want_amount + ' ' + RES_LABELS[tr.want_resource] + '</span></div>' +
        (isOwn ? '<span class="badge-tag">عرضك</span>' : '<button type="button" class="btn btn-primary" data-action="accept-trade" data-trid="' + tr.id + '"><i class="fas fa-handshake"></i> إتمام</button>') +
      '</div>';
    }).join('') : '<p style="font-size:0.84rem;color:#57534E;">لا توجد قوافل مفتوحة حالياً.</p>';

    openModal(
      '<i class="fas fa-scale-balanced"></i> سوق التجارة والقوافل',
      '<div style="margin-bottom:14px;">' +
        '<div class="form-grid">' +
          '<select id="tradeOfferRes" class="form-input"><option value="food">أعرض: غذاء</option><option value="iron">أعرض: حديد</option><option value="gold">أعرض: دهب</option></select>' +
          '<input id="tradeOfferAmt" type="number" class="form-input" value="80" min="10" />' +
        '</div>' +
        '<div class="form-grid">' +
          '<select id="tradeWantRes" class="form-input"><option value="iron">أطلب: حديد</option><option value="gold">أطلب: دهب</option><option value="food">أطلب: غذاء</option></select>' +
          '<input id="tradeWantAmt" type="number" class="form-input" value="60" min="10" />' +
        '</div>' +
        '<button type="button" class="btn btn-gold" style="width:100%;" data-action="post-trade"><i class="fas fa-paper-plane"></i> نشر القافلة في السوق</button>' +
      '</div>' +
      '<h4 style="font-size:0.9rem;font-weight:900;color:#14532D;margin-bottom:8px;">عروض الممالك المفتوحة</h4>' +
      '<div class="list-stack">' + tradesHtml + '</div>',
      true
    );
  }

  // ==================== ACTIONS ====================
  async function collectProduction() {
    var p = state.db.player;
    var prod = calcHourlyProd(p, state.db.territories);
    var last = new Date(p.last_collect_at || Date.now()).getTime();
    var mins = Math.max(15, Math.min(240, Math.round((Date.now() - last) / 60000)));
    var factor = mins / 60;
    var g = Math.max(25, Math.round(prod.gold * factor));
    var f = Math.max(25, Math.round(prod.food * factor));
    var i = Math.max(20, Math.round(prod.iron * factor));

    p.gold += g; p.food += f; p.iron += i;
    p.last_collect_at = new Date().toISOString();
    await window.GamesAPI.savePlayer(state.db);
    window.GamesAudio.play('coin');
    toast('تم جمع الإنتاج: +' + g + ' دهب • +' + f + ' غذاء • +' + i + ' حديد');
    renderAll();
  }

  async function handleUpgrade(bId, costG, costI) {
    var b = BUILDINGS[bId];
    var p = state.db.player;
    if (!b) return;
    if (p.gold < costG || p.iron < costI) {
      toast('الموارد غير كافية — اجمع الإنتاج أو تاجر في السوق!');
      return;
    }
    p.gold -= costG;
    p.iron -= costI;
    p[b.key] = (p[b.key] || 1) + 1;
    if (bId === 'school') p.science_level = (p.science_level || 1) + 1;
    await window.GamesAPI.savePlayer(state.db);
    window.GamesAudio.play('build');
    toast('تم تطوير ' + b.name + ' إلى المستوى ' + p[b.key] + '!');
    openBuildingModal(bId);
    renderAll();
  }

  async function handleTrain(type, qty, cost1, cost2) {
    var p = state.db.player;
    if (type === 'catapults') {
      if (p.gold < cost1 || p.iron < cost2) return toast('الدهب أو الحديد غير كافٍ');
      p.gold -= cost1; p.iron -= cost2;
    } else {
      if (p.food < cost1 || p.iron < cost2) return toast('الغذاء أو الحديد غير كافٍ');
      p.food -= cost1; p.iron -= cost2;
    }
    p[type] = (p[type] || 0) + qty;
    await window.GamesAPI.savePlayer(state.db);
    window.GamesAudio.play('build');
    toast('انضم +' + qty + ' مقاتل جديد إلى جيشك!');
    openBuildingModal('barracks');
    renderAll();
  }

  function openStudyChallenge() {
    var q = window.GamesQuestions.next();
    state.studyQ = q;
    openModal(
      '<i class="fas fa-book-open"></i> جلسة علم في المدرسة',
      '<div class="question-box">' +
        '<div class="q-meta"><span>فرع: ' + (q.branch || 'نحو') + '</span><span>' + state.db.player.grade + '</span></div>' +
        '<div class="q-text">' + q.question_text + '</div>' +
        '<div class="q-options">' +
          q.options.map(function (opt, idx) {
            return '<button type="button" class="q-opt" data-action="study-ans" data-idx="' + idx + '">' + opt + '</button>';
          }).join('') +
        '</div>' +
      '</div>',
      false
    );
  }

  async function handleStudyAnswer(idx, btn) {
    if (!state.studyQ) return;
    if (idx === state.studyQ.correct_index) {
      btn.classList.add('correct');
      state.db.player.gold += 60;
      state.db.player.xp = (state.db.player.xp || 0) + 25;
      await window.GamesAPI.savePlayer(state.db);
      window.GamesAudio.play('coin');
      toast('إجابة ممتازة! +60 دهب لخزينة مدينتك');
      setTimeout(function () { closeModal(); renderAll(); }, 700);
    } else {
      btn.classList.add('wrong');
      toast('حاول مرة أخرى بهدوء!');
    }
  }

  async function handleCreateAlliance() {
    var nameEl = $('newAllianceName');
    var name = nameEl ? nameEl.value.trim() : '';
    if (!name) return toast('اكتب اسماً لتحالفك أولاً');
    if (state.db.player.gold < 100) return toast('تأسيس التحالف يحتاج 100 دهب');
    state.db.player.gold -= 100;
    await window.GamesAPI.createAlliance(state.db, { name: name, emblem: 'shield' });
    await window.GamesAPI.savePlayer(state.db);
    window.GamesAudio.play('victory');
    toast('تم تأسيس تحالف «' + name + '» بنجاح!');
    openAlliancesModal();
    renderAll();
  }

  async function handleJoinAlliance(aId) {
    var a = state.db.alliances.find(function (x) { return x.id === aId; });
    if (!a) return;
    a.members = a.members || [];
    if (a.members.length >= 3) return toast('التحالف مكتمل (الحد الأقصى 3 طلاب)');
    a.members.push(state.db.player.student_name + ' (' + state.db.player.grade + ')');
    state.db.player.alliance_id = a.id;
    await window.GamesAPI.savePlayer(state.db);
    window.GamesAudio.play('victory');
    toast('انضممت إلى تحالف ' + a.name + '!');
    openAlliancesModal();
    renderAll();
  }

  async function handleSendCommand(cmd) {
    var a = state.db.alliances.find(function (x) { return x.id === state.db.player.alliance_id; });
    if (!a) return;
    a.last_command = cmd;
    await window.GamesAPI.savePlayer(state.db);
    window.GamesAudio.play('click');
    toast('تم إرسال الأمر لأعضاء تحالفك!');
    openAlliancesModal();
  }

  function handleAllianceWar(rivalAllianceId) {
    var target = state.db.territories.find(function (t) { return t.alliance_id === rivalAllianceId; }) || state.db.territories[0];
    startBattle(target.id, true);
  }

  async function handleAcceptTrade(tradeId) {
    var tr = state.db.trades.find(function (t) { return t.id === tradeId; });
    if (!tr) return;
    var p = state.db.player;
    if ((p[tr.want_resource] || 0) < tr.want_amount) return toast('لا تملك ما يكفي من ' + RES_LABELS[tr.want_resource]);
    p[tr.want_resource] -= tr.want_amount;
    p[tr.offer_resource] += tr.offer_amount;
    await window.GamesAPI.completeTrade(state.db, tr.id, p.student_code);
    await window.GamesAPI.savePlayer(state.db);
    window.GamesAudio.play('coin');
    toast('تمت الصفقة! حصلت على +' + tr.offer_amount + ' ' + RES_LABELS[tr.offer_resource]);
    openMarketModal();
    renderAll();
  }

  async function handlePostTrade() {
    var p = state.db.player;
    var offerRes = $('tradeOfferRes').value;
    var offerAmt = Number($('tradeOfferAmt').value) || 0;
    var wantRes  = $('tradeWantRes').value;
    var wantAmt  = Number($('tradeWantAmt').value) || 0;
    if (offerRes === wantRes) return toast('اختر موردين مختلفين');
    if (offerAmt < 10 || wantAmt < 10) return toast('الحد الأدنى 10 وحدات');
    if ((p[offerRes] || 0) < offerAmt) return toast('رصيدك من ' + RES_LABELS[offerRes] + ' غير كافٍ');

    p[offerRes] -= offerAmt;
    await window.GamesAPI.createTrade(state.db, {
      seller_code: p.student_code,
      seller_name: p.city_name,
      offer_resource: offerRes,
      offer_amount: offerAmt,
      want_resource: wantRes,
      want_amount: wantAmt
    });
    await window.GamesAPI.savePlayer(state.db);
    window.GamesAudio.play('coin');
    toast('انطلقت قافلتك التجارية إلى السوق!');
    openMarketModal();
    renderAll();
  }

  // ==================== BATTLE ENGINE ====================
  function startBattle(territoryId, isAllianceWar) {
    var t = state.db.territories.find(function (x) { return x.id === territoryId; }) || state.db.territories[0];
    state.battle = {
      territory: t,
      isAllianceWar: Boolean(isAllianceWar),
      round: 1,
      totalRounds: 3,
      myHp: 100,
      enemyHp: 100,
      hits: 0,
      myPower: calcArmyPower(state.db.player),
      currentQ: null,
      locked: false
    };
    window.GamesAudio.play('march');
    renderBattleModal();
  }

  function renderBattleModal() {
    var b = state.battle;
    if (!b) return;
    var q = window.GamesQuestions.next();
    b.currentQ = q;
    b.locked = false;
    var battleArtSrc = window.__BATTLE_BG_SRC__ || '/games-hub/games/kingdoms/assets/battle_bg.jpg';

    var html =
      '<div class="battle-stage">' +
        '<img class="battle-art" src="' + battleArtSrc + '" alt="ساحة المعركة" />' +
        '<div class="battle-hud">' +
          '<div class="hp-box"><div class="hp-label"><span>' + state.db.player.city_name + '</span><span id="myHpTxt">' + b.myHp + '%</span></div><div class="hp-bar"><div id="myHpFill" class="hp-fill-mine" style="width:' + b.myHp + '%"></div></div></div>' +
          '<div class="hp-box"><div class="hp-label"><span>' + b.territory.name + '</span><span id="enHpTxt">' + b.enemyHp + '%</span></div><div class="hp-bar"><div id="enHpFill" class="hp-fill-enemy" style="width:' + b.enemyHp + '%"></div></div></div>' +
        '</div>' +
        '<div class="battle-fx" id="battleFx"></div>' +
        '<div class="battle-banner" id="battleBanner">الجولة ' + b.round + ' من ' + b.totalRounds + ' • وضع التخطيط الهادئ</div>' +
      '</div>' +
      '<div class="question-box">' +
        '<div class="q-meta"><span><i class="fas fa-chess-knight"></i> أمر القائد (' + (q.branch || 'نحو') + ')</span><span>' + state.db.player.grade + '</span></div>' +
        '<div class="q-text">' + q.question_text + '</div>' +
        '<div class="q-options">' +
          q.options.map(function (opt, idx) {
            return '<button type="button" class="q-opt" id="qOpt_' + idx + '" data-action="battle-ans" data-idx="' + idx + '">' + opt + '</button>';
          }).join('') +
        '</div>' +
      '</div>';

    openModal('<i class="fas fa-swords"></i> ' + (b.isAllianceWar ? 'حرب التحالفات: ' : 'غزو: ') + b.territory.name, html, true);
  }

  async function answerBattle(idx) {
    var b = state.battle;
    if (!b || b.locked) return;
    b.locked = true;
    var isCorrect = idx === b.currentQ.correct_index;
    window.GamesQuestions.recordResult(b.currentQ, isCorrect);

    var clicked = $('qOpt_' + idx);
    var rightEl = $('qOpt_' + b.currentQ.correct_index);
    if (rightEl) rightEl.classList.add('correct');
    if (!isCorrect && clicked) clicked.classList.add('wrong');

    if (isCorrect) {
      b.hits++;
      var dmg = b.myPower >= b.territory.defense_power ? 42 : 34;
      b.enemyHp = Math.max(0, b.enemyHp - dmg);
      window.GamesAudio.play('strike');
      var fx = $('battleFx');
      if (fx) {
        var proj = document.createElement('div');
        proj.className = 'projectile';
        fx.appendChild(proj);
      }
      if ($('battleBanner')) $('battleBanner').textContent = 'هجمة كاسحة! جيشك اخترق دفاعات الخصم!';
    } else {
      b.myHp = Math.max(10, b.myHp - 28);
      if ($('battleBanner')) $('battleBanner').textContent = 'الخصم صدّ الهجمة — ركّز في الجولة التالية!';
    }

    if ($('myHpFill')) $('myHpFill').style.width = b.myHp + '%';
    if ($('myHpTxt'))  $('myHpTxt').textContent = b.myHp + '%';
    if ($('enHpFill')) $('enHpFill').style.width = b.enemyHp + '%';
    if ($('enHpTxt'))  $('enHpTxt').textContent = b.enemyHp + '%';

    setTimeout(async function () {
      if (b.enemyHp <= 0 || b.round >= b.totalRounds) {
        await finishBattle();
      } else {
        b.round++;
        renderBattleModal();
      }
    }, 1050);
  }

  async function finishBattle() {
    var b = state.battle;
    var p = state.db.player;
    var won = (b.enemyHp <= 0) || (b.hits >= 2 && b.myHp >= b.enemyHp);
    var loot = won ? (90 + b.territory.bonus_value) : 20;

    if (won) {
      window.GamesAudio.play('victory');
      p.gold += loot;
      p.trophies = (p.trophies || 0) + (b.isAllianceWar ? 45 : 25);
      p.xp = (p.xp || 0) + 40;
      b.territory.owner_code = p.student_code;
      b.territory.owner_name = p.city_name + ' (' + p.grade + ')';
      b.territory.alliance_id = p.alliance_id;
      b.territory.defense_power = Math.max(b.territory.defense_power, Math.round(calcArmyPower(p) * 0.9));
      b.territory.shield_until = new Date(Date.now() + 12 * 3600000).toISOString();
      await window.GamesAPI.saveTerritory(state.db, b.territory);
    } else {
      window.GamesAudio.play('defeat');
      p.gold += loot;
    }

    await window.GamesAPI.savePlayer(state.db);
    await window.GamesAPI.logBattle(state.db, {
      attacker_code: p.student_code,
      attacker_name: p.student_name + ' (' + p.grade + ')',
      attacker_grade: p.grade,
      defender_code: b.territory.owner_code,
      defender_name: b.territory.owner_name,
      territory_id: b.territory.id,
      territory_name: b.territory.name,
      is_alliance_war: b.isAllianceWar,
      won: won,
      loot_gold: loot
    });

    state.battle = null;
    openModal(
      won ? '<i class="fas fa-crown"></i> نصر مبين!' : '<i class="fas fa-shield"></i> انسحاب تكتيكي',
      '<div style="text-align:center;padding:10px 6px;">' +
        '<h3 style="font-size:1.2rem;color:' + (won ? '#14532D' : '#991B1B') + ';margin-bottom:8px;">' +
          (won ? 'تم الاستيلاء على ' + b.territory.name + '!' : 'دفاعات ' + b.territory.name + ' كانت قوية') +
        '</h3>' +
        '<p style="font-size:0.88rem;color:#57534E;font-weight:700;margin-bottom:14px;">' +
          (won ? 'أصبحت الأرض تابعة لمدينتك بدرع حماية 12 ساعة، وغنمت +' + loot + ' دهب!' : 'كسبت +' + loot + ' دهب خبرة معركة — طوّر جنودك وعاود الهجوم!') +
        '</p>' +
        '<button type="button" class="btn btn-primary" data-action="close-modal">العودة للخريطة</button>' +
      '</div>',
      false
    );
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
