(function () {
  'use strict';

  // The rule order is also the filter order. Match the title, not the author's
  // name or point: the latter often suggests *other* looks and client uses.
  const rules = {
    场合: {
      新娘: /新娘|婚礼|婚纱|婚妆|婚宴|备婚|出门纱|秀禾|龙凤褂|敬酒服/,
      订婚: /订婚/, 试妆: /试妆/, 日常: /(?<!备婚)日常|出门妆/, 通勤: /通勤|上班妆/,
      约会: /约会/, 聚会: /聚会|派对|年会/, 节日: /节日|圣诞|跨年|春节|新年|过年/,
      写真: /写真/, 旅拍: /旅拍/, 舞台: /舞台|演出妆|主持人妆/
    },
    风格: {
      新中式: /新中式/, 国风: /国风|(?<!新)中式/, 古风: /古风|古装|古妆|古典/,
      汉服: /汉服/, 明制: /明制/, 唐风: /唐风|唐制|唐妆/, 韩系: /韩系|韩式|韩妆/,
      泰式: /泰式|泰妆/, 亚裔: /亚裔/, 淡妆: /淡妆|淡颜|白开水妆|伪素颜/,
      清透: /清透|通透妆/, 温柔: /温柔|温婉/, 清冷: /清冷|冷感|冷都女/,
      明艳: /明艳/, 千金: /千金/, 狐系: /狐系/, 烟熏: /烟[熏薰]/,
      仿妆: /仿妆/, 变妆: /变妆|变装|妆前妆后|妆前后对比/
    },
    部位: {
      底妆: /底妆|粉底|遮瑕|卡粉|定妆|气垫/, 修容: /(?<!无需|不用|不做)修容|鼻影|阴影粉/,
      提亮: /提亮|(?<!无)高光/, 眉妆: /眉妆|画眉|描眉|眉形|眉毛|眉峰|眉尾/,
      眼妆: /眼妆|眼影|眼线|睫毛|美瞳|卧蚕|烟[熏薰]|单眼皮化妆/,
      眼影: /眼影/, 眼线: /眼线/, 睫毛: /睫毛/, 美瞳: /美瞳/,
      腮红: /腮红|胭脂/, 唇妆: /唇妆|口红|唇釉|唇线|唇彩|唇色/,
      发型: /发型|造型发|妆发|发髻|抓发|刘海|马尾|公主头|丸子头|披肩发|[盘编扎卷烫短]发|发饰|簪花|抽丝|凤冠/,
      盘发: /盘发|丸子头|发髻/, 编发: /编发|编辫/, 卷发: /卷发|烫发|控卷/,
      发饰: /发饰|发圈|香蕉夹|簪花|凤冠|发簪/
    },
    // Read whole face names in one pass: 方圆脸 must not also match 圆脸.
    脸型: ['方圆脸', '鹅蛋脸', '圆脸', '方脸', '长脸', '长方脸', '瓜子脸', '菱形脸', '心形脸', '梨形脸', '长圆脸'],
    色系: {
      粉色: /粉色|粉调|粉系|粉粉|粉粉嫩嫩|粉红|裸粉|蜜桃粉|豆沙粉|樱花粉/,
      红色: /(?<!粉)红色|正红|酒红|砖红|红调|红唇|红系/,
      橘色: /[橘橙][色调系]|橘红|橘棕/, 棕色: /棕[色调系]|奶茶棕|橘棕|红棕/,
      大地色: /大地色/, 裸色: /裸色|裸调/, 紫色: /紫[色调系]|香芋紫/,
      蓝色: /蓝[色调系]|雾霾蓝/, 绿色: /绿[色调系]|薄荷绿/, 金色: /(?<!千)金色|金调|金系/,
      银色: /银色|银调|银系/, 黑色: /黑色|黑调|黑系/, 白色: /白色|白调|白系/
    }
  };
  const groups = Object.keys(rules);
  const facets = Object.fromEntries(groups.map(g => [g, g === '脸型' ? rules[g].slice() : Object.keys(rules[g])]));
  const faceName = new RegExp(rules.脸型.join('|'), 'g');
  function faceTags(title) {
    const faces = [];
    for (const match of title.matchAll(faceName)) {
      const before = title.slice(0, match.index);
      const after = title.slice(match.index + match[0].length);
      if (/(非|不是|不适合|拒绝|告别|画成|变成|显得|显|拉|延|变|遮|修|瘦|画)$/.test(before)) continue;
      if (/^(部|色)/.test(after)) continue;
      if (match[0] === '长脸' && /(?:给我|给咱|真|很|太|好|超|擅)$/.test(before)) continue;
      faces.push(match[0]);
    }
    return faces;
  }
  const clean = value => String(value ?? '').replace(/[\s​﻿]+/g, ' ').trim();
  const categories = item => [].concat(item.cats || []).map(clean).filter(Boolean);
  const titleText = item => clean(item.title).normalize('NFKC').replace(/@[^\s#]+/g, ' ').replace(/(?<=[㐀-鿿]) +(?=[㐀-鿿])/g, '');

  // One observation or rehearsal per line. These are prompts, not descriptions
  // of unseen pixels. Prioritize concrete technique over generic category tips.
  const faceTips = [
    [/^(方圆脸|长方脸|方脸)$/, '轮廓', '试妆时拍正面和四十五度侧面，比较下颌转角留白与轻扫阴影的区别。'],
    [/^(圆脸|长圆脸)$/, '比例', '固定眉形，分别试略向外和斜向上的腮红走向，看哪种更衬面中比例。'],
    [/^长脸$/, '比例', '先试横向晕开的腮红，再看额头和下巴是否需要缩短提亮范围。'],
    [/鹅蛋脸|瓜子脸|心形脸|梨形脸|菱形脸/, '轮廓', '先保留原生轮廓，分别拍露耳和留鬓发两版，比较颧骨与下颌的视觉宽度。']
  ];
  const tips = [
    [/美瞳/, '试戴', '如需佩戴，提前试戴并在自然光下比较着色直径与眼白留量，婚礼当天别首次尝试。'],
    [/睫毛/, '睫毛分区', '标出最长一簇对准瞳孔还是外眼角；贴完请客人眨眼，检查梗部是否顶眼。'],
    [/眼线|狐系|单眼皮/, '眼尾', '平视睁眼时先点出眼尾落点，再闭眼回接，检查线条是否被褶皱截断。'],
    [/眼影|烟熏/, '晕染', '先把深色压在睫毛根部，用干净的小刷向上晕开，睁眼确认深色露出的宽度。'],
    [/鼻影|鼻修容|塌鼻/, '鼻部光影', '从眉头下方分段试扫鼻影，鼻尖另做小范围调整，避免两条直线连到底。'],
    [/调色|色号|脖子/, '校色', '在下颌交界试两道薄色，等粉底成膜后到窗边比较脸、颈和胸口的色差。'],
    [/底妆/, '贴肤度', '先薄铺半边脸，等成膜后再局部补遮瑕；请客人微笑，近看鼻翼和嘴角是否积粉。'],
    [rules.部位.修容, '阴影边界', '顺着真实骨点少量铺色，转到侧光下检查耳前与下颌有没有突兀色块。'],
    [/提亮/, '提亮范围', '先用哑光浅色小面积点在凹陷处，换正面光检查是否连带放大邻近凸处。'],
    [/眉妆/, '眉形', '先定眉峰和眉尾，眉头最后用余粉带过；退远一步比较两侧眉眼间距。'],
    [/腮红/, '腮红落点', '先用小刷点定中心，再向外晕开；放松表情后检查下缘是否过低。'],
    [/唇妆|红唇/, '唇缘', '先定唇峰和嘴角，再补中段；抿嘴后检查内唇色差与外缘是否溢色。'],
    [/发饰|鲜花|百合|花朵/, '饰品固定', '先找承重点再插饰品，请客人低头、转头，检查是否下坠或碰到耳饰。'],
    [/盘发|编发|马尾|抽丝/, '支点', '先固定发束重心再分区抽松，拍侧面确认颅顶、后脑和发尾的高度关系。'],
    [/卷发/, '卷度', '先试一束，记下起卷高度和卷向，等发束冷却再梳开比较弧度。'],
    [/发型/, '发际线', '分区整理鬓角和额前碎发，正面看留白，侧面检查发根支撑。'],
    [/眼妆/, '睁眼复核', '让客人平视镜头，对照两眼露出的色块高度，再决定是否补深眼尾。'],
    [/全天|多套|\d+套/, '换造型', '列出每套要换的唇色、发饰和分缝，保留共用底妆，实际计时一次。'],
    [/新娘|订婚|试妆|晨袍/, '婚礼试光', '穿接近礼服领口的上衣，在窗边和闪光灯下各拍一张，核对脸颈色差与反光。'],
    [/新中式|国风|秀禾|龙凤褂/, '衣妆呼应', '把领口绣样和唇色放在同一光源下比较，试一次同色、一次降饱和。'],
    [/古风|汉服|明制|唐风/, '妆发比例', '先试发髻轮廓再定眉尾长度，拍含肩颈的半身照，检查头饰与眉眼谁更抢眼。'],
    [/韩系|淡妆|清透|温柔/, '轻重取舍', '先只补眉毛空隙和睫毛根部，退到交谈距离再判断眼窝还要不要加深。'],
    [/清冷|冷都女/, '冷暖对比', '同一底妆上试灰粉和中性玫瑰两种唇色，对照自然光下的气色再选。'],
    [/明艳|千金|泰式|亚裔/, '妆面重心', '分别试突出眼尾和突出唇缘两版，缩小照片看第一眼的视觉落点。'],
    [/变妆|仿妆|爆改|换头/, '前后对照', '固定机位、焦距和光线拍前后照，先遮住发型，单看眉眼与唇形的变化。'],
    [/舞台|写真|旅拍|上镜/, '镜头距离', '在预计拍摄距离各拍一张近景和半身，检查眉尾与唇线是否仍清楚。'],
    [/发型/, '持型测试', '定型后让客人左右转头，再拍后侧面，检查轮廓是否塌陷、碎发是否松脱。'],
    [/底妆/, '补妆测试', '带妆两小时后先轻压吸走油光，只在脱妆处点补，比较鼻翼和面颊的粉感。'],
    [/转场|变妆/, '转场衔接', '在遮挡镜头前后各停一拍，对齐下巴高度和手的位置，再检查切换是否自然。'],
    [/新娘|订婚/, '补妆准备', '试妆时做一次饮水测试，记下杯沿沾色和唇内侧掉色程度，确定补唇时机。'],
    [/日常|通勤|新手|跟练|教程|妆教/, '跟练', '先在半边脸试一次，记录每步用量和耗时，再换边复现，找出能省略的一步。']
  ];
  const fallback = [
    ['配色', '把眼、颊、唇试色放在同一光源下，选一个主色，其余两处先减淡一档。'],
    ['交付检查', '关掉美颜拍正侧面，放大看边界，再缩到手机缩略图检查整体重心。']
  ];

  function enrich(item) {
    const cats = categories(item);
    const title = titleText(item);
    // 新娘·新中式 is an umbrella category, not evidence for either label.
    const source = [title, ...cats.filter(c => c !== '新娘·新中式').map(c => c === '古风汉服' ? '古风' : c)].join('|');
    const faces = faceTags(title);
    const matched = {};
    for (const group of groups) {
      matched[group] = facets[group].filter(tag => group === '脸型' ? faces.includes(tag) : rules[group][tag].test(source));
    }
    const tags = Object.values(matched).flat();
    const brief = [title, ...tags, ...cats.filter(c => c === '教程')].join('|');
    const notes = [];
    const faceTip = faceTips.find(([test]) => faces.some(face => test.test(face)));
    if (faceTip) notes.push({ label: faceTip[1], text: faceTip[2] });
    for (const [test, label, text] of tips) {
      if (label === '跟练' && tags.includes('发型') && !/化妆|妆教|全妆/.test(title)) continue;
      if (test.test(brief)) notes.push({ label, text });
      if (notes.length === 4) break;
    }
    for (const [label, text] of fallback) {
      if (notes.length >= 2) break;
      notes.push({ label, text });
    }
    const result = { ...item, tags, facets: matched, notes };
    for (const field of ['title', 'point', 'author']) if (typeof item[field] === 'string') result[field] = clean(item[field]);
    return result;
  }

  function day(value) {
    const iso = clean(value).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? Date.parse(iso) / 86400000 : NaN;
  }

  // Reproducible rotation without browser time, locale or input-order ties.
  function rotation(seed) {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
    return (hash >>> 0) / 4294967296;
  }

  const spam = /加微|加群|联系我|私信领|私聊领|招学员|招生|带货|购物车|点链接|求.{0,6}推荐|踩雷|避雷|值多少钱|抖舞玩法/;
  const details = [/教程|妆教|跟练|手法|教学|步骤|逐步|过程|干货|怎么选|扎法/, /实录|无滤镜|无美颜|原相机|慢动作|不剪辑|对比|笔记|详细/, /\d+\s*(?:min|分钟|款|套|步|种)|全天|合集/i, /卡粉|服帖|调色|色差|晕染|提亮|定妆|修容|控卷|抽丝/];
  const subjects = /秀禾|龙凤褂|晨袍|鲜花|抽丝|女帝|凤冠|黛玉|冷都女|单眼皮|丸子头|马尾|刘海|鼻影|鼻修容|卡粉|服帖|全妆|跟练|新手|转场/g;

  function profile(item) {
    const title = titleText(item);
    const platform = clean(item.platform);
    const author = clean(item.author).toLowerCase();
    const id = clean(item.id);
    const uid = clean(item.key) || (id ? platform + ':' + id : [platform, author, title].join(':'));
    const cats = categories(item);
    const f = item.facets;
    const topic = f.部位.find(t => ['眼妆', '发型', '底妆', '修容'].includes(t)) || f.部位[0] ||
      f.场合.find(t => ['新娘', '订婚'].includes(t)) || f.风格.find(t => /古风|汉服|新中式/.test(t)) || cats[0] || f.风格[0];
    const signature = title.toLowerCase().replace(/[^a-z0-9㐀-鿿]/g, '');
    const likes = Math.max(0, Number(item.likes) || 0);
    const detail = details.filter(test => test.test(title)).length;
    const quality = (item.cover ? 4 : 0) + Math.min(1.4, Math.log10(1 + likes) * 0.25) +
      Math.min(2.4, detail * 0.95) + Math.min(2, item.tags.length * 0.5) +
      (f.部位.length || f.脸型.length ? 1 : 0) + (/妆|眉|发型|汉服|修容|眼线|睫毛/.test(title) ? 1 : 0) -
      (spam.test(title) ? 9 : 0) - (signature.length < 4 ? 3 : 0) -
      ((title.match(/@|上热门|创作灵感|小助手/g) || []).length >= 3 ? 2 : 0);
    return { item, title, uid, id, platform, author, signature, cats, topic, quality, date: day(item.date),
      subjects: new Set(title.match(subjects) || []) };
  }

  function same(a, b) {
    return a.uid === b.uid || (a.id && a.id === b.id && a.platform === b.platform);
  }

  // Greedy reranking: a repeated creator costs more than a cover bonus;
  // subjects can recur, but each repeat has to earn its place.
  function select(pool, limit, diversity) {
    const picks = [];
    while (pool.length && picks.length < limit) {
      let best, high = -Infinity;
      for (const candidate of pool) {
        const score = candidate.score - (candidate.penalty || 0);
        if (score > high || (score === high && candidate.uid < best.uid)) {
          best = candidate;
          high = score;
        }
      }
      picks.push(best.item);
      pool = pool.filter(p => !same(best, p) && !(diversity && p.signature && p.signature === best.signature));
      for (const p of pool) {
        let penalty = p.author && p.author === best.author ? (diversity ? 6 : 1) : 0;
        if (diversity) {
          if (p.topic && p.topic === best.topic) penalty += 1.9;
          if (p.platform === best.platform) penalty += 0.55;
          if (p.item.facets.风格.some(t => best.item.facets.风格.includes(t))) penalty += 0.8;
          if ([...p.subjects].some(t => best.subjects.has(t))) penalty += 1.2;
        }
        p.penalty = (p.penalty || 0) + penalty;
      }
    }
    return picks;
  }

  function daily(items, dateString, limit = 12) {
    const today = day(dateString);
    const pool = items.map(profile);
    for (const p of pool) {
      const age = today - p.date;
      const freshness = Number.isFinite(age) && age >= 0 ? 3 / (1 + age / 5) : 0;
      p.score = p.quality + freshness + 2.2 * rotation(dateString + '|' + p.uid);
    }
    return select(pool, limit, true);
  }

  // Title fragments add specificity within a category, never use editorial
  // boilerplate or popularity as evidence of similarity.
  function fragments(title) {
    const words = title.replace(/化妆|妆造|妆容|美妆|教程|分享|新手|跟练/g, ' ');
    return new Set(Array.from(words.matchAll(/(?=([㐀-鿿]{2}))/g), match => match[1]));
  }

  function similar(item, items, limit = 8) {
    const target = profile(item);
    const words = fragments(target.title);
    const weights = { 场合: 2.4, 风格: 4, 部位: 3.5, 脸型: 4, 色系: 1.5 };
    const pool = [];
    for (const other of items) {
      const p = profile(other);
      if (same(target, p)) continue;
      let affinity = 0;
      for (const group of groups) {
        const common = other.facets[group].filter(tag => item.facets[group].includes(tag));
        affinity += weights[group] * Math.min(1.6, common.length);
      }
      for (const cat of p.cats) if (target.cats.includes(cat)) affinity += cat === '教程' ? 0.5 : 1.5;
      for (const term of p.subjects) if (target.subjects.has(term)) affinity += /跟练|新手|转场/.test(term) ? 0.6 : 2.5;
      const shared = [...fragments(p.title)].filter(term => words.has(term)).length;
      affinity += Math.min(2, shared * 0.5);
      if (!affinity) continue;
      p.score = affinity + (other.cover ? 1.2 : 0) + p.quality * 0.12 - (spam.test(p.title) ? 3 : 0);
      pool.push(p);
    }
    return select(pool, limit, false);
  }

  window.Curate = { facets, enrich, daily, similar };
})();
