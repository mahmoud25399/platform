// ============================================================================
// ممالك الفصحى — المحرك الرئيسي للعبة (مدينة داخل الأسوار + تحالفات + معارك)
// ============================================================================
(function () {
  var state = {
    session: null,
    db: null,
    activeTab: 'city',
    battle: null
  };

  var BUILDINGS = {
    castle:   { key: 'castle_lvl',   name: 'القلعة الرئيسية',  icon: 'fa-chess-rook',     x: 42, y: 20, desc: 'قلب المدينة وحصنها المنيع — تطويرها يرفع سقف الدفاع وقوة كل المباني.', costGold: 140, costIron: 90,  branch: 'نحو' },
    farm:     { key: 'farm_lvl',     name: 'مزارع القمح',      icon: 'fa-seedling',       x: 72, y: 34, desc: 'تنتج الغذاء باستمرار لتغذية الشعب وتدريب الجنود.',                      costGold: 90,  costIron: 40,  branch: 'مفردات' },
    school:   { key: 'school_lvl',   name: 'المدرسة والمكتبة', icon: 'fa-book-open',      x: 19, y: 44, desc: 'ترفع «مستوى العلم» فتضاعف سرعة الإنتاج وقوة جيشك في المعارك!',          costGold: 120, costIron: 60,  branch: 'نحو' },
    market:   { key: 'market_lvl',   name: 'السوق والقوافل',   icon: 'fa-store',          x: 50, y: 61, desc: 'بوابة التجارة مع الممالك الأخرى وزيادة عائد الدهب اليومي.',             costGold: 100, costIron: 50,  branch: 'إملاء' },
    forge:    { key: 'forge_lvl',    name: 'الورشة والحدّاد',  icon: 'fa-hammer',         x: 20, y: 77, desc: 'تنتج الحديد والأسلحة وتقوّي أسوار المدينة ضد الهجمات.',                  costGold: 110, costIron: 55,  branch: 'إملاء' },
    barracks: { key: 'barracks_lvl', name: 'الثكنة والمعسكر',  icon: 'fa-shield-halved',  x: 77, y: 78, desc: 'لتدريب الرماة والفرسان والمنجنيق استعداداً للغزو والدفاع.',               costGold: 120, costIron: 80,  branch: 'تصويب' }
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
    var seedFallback = window.__EMBEDDED_QUESTIONS_SEED__ || null;
    await window.GamesQuestions.init(state.session.grade, seedFallback);
    state.db = await window.GamesAPI.loadWorld(state.session);

    // Populate Grade switcher
    var sel = $('gradeSelect');
    if (sel) {
      sel.innerHTML = '';
      (window.ELHELIHEY_GAMES_CONFIG.GRADES || []).forEach(function (g) {
        var opt = document.createElement('option');
        opt.value = g;
        opt.textContent = g;
        if (g === state.session.grade) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', async function () {
        state.session.grade = sel.value;
        state.db.player.grade = sel.value;
        window.GamesAuth.setDemoGrade(sel.value);
        await window.GamesQuestions.init(sel.value, window.__EMBEDDED_QUESTIONS_SEED__ || null);
        await window.GamesAPI.savePlayer(state.db);
        toast('تم تحويل التحديات اللغوية لمنهج: ' + sel.value);
        renderAll();
      });
    }

    bindUI();
    renderAll();
  }

  function bindUI() {
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.GamesAudio.play('click');
        var tab = btn.getAttribute('data-tab');
        switchTab(tab);
      });
    });

    $('btnCollect').addEventListener('click', collectProduction);
    $('btnMute').addEventListener('click', function () {
      var m = window.GamesAudio.toggleMute();
      $('btnMute').innerHTML = m ? '<i class="fas fa-volume-xmark"></i>' : '<i class="fas fa-volume-high"></i>';
    });

    $('modalClose').addEventListener('click', closeModal);
    $('modalBackdrop').addEventListener('click', function (e) {
      if (e.target === $('modalBackdrop') && !state.battle) closeModal();
    });
  }

  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.nav-tab').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    document.querySelectorAll('.view-panel').forEach(function (p) {
      p.classList.toggle('active', p.id === 'panel-' + tab);
    });
    renderAll();
  }

  function renderAll() {
    var p = state.db.player;
    var prod = calcHourlyProd(p, state.db.territories);

    $('hudCityName').textContent = p.city_name + ' — ' + p.student_name;
    $('resGold').textContent = p.gold;
    $('resFood').textContent = p.food;
    $('resIron').textContent = p.iron;
    $('resSci').textContent  = 'مستوى ' + p.science_level;

    var modeBadge = $('modeBadge');
    if (modeBadge) {
      modeBadge.textContent = window.GamesAPI.isSupabaseReady() ? 'متصل أونلاين (Supabase)' : 'وضع التجربة المحلية';
    }

    renderCityPins(p, prod);
    renderWorldMap(p);
    renderAlliances(p);
    renderMarket(p);
  }

  function renderCityPins(p, prod) {
    var host = $('cityPinsHost');
    host.innerHTML = '';
    Object.keys(BUILDINGS).forEach(function (bId) {
      var b = BUILDINGS[bId];
      var lvl = p[b.key] || 1;
      var pin = document.createElement('button');
      pin.className = 'map-pin';
      pin.style.left = b.x + '%';
      pin.style.top  = b.y + '%';
      pin.innerHTML =
        '<div class="map-pin-head"><i class="fas ' + b.icon + '"></i><span>' + b.name + '</span></div>' +
        '<div class="map-pin-lvl">المستوى ' + lvl + '</div>';
      pin.addEventListener('click', function () {
        window.GamesAudio.play('click');
        openBuildingModal(bId);
      });
      host.appendChild(pin);
    });

    $('statPower').textContent = calcArmyPower(p);
    $('statTroops').textContent = (p.archers + p.knights + p.catapults) + ' مقاتل';
    $('statTerritories').textContent = prod.ownedCount + ' / ' + state.db.territories.length;
    $('statProd').textContent = '+' + prod.gold + ' دهب / س';
  }

  function renderWorldMap(p) {
    var host = $('worldPinsHost');
    host.innerHTML = '';
    state.db.territories.forEach(function (t) {
      var isMine = t.owner_code === p.student_code;
      var isNeutral = !t.owner_code;
      var cls = 'terr-pin ' + (isMine ? 'terr-mine' : (isNeutral ? 'terr-neutral' : 'terr-rival'));
      if (t.region_type === 'citadel') cls += ' terr-citadel';

      var shielded = t.shield_until && new Date(t.shield_until).getTime() > Date.now();
      var pin = document.createElement('button');
      pin.className = cls;
      pin.style.left = t.pos_x + '%';
      pin.style.top  = t.pos_y + '%';
      pin.innerHTML =
        '<div class="terr-name">' + (shielded ? '<i class="fas fa-shield"></i> ' : '') + t.name + '</div>' +
        '<div class="terr-meta">' + (isMine ? 'تابعة لمدينتك' : t.owner_name) + ' • دفاع ' + t.defense_power + '</div>';
      pin.addEventListener('click', function () {
        window.GamesAudio.play('click');
        openTerritoryModal(t);
      });
      host.appendChild(pin);
    });

    var logEl = $('battleLogList');
    if (logEl) {
      logEl.innerHTML = state.db.battles.slice(0, 5).map(function (b) {
        return '<div class="item-row">' +
          '<div><strong>' + b.attacker_name + '</strong> ' + (b.won ? 'انتصر في' : 'تراجع أمام') + ' <strong>' + b.territory_name + '</strong></div>' +
          '<span class="badge-tag ' + (b.won ? '' : 'badge-red') + '">' + (b.is_alliance_war ? 'حرب تحالفات' : 'معركة توسع') + '</span>' +
        '</div>';
      }).join('');
    }
  }

  function renderAlliances(p) {
    var myAlliance = state.db.alliances.find(function (a) { return a.id === p.alliance_id; });
    var myBox = $('myAllianceBox');
    if (myAlliance) {
      var members = myAlliance.members || [p.student_name];
      myBox.innerHTML =
        '<div class="item-row" style="margin-bottom:10px;">' +
          '<div><div style="font-size:1.05rem;font-weight:900;color:#14532D;"><i class="fas fa-flag"></i> تحالف ' + myAlliance.name + '</div>' +
          '<div style="font-size:0.8rem;color:#57534E;">الأعضاء (' + members.length + ' / 3 كحد أقصى): ' + members.join(' • ') + '</div></div>' +
          '<span class="badge-tag badge-amber"><i class="fas fa-trophy"></i> ' + (myAlliance.trophies || 0) + '</span>' +
        '</div>' +
        '<div style="background:#F0FDF4;border:1px solid #86EFAC;border-radius:10px;padding:9px 12px;margin-bottom:10px;font-size:0.84rem;font-weight:800;color:#14532D;">' +
          '<i class="fas fa-bullhorn"></i> آخر أمر للتحالف: ' + (myAlliance.last_command || 'استعدوا للمعركة!') +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
          '<button class="btn btn-primary" onclick="window._kgSendCmd(&apos;أحتاج تعزيزات عاجلة!&apos;)"><i class="fas fa-shield"></i> أحتاج تعزيزات!</button>' +
          '<button class="btn btn-gold" onclick="window._kgSendCmd(&apos;لنهجم معاً على القلعة الذهبية!&apos;)"><i class="fas fa-swords"></i> لنهجم معاً!</button>' +
          '<button class="btn btn-outline" onclick="window._kgSendCmd(&apos;أحسنتم يا أبطال الفصحى!&apos;)"><i class="fas fa-star"></i> أحسنتم!</button>' +
        '</div>';
    } else {
      myBox.innerHTML =
        '<p style="font-size:0.85rem;color:#57534E;margin-bottom:10px;font-weight:700;">أسّس تحالفاً من 2 إلى 3 طلاب فقط (من أي صف أو مجموعة) وخُض حروب التحالفات الكبرى:</p>' +
        '<div class="form-grid">' +
          '<input id="newAllianceName" class="form-input" placeholder="اسم التحالف (مثال: أسود الضاد)" />' +
          '<button class="btn btn-primary" id="btnCreateAlliance"><i class="fas fa-plus"></i> تأسيس تحالف (100 دهب)</button>' +
        '</div>';
      setTimeout(function () {
        var btn = $('btnCreateAlliance');
        if (btn) btn.addEventListener('click', handleCreateAlliance);
      }, 0);
    }

    var listEl = $('alliancesList');
    listEl.innerHTML = state.db.alliances.map(function (a) {
      var isMine = a.id === p.alliance_id;
      var count = (a.members && a.members.length) || 2;
      var canJoin = !p.alliance_id && count < 3;
      return '<div class="item-row">' +
        '<div><div style="font-weight:900;color:#1C1917;"><i class="fas fa-shield-halved" style="color:' + (a.banner_color || '#14532D') + '"></i> ' + a.name + '</div>' +
        '<div style="font-size:0.76rem;color:#57534E;">الأعضاء: ' + count + '/3 • الكؤوس: ' + (a.trophies || 0) + '</div></div>' +
        '<div style="display:flex;gap:6px;">' +
          (canJoin ? '<button class="btn btn-outline" onclick="window._kgJoinAlliance(&apos;&apos; + a.id + &apos;&apos;)">انضمام</button>' : '') +
          (!isMine ? '<button class="btn btn-danger" onclick="window._kgAllianceWar(&apos;&apos; + a.id + &apos;&apos;)"><i class="fas fa-fire"></i> إعلان حرب</button>' : '<span class="badge-tag">تحالفك</span>') +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderMarket(p) {
    var listEl = $('tradesList');
    if (!state.db.trades.length) {
      listEl.innerHTML = '<p style="font-size:0.85rem;color:#57534E;">لا توجد قوافل تجارية مفتوحة حالياً.</p>';
    } else {
      listEl.innerHTML = state.db.trades.map(function (tr) {
        var isOwn = tr.seller_code === p.student_code;
        return '<div class="item-row">' +
          '<div><strong>' + tr.seller_name + '</strong> يعرض <span class="badge-tag">' + tr.offer_amount + ' ' + RES_LABELS[tr.offer_resource] + '</span> مقابل <span class="badge-tag badge-amber">' + tr.want_amount + ' ' + RES_LABELS[tr.want_resource] + '</span></div>' +
          (isOwn ? '<span class="badge-tag">عرضك</span>' : '<button class="btn btn-primary" onclick="window._kgAcceptTrade(&apos;&apos; + tr.id + &apos;&apos;)"><i class="fas fa-handshake"></i> إتمام الصفقة</button>') +
        '</div>';
      }).join('');
    }
  }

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
    toast('تم جمع الإنتاج: +' + g + ' دهب، +' + f + ' غذاء، +' + i + ' حديد');
    renderAll();
  }

  function openModal(title, bodyHtml, wide) {
    $('modalTitle').innerHTML = title;
    $('modalBody').innerHTML = bodyHtml;
    $('modalCard').classList.toggle('wide', Boolean(wide));
    $('modalBackdrop').classList.add('open');
  }

  function closeModal() {
    state.battle = null;
    $('modalBackdrop').classList.remove('open');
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
            '<div class="item-row"><div><strong>+5 رماة سهام</strong> <span class="badge-tag">تخصص الإملاء</span><div style="font-size:0.75rem;color:#57534E;">الحالي: ' + p.archers + ' • التكلفة: 50 غذاء + 25 حديد</div></div><button class="btn btn-primary" onclick="window._kgTrain(&apos;archers&apos;,5,50,25)">تدريب</button></div>' +
            '<div class="item-row"><div><strong>+4 فرسان</strong> <span class="badge-tag">تخصص النحو</span><div style="font-size:0.75rem;color:#57534E;">الحالي: ' + p.knights + ' • التكلفة: 70 غذاء + 45 حديد</div></div><button class="btn btn-primary" onclick="window._kgTrain(&apos;knights&apos;,4,70,45)">تدريب</button></div>' +
            '<div class="item-row"><div><strong>+1 منجنيق</strong> <span class="badge-tag badge-amber">تخصص التصويب</span><div style="font-size:0.75rem;color:#57534E;">الحالي: ' + p.catapults + ' • التكلفة: 80 دهب + 90 حديد</div></div><button class="btn btn-gold" onclick="window._kgTrain(&apos;catapults&apos;,1,80,90)">صناعة</button></div>' +
          '</div>' +
        '</div>';
    } else if (bId === 'school') {
      extra =
        '<div style="margin-top:12px;background:#F0FDF4;border:1.5px solid #86EFAC;border-radius:12px;padding:12px;">' +
          '<div style="font-weight:900;color:#14532D;margin-bottom:6px;"><i class="fas fa-graduation-cap"></i> جلسة علم سريعة (منهج ' + p.grade + ')</div>' +
          '<p style="font-size:0.8rem;color:#57534E;margin-bottom:8px;">أجب عن سؤال واحد بهدوء لرفع خبرة مدينتك وكسب +60 دهب و+1 مستوى علم عند التطوير.</p>' +
          '<button class="btn btn-primary" onclick="window._kgStudyChallenge()"><i class="fas fa-book"></i> ابدأ تحدي العلم</button>' +
        '</div>';
    }

    openModal(
      '<i class="fas ' + b.icon + '"></i> ' + b.name + ' (المستوى ' + lvl + ')',
      '<p style="font-size:0.88rem;color:#44403C;font-weight:700;margin-bottom:12px;">' + b.desc + '</p>' +
      '<div class="item-row">' +
        '<div><strong>التطوير للمستوى ' + (lvl + 1) + '</strong><div style="font-size:0.78rem;color:#78350F;">التكلفة: ' + costG + ' دهب + ' + costI + ' حديد</div></div>' +
        '<button class="btn btn-gold" onclick="window._kgUpgrade(&apos;&apos; + bId + &apos;&apos;,&apos; + costG + &apos;,&apos; + costI + &apos;)"><i class="fas fa-arrow-up"></i> تطوير المبنى</button>' +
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
        '<div class="item-row"><span>قوة جيشك الحالية</span><span class="badge-tag">' + myPower + '</span></div>' +
        '<div class="item-row"><span>عائد الأرض كل ساعة</span><span class="badge-tag badge-amber">+' + t.bonus_value + ' ' + RES_LABELS[t.bonus_type] + '</span></div>' +
      '</div>' +
      (isMine
        ? '<p style="font-weight:800;color:#14532D;text-align:center;">هذه الأرض تحت سيطرة مدينتك وتزيد إنتاجك كل ساعة!</p>'
        : (shielded
            ? '<p style="font-weight:800;color:#92400E;text-align:center;">هذه الأرض محمية بدرع سلام حالياً، حاول لاحقاً.</p>'
            : '<button class="btn btn-danger" style="width:100%;padding:11px;" onclick="window._kgStartBattle(&apos;&apos; + t.id + &apos;&apos;, false)"><i class="fas fa-swords"></i> شنّ هجوم واحتلال الأرض (3 جولات)</button>')),
      false
    );
  }

  // =========================================================================
  // Animated Battle Engine with Untimed Arabic Commander Orders
  // =========================================================================
  function startBattle(territoryId, isAllianceWar) {
    var t = state.db.territories.find(function (x) { return x.id === territoryId; }) || state.db.territories[0];
    var p = state.db.player;
    var myPower = calcArmyPower(p);

    state.battle = {
      territory: t,
      isAllianceWar: Boolean(isAllianceWar),
      round: 1,
      totalRounds: 3,
      myHp: 100,
      enemyHp: 100,
      hits: 0,
      myPower: myPower,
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
          '<div class="hp-box"><div class="hp-label"><span>جيش ' + state.db.player.city_name + '</span><span id="myHpTxt">' + b.myHp + '%</span></div><div class="hp-bar"><div id="myHpFill" class="hp-fill-mine" style="width:' + b.myHp + '%"></div></div></div>' +
          '<div class="hp-box"><div class="hp-label"><span>حامية ' + b.territory.name + '</span><span id="enHpTxt">' + b.enemyHp + '%</span></div><div class="hp-bar"><div id="enHpFill" class="hp-fill-enemy" style="width:' + b.enemyHp + '%"></div></div></div>' +
        '</div>' +
        '<div class="battle-fx" id="battleFx"></div>' +
        '<div class="battle-banner" id="battleBanner">الجولة ' + b.round + ' من ' + b.totalRounds + ' • وضع التخطيط الهادئ (بدون وقت ضاغط)</div>' +
      '</div>' +
      '<div class="question-box">' +
        '<div class="q-meta"><span><i class="fas fa-chess-knight"></i> أمر القائد التكتيكي (' + (q.branch || 'نحو') + ')</span><span>منهج: ' + state.db.player.grade + '</span></div>' +
        '<div class="q-text">' + q.question_text + '</div>' +
        '<div class="q-options">' +
          q.options.map(function (opt, idx) {
            return '<button class="q-opt" id="qOpt_' + idx + '" onclick="window._kgAnswerBattle(&apos; + idx + &apos;)">' + opt + '</button>';
          }).join('') +
        '</div>' +
      '</div>';

    openModal(
      '<i class="fas fa-swords"></i> ' + (b.isAllianceWar ? 'حرب التحالفات الكبرى: ' : 'معركة السيطرة: ') + b.territory.name,
      html,
      true
    );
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
        '<h3 style="font-size:1.25rem;color:' + (won ? '#14532D' : '#991B1B') + ';margin-bottom:8px;">' +
          (won ? 'تم الاستيلاء على ' + b.territory.name + '!' : 'دفاعات ' + b.territory.name + ' كانت قوية هذه المرة') +
        '</h3>' +
        '<p style="font-size:0.9rem;color:#57534E;font-weight:700;margin-bottom:14px;">' +
          (won ? 'أصبحت الأرض تابعة لمدينتك ومحميّة بدرع سلام لمدة 12 ساعة، وغنمت +' + loot + ' دهب!' : 'حصلت على +' + loot + ' دهب خبرة معركة — طوّر مدرستك وجنودك وعاود الهجوم!') +
        '</p>' +
        '<button class="btn btn-primary" onclick="document.getElementById(&apos;modalClose&apos;).click()">العودة للخريطة</button>' +
      '</div>',
      false
    );
    renderAll();
  }

  // Global action hooks
  window._kgUpgrade = async function (bId, costG, costI) {
    var b = BUILDINGS[bId];
    var p = state.db.player;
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
    closeModal();
    renderAll();
  };

  window._kgTrain = async function (type, qty, costPrimary, costIron) {
    var p = state.db.player;
    var isCatapult = (type === 'catapults');
    if (isCatapult) {
      if (p.gold < costPrimary || p.iron < costIron) return toast('الدهب أو الحديد غير كافٍ لصناعة المنجنيق');
      p.gold -= costPrimary; p.iron -= costIron;
    } else {
      if (p.food < costPrimary || p.iron < costIron) return toast('الغذاء أو الحديد غير كافٍ لتدريب الجنود');
      p.food -= costPrimary; p.iron -= costIron;
    }
    p[type] = (p[type] || 0) + qty;
    await window.GamesAPI.savePlayer(state.db);
    window.GamesAudio.play('build');
    toast('انضم +' + qty + ' مقاتل جديد إلى جيش مدينتك!');
    openBuildingModal('barracks');
    renderAll();
  };

  window._kgStudyChallenge = function () {
    var q = window.GamesQuestions.next();
    openModal(
      '<i class="fas fa-book-open"></i> جلسة علم في المدرسة',
      '<div class="question-box">' +
        '<div class="q-meta"><span>فرع: ' + (q.branch || 'نحو') + '</span><span>' + state.db.player.grade + '</span></div>' +
        '<div class="q-text">' + q.question_text + '</div>' +
        '<div class="q-options">' +
          q.options.map(function (opt, idx) {
            return '<button class="q-opt" onclick="window._kgAnswerStudy(&apos; + idx + &apos;,&apos; + q.correct_index + &apos;,this)">' + opt + '</button>';
          }).join('') +
        '</div>' +
      '</div>',
      false
    );
  };

  window._kgAnswerStudy = async function (idx, correctIdx, btn) {
    if (idx === correctIdx) {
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
  };

  window._kgStartBattle = startBattle;
  window._kgAnswerBattle = answerBattle;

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
    renderAll();
  }

  window._kgJoinAlliance = async function (aId) {
    var a = state.db.alliances.find(function (x) { return x.id === aId; });
    if (!a) return;
    a.members = a.members || [];
    if (a.members.length >= 3) return toast('التحالف مكتمل (الحد الأقصى 3 طلاب)');
    a.members.push(state.db.player.student_name + ' (' + state.db.player.grade + ')');
    state.db.player.alliance_id = a.id;
    await window.GamesAPI.savePlayer(state.db);
    window.GamesAudio.play('victory');
    toast('انضممت إلى تحالف ' + a.name + '!');
    renderAll();
  };

  window._kgSendCmd = async function (cmd) {
    var a = state.db.alliances.find(function (x) { return x.id === state.db.player.alliance_id; });
    if (!a) return;
    a.last_command = cmd;
    await window.GamesAPI.savePlayer(state.db);
    window.GamesAudio.play('click');
    toast('تم إرسال الأمر لأعضاء تحالفك!');
    renderAll();
  };

  window._kgAllianceWar = function (rivalAllianceId) {
    var target = state.db.territories.find(function (t) { return t.alliance_id === rivalAllianceId; }) || state.db.territories[0];
    startBattle(target.id, true);
  };

  window._kgAcceptTrade = async function (tradeId) {
    var tr = state.db.trades.find(function (t) { return t.id === tradeId; });
    if (!tr) return;
    var p = state.db.player;
    if ((p[tr.want_resource] || 0) < tr.want_amount) {
      return toast('لا تملك ما يكفي من ' + RES_LABELS[tr.want_resource]);
    }
    p[tr.want_resource] -= tr.want_amount;
    p[tr.offer_resource] += tr.offer_amount;
    await window.GamesAPI.completeTrade(state.db, tr.id, p.student_code);
    await window.GamesAPI.savePlayer(state.db);
    window.GamesAudio.play('coin');
    toast('تمت الصفقة بنجاح! حصلت على +' + tr.offer_amount + ' ' + RES_LABELS[tr.offer_resource]);
    renderAll();
  };

  window._kgPostTrade = async function () {
    var p = state.db.player;
    var offerRes = $('tradeOfferRes').value;
    var offerAmt = Number($('tradeOfferAmt').value) || 0;
    var wantRes  = $('tradeWantRes').value;
    var wantAmt  = Number($('tradeWantAmt').value) || 0;
    if (offerRes === wantRes) return toast('اختر موردين مختلفين للتبادل');
    if (offerAmt < 10 || wantAmt < 10) return toast('الحد الأدنى للصفقة 10 وحدات');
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
    renderAll();
  };

  document.addEventListener('DOMContentLoaded', init);
})();
