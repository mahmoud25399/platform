// طبقة البيانات الموحدة: تتصل بـ Supabase فور وضع المفاتيح، وتعمل محلياً للتجربة الفورية بدونها
window.GamesAPI = (function () {
  var cfg = window.ELHELIHEY_GAMES_CONFIG || {};
  var STORAGE_KEY = 'eh_kingdoms_local_v1';

  function isSupabaseReady() {
    return Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && cfg.SUPABASE_URL.indexOf('http') === 0);
  }

  async function sbFetch(path, options) {
    options = options || {};
    var baseHeaders = {
      'apikey': cfg.SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation'
    };
    // مفاتيح sb_publishable_* الجديدة لا تُرسل في هيدر Authorization (يُرسل في apikey فقط)
    if (String(cfg.SUPABASE_ANON_KEY || '').indexOf('sb_publishable_') !== 0) {
      baseHeaders['Authorization'] = 'Bearer ' + cfg.SUPABASE_ANON_KEY;
    }
    var headers = Object.assign(baseHeaders, options.headers || {});
    var res = await fetch(cfg.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/' + path, Object.assign({}, options, { headers: headers }));
    if (!res.ok) {
      var errTxt = await res.text();
      throw new Error('Supabase Error: ' + errTxt);
    }
    if (res.status === 204) return null;
    return res.json();
  }

  function defaultLocalDB(session) {
    return {
      player: {
        student_code: session.code,
        student_name: session.name,
        grade: session.grade,
        group_name: session.group || 'مجموعة (1)',
        city_name: 'مدينة ' + session.name.split(' ')[0],
        gold: 420,
        food: 280,
        iron: 220,
        science_level: 1,
        castle_lvl: 1,
        farm_lvl: 1,
        forge_lvl: 1,
        market_lvl: 1,
        school_lvl: 1,
        barracks_lvl: 1,
        archers: 14,
        knights: 10,
        catapults: 2,
        alliance_id: null,
        trophies: 120,
        xp: 80,
        last_collect_at: new Date(Date.now() - 45 * 60000).toISOString()
      },
      territories: [
        { id:'t_citadel',  name:'القلعة الذهبية الكبرى', region_type:'citadel',  pos_x:50, pos_y:43, owner_code:'RIVAL_A', owner_name:'تحالف نسور الضاد (الثاني الإعدادي)', alliance_id:'all_rival_1', defense_power:150, bonus_type:'gold',    bonus_value:120, shield_until:null },
        { id:'t_oasis',    name:'واحة النخيل الزمردية',  region_type:'oasis',    pos_x:26, pos_y:64, owner_code:null,      owner_name:'أرض محايدة',                           alliance_id:null,          defense_power:55,  bonus_type:'food',    bonus_value:60,  shield_until:null },
        { id:'t_port',     name:'ميناء المرجان التجاري', region_type:'port',     pos_x:70, pos_y:62, owner_code:'RIVAL_B', owner_name:'مدينة سيف (الأول الإعدادي)',            alliance_id:'all_rival_2', defense_power:85,  bonus_type:'gold',    bonus_value:75,  shield_until:null },
        { id:'t_plains',   name:'سهول القمح الخصبة',     region_type:'plains',   pos_x:57, pos_y:82, owner_code:null,      owner_name:'أرض محايدة',                           alliance_id:null,          defense_power:50,  bonus_type:'food',    bonus_value:70,  shield_until:null },
        { id:'t_mountain', name:'بوابة الجبل الحديدي',   region_type:'mountain', pos_x:71, pos_y:20, owner_code:'RIVAL_C', owner_name:'تحالف فرسان البيان (الثالث الإعدادي)', alliance_id:'all_rival_3', defense_power:115, bonus_type:'iron',    bonus_value:80,  shield_until:null },
        { id:'t_dunes',    name:'قافلة كثبان الذهب',     region_type:'dunes',    pos_x:18, pos_y:26, owner_code:null,      owner_name:'أرض محايدة',                           alliance_id:null,          defense_power:70,  bonus_type:'gold',    bonus_value:65,  shield_until:null },
        { id:'t_waterfall',name:'حصن الشلال العالي',     region_type:'mountain', pos_x:65, pos_y:32, owner_code:'RIVAL_A', owner_name:'تحالف نسور الضاد (الثاني الإعدادي)',  alliance_id:'all_rival_1', defense_power:95,  bonus_type:'iron',    bonus_value:65,  shield_until:null },
        { id:'t_south',    name:'حصن الجنوب العريق',     region_type:'oasis',    pos_x:14, pos_y:80, owner_code:null,      owner_name:'أرض محايدة',                           alliance_id:null,          defense_power:60,  bonus_type:'science', bonus_value:40,  shield_until:null }
      ],
      alliances: [
        { id:'all_rival_1', name:'نسور الضاد',   emblem:'eagle',  banner_color:'#991B1B', leader_code:'RIVAL_A', max_members:3, members:['يوسف (2ع)', 'عمر (2ع)', 'آدم (1ع)'], trophies:410, last_command:'دافعوا عن القلعة الذهبية!' },
        { id:'all_rival_2', name:'سيوف الفصحى',  emblem:'sword',  banner_color:'#1E40AF', leader_code:'RIVAL_B', max_members:3, members:['سيف (1ع)', 'حمزة (6ب)'], trophies:295, last_command:'استعدوا لغزوة الميناء!' },
        { id:'all_rival_3', name:'فرسان البيان', emblem:'crown',  banner_color:'#6B21A8', leader_code:'RIVAL_C', max_members:3, members:['مريم (3ع)', 'سلمى (3ع)'], trophies:360, last_command:'نحتاج حديداً لتطوير الأسوار' }
      ],
      trades: [
        { id:'tr_1', seller_code:'RIVAL_B', seller_name:'مدينة سيف', offer_resource:'iron', offer_amount:80,  want_resource:'food', want_amount:100, status:'open' },
        { id:'tr_2', seller_code:'RIVAL_C', seller_name:'مدينة مريم', offer_resource:'gold', offer_amount:120, want_resource:'iron', want_amount:90,  status:'open' },
        { id:'tr_3', seller_code:'RIVAL_A', seller_name:'مدينة يوسف', offer_resource:'food', offer_amount:140, want_resource:'gold', want_amount:85,  status:'open' }
      ],
      battles: [
        { id:'b_0', attacker_name:'يوسف (نسور الضاد)', territory_name:'ميناء المرجان التجاري', won:true, loot_gold:75, is_alliance_war:true, created_at: new Date(Date.now() - 3600000).toISOString() }
      ]
    };
  }

  function loadLocal(session) {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var db = JSON.parse(raw);
        if (db && db.player) {
          db.player.grade = session.grade;
          return db;
        }
      }
    } catch (e) {}
    var fresh = defaultLocalDB(session);
    saveLocal(fresh);
    return fresh;
  }

  function saveLocal(db) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch (e) {}
  }

  async function loadWorld(session) {
    if (!isSupabaseReady()) {
      return loadLocal(session);
    }
    try {
    var players = await sbFetch('kingdom_players?student_code=eq.' + encodeURIComponent(session.code));
    var player = players && players[0];
    if (!player) {
      var created = await sbFetch('kingdom_players', {
        method: 'POST',
        body: JSON.stringify({
          student_code: session.code,
          student_name: session.name,
          grade: session.grade,
          group_name: session.group,
          city_name: 'مدينة ' + session.name.split(' ')[0]
        })
      });
      player = created[0];
    }
    var [territories, alliances, trades, battles] = await Promise.all([
      sbFetch('kingdom_territories?order=id.asc'),
      sbFetch('kingdom_alliances?order=trophies.desc'),
      sbFetch('kingdom_trades?status=eq.open&order=created_at.desc&limit=20'),
      sbFetch('kingdom_battles?order=created_at.desc&limit=15')
    ]);
    return { player: player, territories: territories || [], alliances: alliances || [], trades: trades || [], battles: battles || [] };
    } catch (err) {
      console.warn('Supabase fallback to local mode:', err);
      return loadLocal(session);
    }
  }

  async function savePlayer(db) {
    if (!isSupabaseReady()) {
      saveLocal(db);
      return db.player;
    }
    var p = Object.assign({}, db.player, { updated_at: new Date().toISOString() });
    await sbFetch('kingdom_players?student_code=eq.' + encodeURIComponent(p.student_code), {
      method: 'PATCH',
      body: JSON.stringify(p)
    });
    return p;
  }

  async function saveTerritory(db, territory) {
    if (!isSupabaseReady()) {
      saveLocal(db);
      return territory;
    }
    await sbFetch('kingdom_territories?id=eq.' + encodeURIComponent(territory.id), {
      method: 'PATCH',
      body: JSON.stringify({
        owner_code: territory.owner_code,
        owner_name: territory.owner_name,
        alliance_id: territory.alliance_id,
        defense_power: territory.defense_power,
        shield_until: territory.shield_until,
        updated_at: new Date().toISOString()
      })
    });
    return territory;
  }

  async function createAlliance(db, payload) {
    if (!isSupabaseReady()) {
      var item = {
        id: 'all_' + Date.now(),
        name: payload.name,
        emblem: payload.emblem || 'shield',
        banner_color: '#14532D',
        leader_code: db.player.student_code,
        max_members: 3,
        members: [db.player.student_name + ' (' + db.player.grade + ')'],
        trophies: db.player.trophies || 0,
        last_command: 'لنبني مملكتنا بالعلم والقوة!'
      };
      db.alliances.unshift(item);
      db.player.alliance_id = item.id;
      saveLocal(db);
      return item;
    }
    var res = await sbFetch('kingdom_alliances', {
      method: 'POST',
      body: JSON.stringify({
        name: payload.name,
        emblem: payload.emblem || 'shield',
        leader_code: db.player.student_code,
        max_members: 3
      })
    });
    var created = res[0];
    db.player.alliance_id = created.id;
    await savePlayer(db);
    return created;
  }

  async function createTrade(db, offer) {
    if (!isSupabaseReady()) {
      var item = Object.assign({ id: 'tr_' + Date.now(), status: 'open' }, offer);
      db.trades.unshift(item);
      saveLocal(db);
      return item;
    }
    var res = await sbFetch('kingdom_trades', { method: 'POST', body: JSON.stringify(offer) });
    return res[0];
  }

  async function completeTrade(db, tradeId, buyerCode) {
    if (!isSupabaseReady()) {
      db.trades = db.trades.filter(function (t) { return t.id !== tradeId; });
      saveLocal(db);
      return true;
    }
    await sbFetch('kingdom_trades?id=eq.' + encodeURIComponent(tradeId), {
      method: 'PATCH',
      body: JSON.stringify({ status: 'completed', buyer_code: buyerCode })
    });
    return true;
  }

  async function logBattle(db, battle) {
    if (!isSupabaseReady()) {
      db.battles.unshift(Object.assign({ id: 'b_' + Date.now(), created_at: new Date().toISOString() }, battle));
      db.battles = db.battles.slice(0, 15);
      saveLocal(db);
      return true;
    }
    await sbFetch('kingdom_battles', { method: 'POST', body: JSON.stringify(battle) });
    return true;
  }

  async function fetchQuestionsByGrade(grade) {
    if (!isSupabaseReady()) return [];
    return sbFetch('kingdom_questions?grade=eq.' + encodeURIComponent(grade) + '&active=eq.true&limit=100');
  }

  return {
    isSupabaseReady: isSupabaseReady,
    loadWorld: loadWorld,
    savePlayer: savePlayer,
    saveTerritory: saveTerritory,
    createAlliance: createAlliance,
    createTrade: createTrade,
    completeTrade: completeTrade,
    logBattle: logBattle,
    fetchQuestionsByGrade: fetchQuestionsByGrade
  };
})();
